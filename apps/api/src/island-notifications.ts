import {
  Injectable,
  ServiceUnavailableException,
  type OnModuleDestroy,
} from "@nestjs/common";
import { Client } from "pg";
import { postgresUrl } from "./db/storage.ts";

type Watch = { island: string; change(): void; lost(): void };
type Listener = { client: Client; ready: Promise<void>; watchers: Set<Watch> };

/** One direct LISTEN session per active API instance, never one per phone. */
@Injectable()
export class IslandNotifications implements OnModuleDestroy {
  private listener?: Listener;

  private open(): Listener {
    const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
    if (!url || new URL(url).hostname.includes("-pooler."))
      throw new ServiceUnavailableException(
        "A direct event connection is required.",
      );
    const client = new Client({
      connectionString: postgresUrl(url),
      connectionTimeoutMillis: 5000,
      keepAlive: true,
    });
    const listener: Listener = {
      client,
      watchers: new Set(),
      ready: Promise.resolve(),
    };
    this.listener = listener;
    const lost = () => this.close(listener);
    client.on("error", lost);
    client.on("end", lost);
    client.on("notification", (msg) => {
      for (const w of listener.watchers)
        if (msg.channel === "beside_island" && w.island === msg.payload)
          w.change();
    });
    listener.ready = client.connect().then(async () => {
      await client.query("LISTEN beside_island");
    });
    return listener;
  }

  async subscribe(watch: Watch) {
    const listener = this.listener ?? this.open();
    listener.watchers.add(watch);
    const unsubscribe = () => {
      listener.watchers.delete(watch);
      if (!listener.watchers.size) this.close(listener);
    };
    try {
      await listener.ready;
      if (this.listener !== listener) throw new Error("Listener disconnected");
      return unsubscribe;
    } catch {
      unsubscribe();
      throw new ServiceUnavailableException(
        "Island notifications unavailable.",
      );
    }
  }

  private close(listener: Listener) {
    if (this.listener !== listener) return;
    this.listener = undefined;
    for (const w of [...listener.watchers]) w.lost();
    listener.watchers.clear();
    void listener.client.end().catch(() => undefined);
  }
  onModuleDestroy() {
    if (this.listener) this.close(this.listener);
  }
}
