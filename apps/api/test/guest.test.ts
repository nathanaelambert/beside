import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import request from "supertest";
import {
  catalogArtHeader,
  catalogArtOmit,
  stateSchema,
  type ApiHomebase,
  type ApiState,
  type Session,
} from "@beside/domain/api";
import { avatarAppearanceSchema } from "@beside/domain/avatar";
import { tokenHash } from "../src/auth.ts";
import { createApp } from "../src/application.ts";
import { DatabaseService } from "../src/db/database.service.ts";
import { loadDatabase } from "../src/db/storage.ts";
import { parseDatabase } from "@beside/domain/validation";
import { stateForUser } from "@beside/domain/view";

const password = "local-testing-password";
const bearer = (session: Session) => ({
  Authorization: `Bearer ${session.token}`,
});

describe(
  "Guest invitations and account upgrades",
  { skip: !process.env.TEST_DATABASE_URL },
  () => {
    let app: Awaited<ReturnType<typeof createApp>>;
    let host: Session;
    let other: ApiHomebase;
    let base: ApiHomebase;
    let existingActivity: string;
    let earnedMilestone: string;
    const http = () => request(app.getHttpServer());
    const database = () => app.get(DatabaseService);
    const getState = async (session: Session): Promise<ApiState> =>
      stateSchema.parse(
        (await http().get("/api/v1/state").set(bearer(session)).expect(200))
          .body,
      );
    const getBases = async (session: Session): Promise<ApiHomebase[]> =>
      (await http().get("/api/v1/homebases").set(bearer(session)).expect(200))
        .body;

    async function register(
      name: string,
      inviteCode?: string,
    ): Promise<Session> {
      const email = `${crypto.randomUUID()}@example.test`;
      const session: Session = (
        await http()
          .post("/api/v1/auth/register")
          .send({
            name,
            email: ` \t${email.toUpperCase()}\n `,
            password,
            inviteCode,
          })
          .expect(201)
      ).body;
      assert.equal(session.user.email, email);
      return session;
    }

    async function join(name: string): Promise<Session> {
      return (
        await http()
          .post("/api/v1/auth/guest")
          .send({
            name: ` ${name} `,
            inviteCode: ` ${base.inviteCode} `,
          })
          .expect(201)
      ).body;
    }

    async function activity() {
      return (
        await http()
          .post("/api/v1/activities")
          .set(bearer(host))
          .send({
            templateId: "read-book",
            name: "Reading club",
            connectionId: base.id,
            target: 1,
          })
          .expect(201)
      ).body.entityId as string;
    }

    async function milestone(name: string, endAt: string | null = null) {
      return (
        await http()
          .post("/api/v1/milestones")
          .set(bearer(host))
          .send({
            activityId: existingActivity,
            parentId: null,
            name,
            quantity: 1,
            policy: endAt ? "deadline" : "open",
            startAt: null,
            endAt,
            itemId: "oak-tree",
          })
          .expect(201)
      ).body.entityId as string;
    }

    before(async () => {
      process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
      app = await createApp(false);
      await app.init();
      host = await register("Rowan");
      const outsider = await register("Ari");
      [base] = (await getBases(host)) as [ApiHomebase];
      [other] = (await getBases(outsider)) as [ApiHomebase];
      existingActivity = await activity();
      const subject = (
        await http()
          .post("/api/v1/subjects")
          .set(bearer(host))
          .send({
            templateId: "book",
            title: "Friends' private notes",
          })
          .expect(201)
      ).body.entityId;
      await http()
        .post(`/api/v1/activities/${existingActivity}/subjects`)
        .set(bearer(host))
        .send({ subjectId: subject })
        .expect(201);
      earnedMilestone = await milestone("Earn a tree");
      await http()
        .post("/api/v1/logs")
        .set(bearer(host))
        .send({
          milestoneId: earnedMilestone,
          isSuccess: true,
          title: "Private check-in",
          durationMinutes: 15,
          origin: "manual",
          externalKey: crypto.randomUUID(),
        })
        .expect(200);
      await milestone("Unfinished plan");
    });

    after(async () => {
      await app?.close();
    });

    it("rejects invalid invitations and input without creating a user, membership or session", async () => {
      const counts = async () =>
        (
          await database()
            .getPool()
            .query(
              `SELECT (SELECT count(*) FROM app_user) AS users,
              (SELECT count(*) FROM homebase_member) AS memberships,
              (SELECT count(*) FROM auth_session) AS sessions`,
            )
        ).rows[0];
      const initial = await counts();
      for (const input of [
        { name: "Juniper" },
        { name: " ", inviteCode: base.inviteCode },
        {
          name: "Juniper",
          inviteCode: base.inviteCode,
          email: host.user.email,
        },
      ])
        await http().post("/api/v1/auth/guest").send(input).expect(400);
      await http()
        .post("/api/v1/auth/guest")
        .send({ name: "Juniper", inviteCode: "x".repeat(32) })
        .expect(404);
      assert.deepEqual(await counts(), initial);
    });

    it("starts a guest session on one island, redacts private state and keeps guests out of activities", async () => {
      const guest = await join("Juniper");
      const another = await join("Sage");
      assert.deepEqual(guest.user, {
        id: guest.user.id,
        name: "Juniper",
        color: "blue",
        email: null,
        isGuest: true,
      });
      assert.notEqual(guest.user.id, another.user.id);
      assert.match(guest.token, /^[A-Za-z0-9_-]{43}$/);
      const ttlDays = (Date.parse(guest.expiresAt) - Date.now()) / 86_400_000;
      assert.ok(ttlDays > 29.9 && ttlDays <= 30);
      await http()
        .get("/api/v1/auth/me")
        .set(bearer(guest))
        .expect(200, guest.user);

      const visible = await getState(guest);
      assert.deepEqual(
        visible.connections.map(({ id }) => id),
        [base.id],
      );
      assert.deepEqual(
        visible.users.map(({ id }) => id),
        [host.user.id, guest.user.id, another.user.id],
      );
      assert.ok(visible.users.every((user) => !Object.hasOwn(user, "email")));
      const hostState = await getState(host);
      const earnedReward = hostState.milestones.find(
        ({ id }) => id === earnedMilestone,
      )?.rewardId;
      assert.ok(earnedReward);
      assert.deepEqual(
        visible.rewards.map(({ id }) => id),
        [earnedReward],
      );
      for (const key of [
        "activities",
        "milestones",
        "activitySubjects",
        "logs",
        "logShares",
        "contributions",
        "subjects",
        "participations",
        "deliveries",
        "events",
        "activityTemplates",
        "subjectTemplates",
      ] as const)
        assert.deepEqual(visible[key], [], key);
      const [guestBase] = await getBases(guest);
      assert.equal(guestBase?.inviteCode, null);
      assert.equal(guestBase?.id, base.id);
      await http()
        .get("/api/v1/homebases")
        .query({ inviteCode: base.inviteCode })
        .set(bearer(guest))
        .expect(200, [guestBase]);
      await http()
        .get("/api/v1/homebases")
        .query({ inviteCode: other.inviteCode })
        .set(bearer(guest))
        .expect(200, []);

      const avatar = avatarAppearanceSchema.parse(
        visible.memberships.find(({ userId }) => userId === guest.user.id)
          ?.avatarAppearance,
      );
      assert.ok(["cropped", "swept", "curly", "bob"].includes(avatar.hair));
      assert.ok(
        [
          "moss-jacket",
          "indigo-jacket",
          "clay-sweater",
          "ochre-sweater",
        ].includes(avatar.outfit),
      );
      assert.equal(
        Object.hasOwn(
          visible.memberships.find(({ userId }) => userId === host.user.id)!,
          "avatarAppearance",
        ),
        false,
      );
      const newActivity = await activity();
      const stored = await database().transaction(false, async (client) =>
        parseDatabase(await loadDatabase(client)),
      );
      const guestIds = [guest.user.id, another.user.id];
      assert.ok(
        stored.participations.some(
          (row) =>
            row.activityId === newActivity && row.userId === host.user.id,
        ),
      );
      assert.ok(
        stored.participations.every((row) => !guestIds.includes(row.userId)),
      );
      assert.ok(
        stored.logs.every((row) => !guestIds.includes(row.authorUserId)),
      );
      assert.ok(
        stored.deliveries.every(
          (row) => !guestIds.includes(row.recipientUserId),
        ),
      );
      assert.ok(
        stored.rewards.every((row) =>
          row.requiredUserIds.every((id) => !guestIds.includes(id)),
        ),
      );
      const pool = database().getPool();
      const { rows } = await pool.query(
        "SELECT token_hash FROM auth_session WHERE user_id = $1",
        [guest.user.id],
      );
      assert.deepEqual(rows, [{ token_hash: tokenHash(guest.token) }]);
      assert.equal(
        (
          await pool.query("SELECT 1 FROM auth_credential WHERE user_id = $1", [
            guest.user.id,
          ])
        ).rowCount,
        0,
      );

      const expiredMilestone = await milestone(
        "Overdue plan",
        new Date(Date.now() - 1).toISOString(),
      );
      await getState(guest);
      const failureCount = async () =>
        (
          await pool.query(
            "SELECT 1 FROM activity_log WHERE milestone_id = $1 AND is_success = false",
            [expiredMilestone],
          )
        ).rowCount;
      assert.equal(await failureCount(), 0);
      await getState(host);
      assert.ok((await failureCount())! > 0);
    });

    it("matches the domain projection for concurrent guest reads beyond pool capacity", async () => {
      const guest = await join("Cedar");
      const expected = await database().transaction(false, async (client) =>
        stateForUser(await loadDatabase(client), guest.user.id),
      );
      assert.ok(expected.rewardItems.length);
      const requests = database().getPool().options.max + 1;
      const snapshots = await Promise.all(
        Array.from({ length: requests }, () => getState(guest)),
      );
      for (const { serverTime, ...snapshot } of snapshots) {
        assert.ok(serverTime);
        assert.deepEqual(snapshot, expected);
      }
      const { body } = await http()
        .get("/api/v1/state")
        .set(bearer(guest))
        .set(catalogArtHeader, catalogArtOmit)
        .expect(200);
      assert.deepEqual(
        body.rewardItems,
        expected.rewardItems.map(({ artifact: _artifact, ...item }) => item),
      );
    });

    it("allows members to save their avatar and denies guest writes and private reads by default", async () => {
      const guest = await join("Fern");
      const appearance = {
        version: 1,
        skin: "deep",
        hair: "long",
        hairColor: "copper",
        glasses: "square",
        outfit: "sage-tunic",
      };
      const avatarPath = `/api/v1/homebases/${base.id}/avatar`;
      await http()
        .put(avatarPath)
        .set(bearer(guest))
        .send(appearance)
        .expect(200, appearance);
      await http()
        .put(avatarPath)
        .set(bearer(guest))
        .send({ ...appearance, userId: host.user.id })
        .expect(400);
      await http()
        .put(`/api/v1/homebases/${other.id}/avatar`)
        .set(bearer(guest))
        .send(appearance)
        .expect(404);
      await http()
        .get(`/api/v1/homebases/${other.id}/garden`)
        .set(bearer(guest))
        .expect(404);
      await http()
        .get(`/api/v1/homebases/${base.id}/garden`)
        .set(bearer(guest))
        .expect(200);
      const hostAppearance = {
        ...appearance,
        hair: "ponytail",
        outfit: "plum-cardigan",
      };
      await http()
        .put(avatarPath)
        .set(bearer(host))
        .send(hostAppearance)
        .expect(200, hostAppearance);
      const saved = (await getState(host)).memberships;
      assert.deepEqual(
        saved.find(({ userId }) => userId === guest.user.id)?.avatarAppearance,
        appearance,
      );
      assert.deepEqual(
        saved.find(({ userId }) => userId === host.user.id)?.avatarAppearance,
        hostAppearance,
      );
      for (const path of [
        "activities",
        "subjects",
        "milestones",
        "events",
        "logs",
        "rewards",
        "templates",
        `activities/${existingActivity}/schedules`,
        `homebases/${base.id}/reward-agreements`,
      ]) {
        await http().get(`/api/v1/${path}`).set(bearer(guest)).expect(403);
      }
      for (const path of [
        "homebases",
        "homebases/join",
        "activities",
        "logs",
        `homebases/${base.id}/garden/starter-oak`,
        `homebases/${base.id}/garden/expansions/driftwood-cove`,
      ]) {
        await http()
          .post(`/api/v1/${path}`)
          .set(bearer(guest))
          .send({})
          .expect(403);
      }
      await http()
        .put(`/api/v1/homebases/${base.id}/garden/rewards/any`)
        .set(bearer(guest))
        .send({ x: 104, y: 104 })
        .expect(403);
    });

    it("hides linked notes from guests and unlocks them like any member after an upgrade", async () => {
      const notesPath = `/api/v1/activities/${existingActivity}/milestone-notes`;
      const notePath = (milestoneId: string) =>
        `/api/v1/milestones/${milestoneId}/notes/me`;
      const checkIn = (session: Session, milestoneId: string) =>
        http()
          .post("/api/v1/logs")
          .set(bearer(session))
          .send({
            milestoneId,
            isSuccess: true,
            title: "I was there",
            durationMinutes: 0,
            origin: "manual",
            externalKey: crypto.randomUUID(),
          })
          .expect(200);
      await http()
        .put(notePath(earnedMilestone))
        .set(bearer(host))
        .send({ body: "The host's keepsake" })
        .expect(200);

      const guest = await join("Moss");
      await http().get(notesPath).set(bearer(guest)).expect(200, []);
      await http()
        .put(notePath(earnedMilestone))
        .set(bearer(guest))
        .send({ body: "A guest note" })
        .expect(403);
      await http()
        .delete(notePath(earnedMilestone))
        .set(bearer(guest))
        .expect(403);

      await http()
        .post("/api/v1/auth/upgrade")
        .set(bearer(guest))
        .send({ email: `${crypto.randomUUID()}@example.test`, password })
        .expect(200);
      const summaries = async (session: Session) =>
        (await http().get(notesPath).set(bearer(session)).expect(200)).body as {
          milestoneId: string;
          noteCount: number;
          unlocked: boolean;
          notes: unknown[];
        }[];
      const earned = (await summaries(guest)).find(
        (row) => row.milestoneId === earnedMilestone,
      );
      assert.ok(earned && earned.noteCount >= 1);
      assert.equal(earned.unlocked, false);
      assert.deepEqual(earned.notes, []);

      const fresh = await milestone("Notes after saving an account");
      await checkIn(host, fresh);
      await http()
        .put(notePath(fresh))
        .set(bearer(host))
        .send({ body: "Glad you stayed" })
        .expect(200);
      await http()
        .put(notePath(fresh))
        .set(bearer(guest))
        .send({ body: "Me too" })
        .expect(403);
      await checkIn(guest, fresh);
      const { body: saved } = await http()
        .put(notePath(fresh))
        .set(bearer(guest))
        .send({ body: "Me too" })
        .expect(200);
      assert.equal(saved.unlocked, true);
      assert.deepEqual(
        saved.notes.map(
          ({ authorUserId }: { authorUserId: string }) => authorUserId,
        ),
        [host.user.id, guest.user.id],
      );
    });

    it("hides signed-out and expired guests while retaining their membership and avatar", async () => {
      const expired = await join("Lake");
      const loggedOut = await join("Ash");
      const ids = [expired.user.id, loggedOut.user.id];
      const [active] = await getBases(host);
      assert.ok(ids.every((id) => active!.memberIds.includes(id)));
      await database()
        .getPool()
        .query(
          "UPDATE auth_session SET expires_at = now() - interval '1 second' WHERE user_id = $1",
          [expired.user.id],
        );
      await http()
        .post("/api/v1/auth/logout")
        .set(bearer(loggedOut))
        .expect(204);
      for (const guest of [expired, loggedOut])
        await http().get("/api/v1/state").set(bearer(guest)).expect(401);
      const visitor = await join("Brook");
      for (const viewer of [host, visitor]) {
        const visible = await getState(viewer);
        assert.ok(
          visible.memberships.every((member) => !ids.includes(member.userId)),
        );
        assert.ok(visible.users.every((user) => !ids.includes(user.id)));
      }
      assert.ok(
        (await getBases(host))[0]!.memberIds.every((id) => !ids.includes(id)),
      );
      const { rowCount } = await database()
        .getPool()
        .query(
          "SELECT 1 FROM homebase_member WHERE user_id = ANY($1::text[]) AND avatar_appearance IS NOT NULL",
          [ids],
        );
      assert.equal(rowCount, 2);
    });

    it("gives password signups through an invitation an avatar and normal activity enrollment", async () => {
      assert.ok(base.inviteCode);
      const member = await register("Morgan", base.inviteCode);
      assert.equal(member.user.isGuest, false);
      const visible = await getState(member);
      assert.deepEqual(
        visible.connections.map(({ id }) => id),
        [base.id],
      );
      assert.ok(
        avatarAppearanceSchema.parse(
          visible.memberships.find(({ userId }) => userId === member.user.id)
            ?.avatarAppearance,
        ),
      );
      assert.ok(
        visible.participations.some(
          (row) =>
            row.activityId === existingActivity &&
            row.userId === member.user.id &&
            row.status === "active",
        ),
      );
      await http()
        .post("/api/v1/homebases/join")
        .set(bearer(member))
        .send({ inviteCode: base.inviteCode })
        .expect(200, { entityId: base.id, duplicate: true });
    });

    it("upgrades a guest in place, preserves the original token and avatar, and enrolls without changing reward rosters", async () => {
      const guest = await join("Willow");
      const before = (await getState(guest)).memberships.find(
        ({ userId }) => userId === guest.user.id,
      );
      assert.ok(before?.avatarAppearance);
      const appearance = {
        ...before.avatarAppearance,
        hair: "bob",
        outfit: "plum-cardigan",
      };
      await http()
        .put(`/api/v1/homebases/${base.id}/avatar`)
        .set(bearer(guest))
        .send(appearance)
        .expect(200);
      const rosterBefore = (await getState(host)).rewards.map(
        ({ id, requiredUserIds }) => [id, requiredUserIds],
      );
      const email = `${crypto.randomUUID()}@example.test`;
      const upgrade = (input: object, session = guest) =>
        http().post("/api/v1/auth/upgrade").set(bearer(session)).send(input);
      await http()
        .post("/api/v1/auth/upgrade")
        .send({ email, password })
        .expect(401);
      for (const invalid of [
        { email, password: "short" },
        { email, password: "a".repeat(129) },
        { email, password, name: " " },
        { email, password, userId: host.user.id },
      ])
        await upgrade(invalid).expect(400);
      await upgrade({ email: host.user.email, password }).expect(409);
      await upgrade({ email, password }, host).expect(409);
      await http()
        .get("/api/v1/auth/me")
        .set(bearer(guest))
        .expect(200, guest.user);

      const input = {
        email: ` \t${email.toUpperCase()}\n `,
        password,
        name: " Willow Park ",
      };
      const concurrent = await Promise.all([upgrade(input), upgrade(input)]);
      assert.deepEqual(
        concurrent.map(({ status }) => status).sort(),
        [200, 409],
      );
      const upgraded = concurrent.find(({ status }) => status === 200)!.body;
      assert.equal(upgraded.id, guest.user.id);
      assert.equal(upgraded.email, email);
      assert.equal(upgraded.isGuest, false);
      assert.equal(upgraded.name, "Willow Park");
      await http()
        .get("/api/v1/auth/me")
        .set(bearer(guest))
        .expect(200, upgraded);
      const { rows } = await database()
        .getPool()
        .query(
          "SELECT token_hash, expires_at FROM auth_session WHERE user_id = $1",
          [guest.user.id],
        );
      assert.equal(rows.length, 1);
      assert.equal(rows[0].token_hash, tokenHash(guest.token));
      assert.equal(rows[0].expires_at.toISOString(), guest.expiresAt);
      const visible = await getState(guest);
      assert.deepEqual(
        visible.memberships.find(({ userId }) => userId === guest.user.id),
        { ...before, avatarAppearance: appearance },
      );
      assert.deepEqual(
        visible.rewards.map(({ id, requiredUserIds }) => [id, requiredUserIds]),
        rosterBefore,
      );
      const roots = visible.milestones.filter((row) => row.kind === "join");
      assert.ok(roots.length >= 2);
      for (const root of roots) {
        assert.ok(
          visible.participations.some(
            (row) =>
              row.userId === upgraded.id &&
              row.activityId === root.activityId &&
              row.status === "active",
          ),
        );
        assert.equal(
          visible.logs.filter(
            (row) =>
              row.milestoneId === root.id &&
              row.authorUserId === upgraded.id &&
              row.isSuccess,
          ).length,
          1,
        );
      }
      await upgrade({ email, password }).expect(409);
      await http().get("/api/v1/activities").set(bearer(guest)).expect(200);
      const login = (
        await http()
          .post("/api/v1/auth/login")
          .send({ email, password })
          .expect(200)
      ).body as Session;
      assert.deepEqual(login.user, upgraded);
      assert.notEqual(login.token, guest.token);
    });

    it("resolves current, other and invalid invite codes without exposing another island", async () => {
      const visitor = await join("Sage");
      const path = "/api/v1/homebases/invite-status";
      const check = (inviteCode: string | null) =>
        http().post(path).set(bearer(visitor)).send({ inviteCode });
      assert.ok(base.inviteCode && other.inviteCode);
      await check(` ${base.inviteCode} `).expect(200, {
        status: "current",
        homebaseId: base.id,
      });
      await check(other.inviteCode).expect(200, { status: "other" });
      await check("invalid-invite-code-".repeat(2)).expect(404);
      await check("bad").expect(400);
      await http().post(path).send({ inviteCode: base.inviteCode }).expect(401);
    });

    it("rate-limits guest joins, upgrades and invite checks independently of password sign-in", async () => {
      const guest = await join("River");
      const server = app.getHttpAdapter().getInstance();
      const trustProxy = server.get("trust proxy");
      server.set("trust proxy", 1);
      try {
        const ip = `2001:db8:${crypto.randomUUID().slice(0, 4)}:${crypto.randomUUID().slice(0, 4)}::1`;
        for (const path of [
          "auth/guest",
          "auth/upgrade",
          "homebases/invite-status",
        ]) {
          for (let i = 0; i < 30; i++) {
            await http()
              .post(`/api/v1/${path}`)
              .set(bearer(guest))
              .set("X-Forwarded-For", ip)
              .send({})
              .expect(400);
          }
          await http()
            .post(`/api/v1/${path}`)
            .set(bearer(guest))
            .set("X-Forwarded-For", ip)
            .send({})
            .expect(429);
        }
        await http()
          .post("/api/v1/auth/login")
          .set("X-Forwarded-For", ip)
          .send({ email: ` ${host.user.email?.toUpperCase()} `, password })
          .expect(200);
      } finally {
        server.set("trust proxy", trustProxy);
      }
    });
  },
);
