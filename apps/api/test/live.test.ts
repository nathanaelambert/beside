import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { after, before, describe, it } from "node:test";
import request from "supertest";
import {
  homebaseGardenSchema,
  homebaseLiveSchema,
  type ApiHomebase,
  type HomebaseLive,
  type Session,
} from "@beside/domain/api";
import { avatarOptions } from "@beside/domain/avatar-options";
import { meadowPlacements } from "@beside/domain/garden";
import { createApp } from "../src/application.ts";
import { tokenHash } from "../src/auth.ts";
import { DatabaseService } from "../src/db/database.service.ts";

const password = "local-island-test-password";
const sessionHeader = (session: Session) => ({
  Authorization: `Bearer ${session.token}`,
});

describe(
  "Island live change signal",
  { skip: !process.env.TEST_DATABASE_URL },
  () => {
    let writer: Awaited<ReturnType<typeof createApp>>;
    let reader: Awaited<ReturnType<typeof createApp>>;
    let host: Session;
    let other: Session;
    let island: ApiHomebase;
    let unrelated: ApiHomebase;
    const http = () => request(writer.getHttpServer());
    const view = () => request(reader.getHttpServer());
    const live = (id: string) => `/api/v1/homebases/${id}/live`;
    const gardenPath = (id: string) => `/api/v1/homebases/${id}/garden`;
    const signal = async (who: Session, id: string, previous?: HomebaseLive) =>
      homebaseLiveSchema.parse(
        (
          await view()
            .get(live(id))
            .query(
              previous
                ? {
                    after: previous.joinCursor,
                    membersVersion: previous.membersVersion,
                  }
                : {},
            )
            .set(sessionHeader(who))
            .expect(200)
            .expect("Cache-Control", "private, no-store")
        ).body,
      );
    const inspectGarden = async (who: Session, id: string) =>
      homebaseGardenSchema.parse(
        (await view().get(gardenPath(id)).set(sessionHeader(who)).expect(200))
          .body,
      );

    async function register(
      name: string,
      inviteCode?: string,
    ): Promise<Session> {
      return (
        await http()
          .post("/api/v1/auth/register")
          .send({
            name,
            password,
            email: `${crypto.randomUUID()}@example.test`,
            inviteCode,
          })
          .expect(201)
      ).body;
    }
    async function guest(): Promise<Session> {
      return (
        await http()
          .post("/api/v1/auth/guest")
          .send({
            name: "Guest fir",
            inviteCode: island.inviteCode,
          })
          .expect(201)
      ).body;
    }
    async function getBase(who: Session): Promise<ApiHomebase> {
      return (
        await http()
          .get("/api/v1/homebases")
          .set(sessionHeader(who))
          .expect(200)
      ).body[0];
    }

    before(async () => {
      process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
      process.env.REWARD_BUILD_SECONDS = "1";
      [writer, reader] = await Promise.all([
        createApp(false),
        createApp(false),
      ]);
      await Promise.all([writer.init(), reader.init()]);
      host = await register("Host spruce");
      other = await register("Visitor maple");
      island = await getBase(host);
      unrelated = await getBase(other);
    });
    after(async () => {
      await Promise.all([writer?.close(), reader?.close()]);
    });

    it("scopes snapshots to an authenticated member; a code is not read authorization", async () => {
      await view().get(live(island.id)).expect(401);
      await view().get(live(island.id)).set(sessionHeader(other)).expect(404);
      await view()
        .get(live(island.inviteCode!))
        .set(sessionHeader(host))
        .expect(404);
      await view()
        .get(live(island.id))
        .query({ inviteCode: island.inviteCode })
        .set(sessionHeader(host))
        .expect(400);
      await view()
        .get(live(island.id))
        .query({ after: "1 OR 1=1" })
        .set(sessionHeader(host))
        .expect(400);
      const baseline = await signal(host, island.id);
      assert.deepEqual(baseline.members, [
        { id: host.user.id, name: host.user.name },
      ]);
      assert.deepEqual(baseline.joinedUserIds, []);
      assert.equal(
        (await signal(host, island.id, baseline)).members,
        undefined,
      );
    });

    it("pushes committed joins across instances and removes an expired guest without another write", async () => {
      const path = `/api/v1/homebases/${island.id}/events`;
      await view().get(path).expect(401);
      await view().get(path).set(sessionHeader(other)).expect(404);
      await reader.listen(0, "127.0.0.1");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12_000);
      try {
        const response = await fetch((await reader.getUrl()) + path, {
          headers: sessionHeader(host),
          signal: controller.signal,
        });
        assert.equal(response.status, 200);
        assert.match(
          response.headers.get("content-type") ?? "",
          /text\/event-stream/,
        );
        const input = response.body!.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        async function next() {
          for (;;) {
            const boundary = buffer.indexOf("\n\n");
            if (boundary >= 0) {
              const frame = buffer.slice(0, boundary);
              buffer = buffer.slice(boundary + 2);
              if (frame.startsWith("data: "))
                return homebaseLiveSchema.parse(JSON.parse(frame.slice(6)));
              continue;
            }
            const part = await input.read();
            assert.ok(!part.done);
            buffer += decoder.decode(part.value, { stream: true });
          }
        }
        assert.deepEqual((await next()).joinedUserIds, []);
        const visitor = await guest();
        assert.deepEqual((await next()).joinedUserIds, [visitor.user.id]);
        await writer
          .get(DatabaseService)
          .getPool()
          .query(
            "UPDATE auth_session SET expires_at = now() + interval '1 second' WHERE token_hash = $1",
            [tokenHash(visitor.token)],
          );
        const expiry = await next();
        assert.ok(
          expiry.members &&
            !expiry.members.some((m) => m.id === visitor.user.id),
        );
        assert.deepEqual(expiry.joinedUserIds, []);
        const saved = await writer
          .get(DatabaseService)
          .getPool()
          .query(
            "UPDATE homebase SET garden_revision = garden_revision + 1 WHERE id = $1 RETURNING garden_revision::text AS revision",
            [island.id],
          );
        const garden = await next();
        assert.equal(garden.gardenRevision, saved.rows[0].revision);
        assert.equal(garden.members, undefined);
      } finally {
        controller.abort();
        clearTimeout(timeout);
      }
    });

    it("sees guest, registered and existing-account arrivals once; updates profiles without new arrivals", async () => {
      let seen = await signal(host, island.id);
      const visit = await guest();
      let update = await signal(host, island.id, seen);
      assert.deepEqual(update.joinedUserIds, [visit.user.id]);
      assert.ok(
        update.members?.find((member) => member.id === visit.user.id)
          ?.avatarAppearance,
      );
      assert.equal(update.gardenRevision, seen.gardenRevision);
      assert.deepEqual(
        (await signal(visit, island.id)).members,
        update.members,
      );
      await view()
        .get(live(unrelated.id))
        .set(sessionHeader(visit))
        .expect(404);
      await http()
        .post(`${gardenPath(island.id)}/starter-oak`)
        .set(sessionHeader(visit))
        .send(meadowPlacements([])[0]!)
        .expect(403);
      seen = update;

      const direct = await register("Direct cedar", island.inviteCode!);
      update = await signal(host, island.id, seen);
      assert.deepEqual(update.joinedUserIds, [direct.user.id]);
      seen = update;

      const join = () =>
        http()
          .post("/api/v1/homebases/join")
          .set(sessionHeader(other))
          .send({ inviteCode: island.inviteCode });
      assert.equal((await join().expect(200)).body.duplicate, false);
      update = await signal(host, island.id, seen);
      assert.deepEqual(update.joinedUserIds, [other.user.id]);
      const retried = await join().expect(200);
      assert.equal(retried.body.duplicate, true);
      assert.equal((await signal(host, island.id, update)).members, undefined);
      assert.deepEqual((await signal(host, island.id)).joinedUserIds, []);

      const appearance = {
        version: avatarOptions.version,
        skin: avatarOptions.skin[0],
        hair: avatarOptions.hair[0],
        hairColor: avatarOptions.hairColor[0],
        glasses: avatarOptions.glasses[0],
        outfit: avatarOptions.outfit[0],
      };
      await http()
        .put(`/api/v1/homebases/${island.id}/avatar`)
        .set(sessionHeader(visit))
        .send(appearance)
        .expect(200);
      seen = await signal(host, island.id, update);
      assert.deepEqual(
        seen.members?.find((member) => member.id === visit.user.id)
          ?.avatarAppearance,
        appearance,
      );
      assert.deepEqual(seen.joinedUserIds, []);
      await http()
        .post("/api/v1/auth/upgrade")
        .set(sessionHeader(visit))
        .send({
          name: "Saved cypress",
          email: `${crypto.randomUUID()}@example.test`,
          password,
        })
        .expect(200);
      update = await signal(host, island.id, seen);
      assert.equal(
        update.members?.find((member) => member.id === visit.user.id)?.name,
        "Saved cypress",
      );
      assert.deepEqual(update.joinedUserIds, []);
      assert.equal(update.joinCursor, seen.joinCursor);
      assert.equal(update.gardenRevision, seen.gardenRevision);
    });

    it("removes guests when the last session expires or is revoked, without fabricating new arrivals", async () => {
      const expired = await guest();
      const revoked = await guest();
      const before = await signal(host, island.id);
      await writer
        .get(DatabaseService)
        .getPool()
        .query(
          "UPDATE auth_session SET expires_at = now() - interval '1 second' WHERE token_hash = $1",
          [tokenHash(expired.token)],
        );
      await http()
        .post("/api/v1/auth/logout")
        .set(sessionHeader(revoked))
        .expect(204);
      const after = await signal(host, island.id, before);
      assert.deepEqual(after.joinedUserIds, []);
      assert.equal(after.joinCursor, before.joinCursor);
      assert.ok(
        after.members?.every(
          (member) => ![expired.user.id, revoked.user.id].includes(member.id),
        ),
      );
      for (const visit of [expired, revoked])
        await view().get(live(island.id)).set(sessionHeader(visit)).expect(401);
    });

    it("only signals committed scoped garden changes, including inventory, not the construction clock", async () => {
      const base: ApiHomebase = (
        await http()
          .post("/api/v1/homebases")
          .set(sessionHeader(host))
          .send({ name: "A second garden" })
          .expect(201)
      ).body;
      const path = gardenPath(base.id);
      const baseline = await signal(host, base.id);
      const otherBefore = await signal(host, island.id);
      const oak = meadowPlacements([])[0]!;
      const house = meadowPlacements([oak])[0]!;
      const db = writer.get(DatabaseService);
      await assert.rejects(
        db.transaction(true, async (client) => {
          await client.query(
            "INSERT INTO homebase_starter_oak (homebase_id, x, y) VALUES ($1, $2, $3)",
            [base.id, oak.x, oak.y],
          );
          assert.equal(
            (await signal(host, base.id)).gardenRevision,
            baseline.gardenRevision,
          );
          throw new Error("intentional rollback");
        }),
        /intentional rollback/,
      );
      assert.equal(
        (await signal(host, base.id)).gardenRevision,
        baseline.gardenRevision,
      );

      const planted = (
        await http()
          .post(`${path}/starter-oak`)
          .set(sessionHeader(host))
          .send(oak)
          .expect(200)
      ).body;
      assert.notEqual(planted.revision, baseline.gardenRevision);
      assert.equal(
        (await signal(host, base.id, baseline)).gardenRevision,
        planted.revision,
      );
      const same = await http()
        .post(`${path}/starter-oak`)
        .set(sessionHeader(host))
        .send(oak)
        .expect(200);
      assert.equal(same.body.revision, planted.revision);
      const cleared = (
        await http()
          .post(`${path}/expansions/driftwood-cove`)
          .set(sessionHeader(host))
          .expect(200)
      ).body;
      assert.notEqual(cleared.revision, planted.revision);

      const activity = (
        await http()
          .post("/api/v1/activities")
          .set(sessionHeader(host))
          .send({
            templateId: "read-book",
            connectionId: base.id,
            name: "Read",
            target: 1,
          })
          .expect(201)
      ).body.entityId;
      const milestone = (
        await http()
          .post("/api/v1/milestones")
          .set(sessionHeader(host))
          .send({
            activityId: activity,
            parentId: null,
            name: "Earn a house",
            quantity: 1,
            policy: "open",
            startAt: null,
            endAt: null,
            itemId: "cozy-cottage",
          })
          .expect(201)
      ).body.entityId;
      assert.equal(
        (await signal(host, base.id)).gardenRevision,
        cleared.revision,
      );
      const log = () =>
        http()
          .post("/api/v1/logs")
          .set(sessionHeader(host))
          .send({
            milestoneId: milestone,
            isSuccess: true,
            title: "Finished",
            durationMinutes: 10,
            externalKey: `live-${milestone}`,
            origin: "manual",
          })
          .expect(200);
      await log();
      const stocked = await inspectGarden(host, base.id);
      assert.notEqual(stocked.revision, cleared.revision);
      const waiting = stocked.unplacedRewards?.[0];
      assert.equal(waiting?.itemId, "cozy-cottage");
      assert.equal((await log()).body.duplicate, true);
      assert.equal(
        (await signal(host, base.id)).gardenRevision,
        stocked.revision,
      );

      const placed = homebaseGardenSchema.parse(
        (
          await http()
            .put(`${path}/rewards/${waiting!.id}`)
            .set(sessionHeader(host))
            .send(house)
            .expect(200)
        ).body,
      );
      assert.notEqual(placed.revision, stocked.revision);
      assert.deepEqual(placed.unplacedRewards, []);
      assert.equal(
        (await signal(host, base.id)).gardenRevision,
        placed.revision,
      );
      const readyAt = Date.parse(placed.rewards[0]!.buildReadyAt!);
      assert.ok(readyAt > Date.parse(placed.serverTime!));
      await sleep(Math.max(0, readyAt - Date.now() + 25));
      const built = await inspectGarden(host, base.id);
      assert.ok(Date.parse(built.serverTime!) >= readyAt);
      assert.equal(built.revision, placed.revision);
      assert.equal(
        (await signal(host, island.id, otherBefore)).gardenRevision,
        otherBefore.gardenRevision,
      );
    });
  },
);
