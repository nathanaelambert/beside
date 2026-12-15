import { once } from "node:events";
import {
  Controller,
  Get,
  Inject,
  Param,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
} from "@nestjs/swagger";
import type { Response } from "express";
import { GuestAccess, AuthGuard, type AuthenticatedRequest } from "./auth.ts";
import { HomebaseLiveService } from "./homebase-live.service.ts";
import { IslandNotifications } from "./island-notifications.ts";

@Controller("api/v1/homebases")
@UseGuards(AuthGuard)
@ApiBearerAuth()
@ApiTags("Home bases")
export class IslandStreamController {
  constructor(
    @Inject(HomebaseLiveService) private readonly live: HomebaseLiveService,
    @Inject(IslandNotifications) private readonly events: IslandNotifications,
  ) {}

  @Get(":id/events")
  @GuestAccess()
  @ApiProduces("text/event-stream")
  @ApiOkResponse({
    description:
      "Authenticated SSE: initial HomebaseLive snapshot, then committed island changes. Reconnect for a silent fresh snapshot.",
  })
  async stream(
    @Param("id") id: string,
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
  ) {
    let closed = false,
      reading = false,
      dirty = false,
      started = false;
    let cursor: string | undefined,
      version: string | undefined,
      garden: string | undefined;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    let unsubscribe: (() => void) | undefined;
    const disconnected = new AbortController();
    const cleanup = () => {
      disconnected.abort();
      closed = true;
      clearTimeout(expiry);
      clearInterval(heartbeat);
      unsubscribe?.();
    };
    const end = () => {
      cleanup();
      if (!res.destroyed && !res.writableEnded) res.end();
    };
    res.once("close", cleanup);
    const send = async (message: string) => {
      if (res.write(message)) return;
      // A large roster can exceed the socket high-water mark even on a healthy
      // link. Let it drain; coalesce intervening updates and bound stalled writes.
      await once(res, "drain", {
        signal: AbortSignal.any([
          disconnected.signal,
          AbortSignal.timeout(15_000),
        ]),
      });
    };
    const refresh = async () => {
      dirty = true;
      if (reading || closed) return;
      reading = true;
      try {
        while (dirty && !closed) {
          dirty = false;
          const { signal, wakeAt } = await this.live.snapshot(
            req.actor.id,
            id,
            { membersVersion: version, after: cursor },
            req.sessionHash,
          );
          if (closed) return;
          if (!started) {
            res.set({
              "Content-Type": "text/event-stream; charset=utf-8",
              "Cache-Control": "private, no-store, no-transform",
              "X-Accel-Buffering": "no",
            });
            res.flushHeaders();
            started = true;
            // Transport keepalive only: no HTTP request or database read.
            heartbeat = setInterval(() => {
              if (!reading && !res.writableNeedDrain)
                void send(": keepalive\n\n").catch(end);
            }, 20_000);
          }
          if (
            version !== signal.membersVersion ||
            garden !== signal.gardenRevision
          )
            await send("data: " + JSON.stringify(signal) + "\n\n");
          if (closed) return;
          version = signal.membersVersion;
          cursor = signal.joinCursor;
          garden = signal.gardenRevision;
          clearTimeout(expiry);
          // Time-based session expiry has no database write to notify us.
          if (wakeAt)
            expiry = setTimeout(
              change,
              Math.max(
                1,
                Math.min(2_147_483_647, wakeAt.getTime() - Date.now() + 1),
              ),
            );
        }
      } finally {
        reading = false;
      }
    };
    const change = () => {
      dirty = true;
      if (started) void refresh().catch(end);
    };
    try {
      // LISTEN first, then take the snapshot. Events during that read set dirty.
      unsubscribe = await this.events.subscribe({
        island: id,
        change,
        lost: () => {
          if (!res.headersSent) res.status(503);
          end();
        },
      });
      if (closed) {
        unsubscribe();
        return;
      }
      await refresh();
    } catch (err) {
      cleanup();
      if (res.headersSent || res.destroyed) {
        if (!res.destroyed) res.end();
        return;
      }
      throw err;
    }
  }
}
