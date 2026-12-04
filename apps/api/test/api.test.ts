import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import SwaggerParser from "@apidevtools/swagger-parser";
import { createApp } from "../src/application.ts";
import { DatabaseService } from "../src/db/database.service.ts";
import { loadDatabase } from "../src/db/storage.ts";
import { parseDatabase } from "@beside/domain/validation";
import { schemas } from "../src/openapi.ts";
import {
  homebaseGardenSchema,
  type Session,
  type ApiState,
  type HomebaseGarden,
  type ExpansionZoneId,
  type PlaceRewardInput,
} from "@beside/domain/api";
import { checkMeadowPlacement, meadowPlacements } from "@beside/domain/garden";

const gardenContents = ({ serverTime, ...contents }: HomebaseGarden) => {
  assert.ok(Number.isFinite(Date.parse(serverTime ?? "")));
  return contents;
};

describe("public API contract without a database", () => {
  let app: Awaited<ReturnType<typeof createApp>>;
  before(async () => {
    app = await createApp(false);
    await app.init();
  });
  after(async () => {
    await app.close();
  });
  it("serves liveness, the explorer, and a concrete OpenAPI contract", async () => {
    const server = app.getHttpServer();
    await request(server).get("/health").expect(200, { status: "ok" });
    await request(server)
      .get("/docs")
      .expect(200)
      .expect("Content-Type", /html/);
    await request(server)
      .get("/docs/swagger-ui.css")
      .expect(200)
      .expect("Content-Type", /css/);
    const { body } = await request(server).get("/openapi.json").expect(200);
    await SwaggerParser.validate(structuredClone(body));
    assert.match(body.openapi, /^3\./);
    assert.ok(body.paths["/api/v1/logs"].post);
    assert.ok(body.paths["/api/v1/homebases/{homebaseId}/garden"].get.security);
    assert.ok(body.paths["/api/v1/homebases/{homebaseId}/live"].get.security);
    assert.ok(
      body.paths["/api/v1/homebases/{homebaseId}/garden/starter-oak"].post
        .security,
    );
    const unlock =
      body.paths["/api/v1/homebases/{homebaseId}/garden/expansions/{zoneId}"]
        .post;
    assert.ok(unlock.security);
    assert.ok(unlock.responses[200]);
    assert.ok(unlock.responses[400]);
    assert.ok(unlock.responses[403]);
    assert.ok(unlock.responses[404]);
    assert.ok(unlock.responses[409]);
    assert.deepEqual(body.components.schemas.ExpansionZoneId.enum, [
      "driftwood-cove",
      "mossback-rise",
      "gull-point",
    ]);
    assert.ok(
      body.components.schemas.HomebaseGarden.required.includes("layoutId"),
    );
    assert.ok(
      body.components.schemas.HomebaseGarden.required.includes("expansions"),
    );
    assert.ok(body.paths["/api/v1/auth/register"].post);
    const guest = body.paths["/api/v1/auth/guest"].post;
    assert.deepEqual(body.components.schemas.JoinAsGuest.required, [
      "name",
      "inviteCode",
    ]);
    assert.equal(
      body.components.schemas.JoinAsGuest.additionalProperties,
      false,
    );
    assert.ok(guest.responses[201]);
    assert.ok(guest.responses[404]);
    assert.ok(guest.responses[429]);
    const upgrade = body.paths["/api/v1/auth/upgrade"].post;
    assert.ok(upgrade.security);
    assert.ok(upgrade.responses[200]);
    assert.ok(upgrade.responses[409]);
    assert.ok(upgrade.responses[429]);
    const inviteStatus = body.paths["/api/v1/homebases/invite-status"].post;
    assert.ok(inviteStatus.security);
    assert.ok(inviteStatus.responses[200]);
    assert.ok(inviteStatus.responses[404]);
    assert.ok(inviteStatus.responses[429]);
    assert.equal(
      body.components.schemas.UpgradeGuestAccount.properties.password.minLength,
      12,
    );
    assert.ok(body.paths["/api/v1/homebases/{homebaseId}/avatar"].put.security);
    assert.equal(
      body.components.schemas.AvatarAppearance.additionalProperties,
      false,
    );
    assert.equal(body.components.schemas.CreateLog.additionalProperties, false);
    assert.ok(
      !body.components.schemas.CreateLog.required.includes("occurredAt"),
    );
    assert.equal(
      body.components.schemas.State.properties.serverTime.format,
      "date-time",
    );
    assert.ok(
      body.components.schemas.CreateMilestone.properties.upgradeRewardId,
    );
    assert.ok(
      body.components.schemas.UpdateMilestone.properties.upgradeRewardId,
    );
    assert.ok(body.components.schemas.Milestone.properties.upgradeCreditedAt);
    assert.equal(
      body.components.schemas.Reward.properties.upgradeCount.minimum,
      0,
    );
    assert.equal(
      body.components.schemas.Reward.properties.buildReadyAt.format,
      "date-time",
    );
    assert.equal(
      body.components.schemas.CreateLog.properties.authorUserId,
      undefined,
    );
    assert.equal(
      body.components.schemas.CreateLog.properties.actorId,
      undefined,
    );
    assert.ok(
      body.components.schemas.State.properties.milestones.items.properties.id,
    );
    assert.equal(
      body.components.schemas.PublicUser.properties.email,
      undefined,
    );
    assert.equal(
      body.components.schemas.Register.properties.password.minLength,
      12,
    );
    assert.ok(body.components.schemas.Register.properties.inviteCode);
    assert.ok(
      !body.components.schemas.Register.required.includes("inviteCode"),
    );
    assert.ok(
      body.components.schemas.CreateActivity.required.includes("connectionId"),
    );
    for (const [path, schema] of [
      ["homebases/{homebaseId}", "UpdateHomebase"],
      ["activities/{activityId}", "UpdateActivity"],
      ["milestones/{milestoneId}", "UpdateMilestone"],
    ] as const) {
      assert.ok(body.paths[`/api/v1/${path}`].patch);
      assert.ok(body.paths[`/api/v1/${path}`].delete);
      assert.ok(body.components.schemas[schema]);
    }
    assert.ok(body.paths["/api/v1/state"].get.security);
    await request(server).get("/openapi.yaml").expect(200);
  });
  it("requires a session and validates credentials before touching the database", async () => {
    await request(app.getHttpServer()).get("/api/v1/state").expect(401);
    await request(app.getHttpServer())
      .get("/api/v1/homebases/some-island/live")
      .expect(401);
    const { body } = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({ name: "Test", email: "invalid", password: "short" })
      .expect(400);
    assert.ok(
      body.issues.some((issue: { path: string }) => issue.path === "email"),
    );
  });
  it("publishes the exclusive reward choice for milestone create and patch requests", async () => {
    const { body } = await request(app.getHttpServer())
      .get("/openapi.json")
      .expect(200);
    const conflict = {
      type: "object",
      required: ["itemId", "upgradeRewardId"],
      properties: {
        itemId: { type: "string" },
        upgradeRewardId: { type: "string" },
      },
    };
    const { CreateMilestone, UpdateMilestone } = body.components.schemas;
    assert.deepEqual(CreateMilestone.not, conflict);
    assert.deepEqual(UpdateMilestone.not, conflict);
    assert.ok(CreateMilestone.required.includes("itemId"));
    for (const schema of [CreateMilestone, UpdateMilestone]) {
      assert.equal(schema.properties.itemId.nullable, true);
      assert.equal(schema.properties.upgradeRewardId.nullable, true);
      assert.ok(!schema.required?.includes("upgradeRewardId"));
    }
    assert.ok(!UpdateMilestone.required?.includes("itemId"));
  });
  it("rejects unauthenticated cron requests before touching the database", async () => {
    await request(app.getHttpServer()).get("/api/cron/milestones").expect(401);
    await request(app.getHttpServer())
      .get("/api/cron/milestones")
      .set("Authorization", "Bearer not-a-cron-secret")
      .expect(401);
  });
  it("allows configured browser origins and never caches account responses", async () => {
    const server = app.getHttpServer();
    await request(server)
      .options("/api/v1/auth/login")
      .set("Origin", "http://localhost:3002")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type")
      .expect(204)
      .expect("Access-Control-Allow-Origin", "http://localhost:3002");
    // Reward placement and agreement use PUT from browsers too.
    const preflight = await request(server)
      .options("/api/v1/rewards/any/agreement")
      .set("Origin", "http://localhost:3002")
      .set("Access-Control-Request-Method", "PUT")
      .expect(204);
    assert.match(
      preflight.headers["access-control-allow-methods"] ?? "",
      /PUT/,
    );
    await request(server)
      .get("/api/v1/state")
      .set("Origin", "http://localhost:3002")
      .expect(401)
      .expect("Cache-Control", "no-store");
    const response = await request(server)
      .options("/api/v1/auth/login")
      .set("Origin", "https://unrelated.example.test")
      .set("Access-Control-Request-Method", "POST")
      .expect(204);
    assert.equal(response.headers["access-control-allow-origin"], undefined);
  });
});

describe(
  "PostgreSQL API integration",
  { skip: !process.env.TEST_DATABASE_URL },
  () => {
    let app: Awaited<ReturnType<typeof createApp>>;
    let alice: Session, bob: Session, stranger: Session;
    let aliceBaseId: string;
    const nonce = crypto.randomUUID();
    const password = "test-only-password-12345";
    const auth = (session: Session) => ({
      Authorization: `Bearer ${session.token}`,
    });
    const state = async (session: Session): Promise<ApiState> =>
      (
        await request(app.getHttpServer())
          .get("/api/v1/state")
          .set(auth(session))
          .expect(200)
      ).body;
    const create = async (
      session: Session,
      path: string,
      body: object,
      status = 201,
    ) =>
      (
        await request(app.getHttpServer())
          .post(`/api/v1/${path}`)
          .set(auth(session))
          .send(body)
          .expect(status)
      ).body;
    const milestoneBody = (
      activityId: string,
      itemId: string | null = null,
    ) => ({
      activityId,
      parentId: null,
      name: "First chapter",
      quantity: 1,
      policy: "open",
      startAt: null,
      endAt: null,
      itemId,
    });
    const logBody = (milestoneId: string, externalKey: string) => ({
      milestoneId,
      isSuccess: true,
      title: "Finished first chapter",
      durationMinutes: 20,
      occurredAt: new Date(Date.now() - 1000).toISOString(),
      origin: "manual",
      externalKey,
    });
    before(async () => {
      process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
      app = await createApp(false);
      await app.init();
      const register = async (name: string): Promise<Session> =>
        (
          await request(app.getHttpServer())
            .post("/api/v1/auth/register")
            .send({ name, email: `${name}.${nonce}@example.test`, password })
            .expect(201)
        ).body;
      alice = await register("Alice");
      bob = await register("Bob");
      stranger = await register("Stranger");
      aliceBaseId = (await state(alice)).connections[0]!.id;
    });
    after(async () => {
      await app.close();
    });
    it("creates real accounts, hashes credentials, and provisions inviteable home bases", async () => {
      const snapshot = await state(alice);
      assert.equal(snapshot.users.length, 1);
      assert.equal(snapshot.users[0]!.id, alice.user.id);
      assert.equal("email" in snapshot.users[0]!, false);
      assert.equal(snapshot.connections.length, 1);
      assert.equal("personalOwnerId" in snapshot.connections[0]!, false);
      const { body: bases } = await request(app.getHttpServer())
        .get("/api/v1/homebases")
        .set(auth(alice))
        .expect(200);
      assert.match(bases[0].inviteCode, /^[A-Za-z0-9_-]{32}$/);
      assert.deepEqual(bases[0].memberIds, [alice.user.id]);
      assert.ok(
        snapshot.activityTemplates.length > 0 &&
          snapshot.rewardItems.length > 0,
      );
      await request(app.getHttpServer()).get("/health/ready").expect(200);
      const pool = app.get(DatabaseService).getPool();
      const { rows } = await pool.query(
        "SELECT password_hash FROM auth_credential WHERE user_id = $1",
        [alice.user.id],
      );
      assert.notEqual(rows[0].password_hash, password);
      assert.equal(
        (
          await pool.query("SELECT 1 FROM auth_session WHERE token_hash = $1", [
            alice.token,
          ])
        ).rowCount,
        0,
      );
      assert.ok(alice.user.email);
      const { body } = await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .send({ email: ` \t${alice.user.email.toUpperCase()}\n `, password })
        .expect(200);
      assert.equal(body.user.id, alice.user.id);
      await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .send({ email: alice.user.email, password: "wrong-password-12345" })
        .expect(401);
    });
    it("joins an initial home base during signup without creating another, including existing activities", async () => {
      const activity = await create(alice, "activities", {
        templateId: "read-book",
        name: "Ready before my friend joins",
        target: 3,
        connectionId: aliceBaseId,
      });
      const milestone = await create(
        alice,
        "milestones",
        milestoneBody(activity.entityId, "oak-tree"),
      );
      const before = await state(alice);
      const rewardId = before.milestones.find(
        (row) => row.id === milestone.entityId,
      )!.rewardId;
      const { body: bases } = await request(app.getHttpServer())
        .get("/api/v1/homebases")
        .set(auth(alice))
        .expect(200);
      const pool = app.get(DatabaseService).getPool();
      const count = Number(
        (await pool.query("SELECT count(*) FROM homebase")).rows[0].count,
      );
      const { body: friend } = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({
          name: "Invited friend",
          email: `friend.${nonce}@example.test`,
          password,
          inviteCode: `  ${bases[0].inviteCode}  `,
        })
        .expect(201);
      const snapshot = await state(friend);
      assert.deepEqual(
        snapshot.connections.map((base) => base.id),
        [aliceBaseId],
      );
      assert.equal(
        Number(
          (await pool.query("SELECT count(*) FROM homebase")).rows[0].count,
        ),
        count,
      );
      const person = snapshot.participations.find(
        (row) =>
          row.activityId === activity.entityId && row.userId === friend.user.id,
      )!;
      assert.equal(person.status, "active");
      const root = snapshot.milestones.find(
        (row) => row.activityId === activity.entityId && row.kind === "join",
      )!;
      assert.equal(
        snapshot.logs.filter(
          (log) =>
            log.authorUserId === friend.user.id &&
            log.milestoneId === root.id &&
            log.isSuccess,
        ).length,
        1,
      );
      assert.deepEqual(
        snapshot.rewards.find((row) => row.id === rewardId)!.requiredUserIds,
        [alice.user.id],
      );
      assert.ok(
        snapshot.logShares.some((share) => share.connectionId === aliceBaseId),
      );
      const { body: friendBases } = await request(app.getHttpServer())
        .get("/api/v1/homebases")
        .set(auth(friend))
        .expect(200);
      assert.equal(friendBases[0].inviteCode, bases[0].inviteCode);
      // Joining again is idempotent for membership and automatic start logs.
      await create(
        friend,
        "homebases/join",
        { inviteCode: bases[0].inviteCode },
        200,
      );
      assert.equal((await state(friend)).logs.length, snapshot.logs.length);
    });
    it("rolls invalid signup invitations back entirely and treats a blank code as no invitation", async () => {
      const email = `retry.${nonce}@example.test`;
      const pool = app.get(DatabaseService).getPool();
      const counts = async () =>
        (
          await pool.query(
            "SELECT (SELECT count(*) FROM app_user) AS users, (SELECT count(*) FROM homebase) AS bases, (SELECT count(*) FROM homebase_member) AS members, (SELECT count(*) FROM auth_credential) AS credentials, (SELECT count(*) FROM auth_session) AS sessions",
          )
        ).rows[0];
      const before = await counts();
      const { body: error } = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({
          name: "Retry",
          email,
          password,
          inviteCode: "invalid-invitation-code",
        })
        .expect(404);
      assert.match(error.message, /Invitation code was not found/);
      assert.deepEqual(await counts(), before);
      assert.equal(
        (await pool.query("SELECT 1 FROM app_user WHERE email = $1", [email]))
          .rowCount,
        0,
      );
      const { body: account } = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ name: "Retry", email, password, inviteCode: "   " })
        .expect(201);
      const { body: bases } = await request(app.getHttpServer())
        .get("/api/v1/homebases")
        .set(auth(account))
        .expect(200);
      assert.equal(bases.length, 1);
      assert.deepEqual(bases[0].memberIds, [account.user.id]);
      assert.ok(bases[0].inviteCode);
      const snapshot = await state(account);
      assert.equal(snapshot.connections.length, 1);
      await create(account, "activities", {
        templateId: "read-book",
        name: "My initial base is ordinary",
        target: 3,
        connectionId: bases[0].id,
      });
      await create(
        stranger,
        "activities",
        {
          templateId: "read-book",
          name: "Inaccessible base",
          target: 3,
          connectionId: bases[0].id,
        },
        400,
      );
    });
    it("keeps private subjects, activity history, and emails away from unrelated users", async () => {
      const subject = await create(alice, "subjects", {
        templateId: "book",
        title: "A private book",
        metadata: { Author: "Test Author" },
      });
      const activity = await create(alice, "activities", {
        templateId: "read-book",
        name: "Private reading",
        connectionId: aliceBaseId,
        target: 3,
        subjectIds: [subject.entityId],
      });
      const snapshot = await state(alice);
      assert.ok(snapshot.subjects.some((row) => row.id === subject.entityId));
      assert.ok(snapshot.logs.some((log) => log.origin === "automation"));
      assert.equal(
        (await state(stranger)).activities.some(
          (row) => row.id === activity.entityId,
        ),
        false,
      );
      await create(
        stranger,
        "milestones",
        milestoneBody(activity.entityId),
        400,
      );
      await create(
        stranger,
        `activities/${activity.entityId}/subjects`,
        { subjectId: subject.entityId },
        400,
      );
      await create(
        alice,
        "activities",
        {
          templateId: "read-book",
          name: "Forged author",
          target: 3,
          actorId: bob.user.id,
        },
        400,
      );
    });
    it("serializes concurrent cooperative completions and idempotent retries", async () => {
      const base = await create(alice, "homebases", {
        name: "Reading friends",
      });
      await create(bob, "homebases/join", { inviteCode: base.inviteCode }, 200);
      const activity = await create(alice, "activities", {
        templateId: "read-book",
        name: "Shared reading",
        target: 3,
        connectionId: base.id,
      });
      const milestone = await create(
        alice,
        "milestones",
        milestoneBody(activity.entityId, "oak-tree"),
      );
      const a = logBody(milestone.entityId, `alice-${nonce}`),
        b = logBody(milestone.entityId, `bob-${nonce}`);
      const results = await Promise.all([
        create(alice, "logs", a, 200),
        create(alice, "logs", a, 200),
        create(bob, "logs", b, 200),
        create(bob, "logs", b, 200),
      ]);
      assert.equal(results.filter((result) => result.duplicate).length, 2);
      assert.equal(results[0].entityId, results[1].entityId);
      const snapshot = await state(alice);
      const reward = snapshot.rewards.find(
        (row) =>
          row.id ===
          snapshot.milestones.find((row) => row.id === milestone.entityId)
            ?.rewardId,
      )!;
      assert.ok(reward.obtainedAt);
      assert.deepEqual(
        new Set(reward.requiredUserIds),
        new Set([alice.user.id, bob.user.id]),
      );
      assert.equal(
        snapshot.events.filter(
          (event) =>
            event.type === "reward.obtained" && event.entityId === reward.id,
        ).length,
        1,
      );
      assert.equal(
        snapshot.logs.filter((log) => log.milestoneId === milestone.entityId)
          .length,
        2,
      );
      assert.equal(
        (await state(stranger)).rewards.some((row) => row.id === reward.id),
        false,
      );
      await create(
        alice,
        "logs",
        { ...a, externalKey: `another-${nonce}` },
        400,
      );
      const replay = await create(alice, "logs", a, 200);
      assert.equal(replay.duplicate, true);
      // A late member joins existing activities; the earned reward's saved roster stays unchanged.
      await create(
        stranger,
        "homebases/join",
        { inviteCode: base.inviteCode },
        200,
      );
      const late = await state(stranger);
      assert.ok(
        late.participations.some(
          (p) =>
            p.activityId === activity.entityId &&
            p.userId === stranger.user.id &&
            p.status === "active",
        ),
      );
      assert.equal(
        late.rewards
          .find((row) => row.id === reward.id)!
          .requiredUserIds.includes(stranger.user.id),
        false,
      );
    });
    it("uses server submission time and rejects forged authors", async () => {
      const activity = await create(alice, "activities", {
        templateId: "reading-habit",
        name: "Scheduled reading",
        connectionId: aliceBaseId,
        target: 1,
      });
      const milestone = await create(alice, "milestones", {
        ...milestoneBody(activity.entityId),
        policy: "deadline",
        endAt: "2020-01-01T00:00:00.000Z",
      });
      await create(
        alice,
        "logs",
        {
          ...logBody(milestone.entityId, `expired-${nonce}`),
          occurredAt: "2019-01-01T00:00:00.000Z",
        },
        400,
      );
      await create(
        alice,
        "logs",
        {
          ...logBody(milestone.entityId, `forged-${nonce}`),
          authorUserId: bob.user.id,
        },
        400,
      );
      const open = await create(
        alice,
        "milestones",
        milestoneBody(activity.entityId),
      );
      await create(
        alice,
        "logs",
        {
          ...logBody(open.entityId, `future-${nonce}`),
          occurredAt: "2099-01-01T00:00:00.000Z",
        },
        400,
      );
    });
    it("records immediate attendance at server time and replays it without another log", async () => {
      const activity = await create(alice, "activities", {
        templateId: "read-book",
        name: "Immediate attendance",
        connectionId: aliceBaseId,
        target: 1,
      });
      const now = Date.now();
      const stamp = (minutes: number) =>
        new Date(now + minutes * 60_000).toISOString();
      const paced = (startAt: string, endAt: string) =>
        create(alice, "milestones", {
          ...milestoneBody(activity.entityId),
          policy: "paced",
          startAt,
          endAt,
        });
      const [open, future, closed] = await Promise.all([
        paced(stamp(-5), stamp(5)),
        paced(stamp(5), stamp(10)),
        paced(stamp(-10), stamp(-5)),
      ]);
      const immediate = (milestoneId: string) => ({
        milestoneId,
        isSuccess: true,
        title: "I was there",
        durationMinutes: 0,
        origin: "manual",
        externalKey: `attendance:${milestoneId}`,
      });
      for (const milestone of [future, closed])
        await create(alice, "logs", immediate(milestone.entityId), 400);
      await create(
        alice,
        "logs",
        { ...immediate(open.entityId), occurredAt: stamp(1) },
        400,
      );
      const first = await create(alice, "logs", immediate(open.entityId), 200);
      const retry = await create(alice, "logs", immediate(open.entityId), 200);
      assert.equal(first.duplicate, false);
      assert.deepEqual(retry, { entityId: first.entityId, duplicate: true });
      const snapshot = await state(alice);
      const [log, ...duplicates] = snapshot.logs.filter(
        (row) => row.milestoneId === open.entityId,
      );
      assert.ok(log);
      assert.equal(duplicates.length, 0);
      assert.equal(log.occurredAt, log.createdAt);
      assert.ok(Date.parse(log.occurredAt) >= now);
      assert.ok(
        Date.parse(snapshot.serverTime ?? "") >= Date.parse(log.occurredAt),
      );
    });
    it("shares one starter oak with members and rejects invalid, concurrent, and unrelated placements", async () => {
      const base = await create(alice, "homebases", {
        name: "Starter oak garden",
      });
      await create(bob, "homebases/join", { inviteCode: base.inviteCode }, 200);
      const path = `/api/v1/homebases/${base.id}/garden`;
      const server = app.getHttpServer();
      const get = (session: Session) =>
        request(server).get(path).set(auth(session));
      const plant = (session: Session, x: number, y: number) =>
        request(server)
          .post(`${path}/starter-oak`)
          .set(auth(session))
          .send({ x, y });
      await request(server).get(path).expect(401);
      await get(stranger).expect(404);
      await plant(stranger, 104, 104).expect(404);
      const initial = homebaseGardenSchema.parse(
        (await get(alice).expect(200)).body,
      );
      assert.equal(initial.layoutId, "meadow-v1");
      assert.equal(initial.oak, null);
      assert.deepEqual(initial.rewards, []);
      assert.deepEqual(
        initial.expansions.map(({ status }) => status),
        ["locked", "locked", "locked"],
      );
      await plant(alice, 224, 144).expect(400);
      await plant(alice, 144, 104).expect(400);
      await plant(alice, 104, 105).expect(400);
      await plant(alice, 288, 104).expect(400);
      await request(server)
        .post(`${path}/starter-oak`)
        .set(auth(alice))
        .send({ x: 104, y: 104, itemId: "pine-tree" })
        .expect(400);
      const results = await Promise.all([
        plant(alice, 104, 104),
        plant(bob, 184, 104),
      ]);
      assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
      const garden = results.find(({ status }) => status === 200)!.body;
      assert.equal(garden.oak.itemId, "oak-tree");
      assert.equal(garden.expansions[0].status, "eligible");
      assert.deepEqual(
        gardenContents((await get(bob).expect(200)).body),
        gardenContents(garden),
      );
      assert.deepEqual(
        gardenContents(
          (await plant(alice, garden.oak.x, garden.oak.y).expect(200)).body,
        ),
        gardenContents(garden),
      );
      await get(stranger).expect(404);
      await request(server)
        .delete(`/api/v1/homebases/${base.id}`)
        .set(auth(alice))
        .expect(200);
      await get(bob).expect(404);
    });
    it("clears expansions in order, counts distinct earned and placed keepsakes, and preserves the first unlock", async () => {
      const base = await create(alice, "homebases", {
        name: "Island expansions",
      });
      await create(bob, "homebases/join", { inviteCode: base.inviteCode }, 200);
      const server = app.getHttpServer();
      const path = `/api/v1/homebases/${base.id}/garden`;
      const unlock = (session: Session, zone: string) =>
        request(server).post(`${path}/expansions/${zone}`).set(auth(session));
      const garden = async () =>
        homebaseGardenSchema.parse(
          (await request(server).get(path).set(auth(alice)).expect(200)).body,
        );
      const expansion = (snapshot: HomebaseGarden, zoneId: ExpansionZoneId) =>
        snapshot.expansions.find((zone) => zone.zoneId === zoneId)!;
      const cove = "driftwood-cove";
      const rise = "mossback-rise";
      const point = "gull-point";
      const place = (rewardId: string, x: number, y: number) =>
        request(server)
          .put(`${path}/rewards/${rewardId}`)
          .set(auth(alice))
          .send({ x, y });

      await request(server).post(`${path}/expansions/${cove}`).expect(401);
      await unlock(stranger, cove).expect(404);
      await unlock(alice, "missing-zone").expect(400);
      await unlock(alice, cove).expect(409);

      const activity = await create(alice, "activities", {
        templateId: "read-book",
        name: "Read along the coast",
        connectionId: base.id,
        target: 1,
      });
      const milestones: string[] = [];
      for (let index = 0; index < 6; index++) {
        const { entityId } = await create(alice, "milestones", {
          ...milestoneBody(activity.entityId, "sunflower"),
          name: `Chapter ${index + 1}`,
        });
        milestones.push(entityId);
      }
      const planned = await state(alice);
      const rewardIds = milestones.map(
        (id) =>
          planned.milestones.find((milestone) => milestone.id === id)!
            .rewardId!,
      );
      // The keepsakes share a catalog item but each has its own earned state.
      const earn = async (milestoneId: string) => {
        for (const session of [alice, bob])
          await create(
            session,
            "logs",
            logBody(milestoneId, `expansion:${session.user.id}:${milestoneId}`),
            200,
          );
      };
      for (const milestone of milestones.slice(0, 2)) await earn(milestone);
      const locked = await place(rewardIds[0]!, -72, 120).expect(400);
      assert.equal(
        locked.body.message,
        "Clear that island area before placing there.",
      );

      const planted = homebaseGardenSchema.parse(
        (
          await request(server)
            .post(`${path}/starter-oak`)
            .set(auth(alice))
            .send({ x: 216, y: 224 })
            .expect(200)
        ).body,
      );
      assert.equal(expansion(planted, cove).status, "eligible");
      assert.deepEqual(expansion(planted, cove).requirements, [
        { kind: "starterOak", required: 1, current: 1 },
      ]);
      await unlock(alice, rise).expect(409);
      const clears = await Promise.all([
        unlock(alice, cove).expect(200),
        unlock(bob, cove).expect(200),
      ]);
      const first = expansion(
        homebaseGardenSchema.parse(clears[0]!.body),
        cove,
      );
      assert.equal(first.status, "unlocked");
      assert.ok(first.unlockedAt);
      assert.ok([alice.user.id, bob.user.id].includes(first.unlockedByUserId!));
      assert.deepEqual(
        expansion(homebaseGardenSchema.parse(clears[1]!.body), cove),
        first,
      );
      await unlock(alice, rise).expect(409);
      await place(rewardIds[0]!, -72, 120).expect(200);
      const readyForRise = expansion(await garden(), rise);
      assert.equal(readyForRise.status, "eligible");
      assert.deepEqual(readyForRise.requirements, [
        { kind: "zoneUnlocked", zoneId: cove, required: 1, current: 1 },
        { kind: "earnedRewards", required: 2, current: 2 },
        { kind: "placedRewards", required: 1, current: 1 },
      ]);
      await unlock(alice, point).expect(409);
      await unlock(bob, rise).expect(200);
      for (const milestone of milestones.slice(2, 5)) await earn(milestone);
      await place(rewardIds[1]!, 104, 104).expect(200);
      await place(rewardIds[1]!, 184, 104).expect(200); // Moving still counts as one.
      await unlock(alice, point).expect(409);
      await place(rewardIds[2]!, 104, 104).expect(200);
      const readyForPoint = expansion(await garden(), point);
      assert.equal(readyForPoint.status, "eligible");
      assert.deepEqual(readyForPoint.requirements, [
        { kind: "zoneUnlocked", zoneId: rise, required: 1, current: 1 },
        { kind: "earnedRewards", required: 5, current: 5 },
        { kind: "placedRewards", required: 3, current: 3 },
      ]);
      const complete = homebaseGardenSchema.parse(
        (await unlock(alice, point).expect(200)).body,
      );
      assert.deepEqual(
        complete.expansions.map(({ status }) => status),
        ["unlocked", "unlocked", "unlocked"],
      );
      assert.deepEqual(expansion(complete, cove), first);
      assert.ok(complete.rewards.some(({ x, y }) => x === -72 && y === 120));
    });
    it("lets the roster agree on an equal-value reward, then place and move it once earned", async () => {
      const server = app.getHttpServer();
      const base = await create(alice, "homebases", { name: "Equal rewards" });
      await create(bob, "homebases/join", { inviteCode: base.inviteCode }, 200);
      const activity = await create(alice, "activities", {
        templateId: "read-book",
        name: "Read Dune together",
        connectionId: base.id,
        target: 1,
      });
      const milestone = await create(
        alice,
        "milestones",
        milestoneBody(activity.entityId, "star-statue"),
      );
      const rewardId = (await state(alice)).milestones.find(
        (m) => m.id === milestone.entityId,
      )!.rewardId!;
      const agreements = (session: Session) =>
        request(server)
          .get(`/api/v1/homebases/${base.id}/reward-agreements`)
          .set(auth(session));
      const agree = (session: Session) =>
        request(server)
          .put(`/api/v1/rewards/${rewardId}/agreement`)
          .set(auth(session));
      const garden = (session: Session) =>
        request(server)
          .get(`/api/v1/homebases/${base.id}/garden`)
          .set(auth(session));
      const place = (session: Session, x: number, y: number) =>
        request(server)
          .put(`/api/v1/homebases/${base.id}/garden/rewards/${rewardId}`)
          .set(auth(session))
          .send({ x, y });
      const who = (rows: { userId: string; itemId: string }[]) =>
        rows.map(({ userId, itemId }) => [userId, itemId]);

      // Picking the item is the proposer's agreement.
      assert.deepEqual(who((await agreements(alice).expect(200)).body), [
        [alice.user.id, "star-statue"],
      ]);
      await agreements(stranger).expect(404);
      await agree(stranger).expect(404);
      const agreed = (await agree(bob).expect(200)).body;
      assert.deepEqual(
        who(agreed).sort(),
        [
          [alice.user.id, "star-statue"],
          [bob.user.id, "star-statue"],
        ].sort(),
      );
      await agree(bob).expect(200); // Idempotent.

      // Suggesting another item replaces the proposal; earlier agreements stop counting.
      await request(server)
        .patch(`/api/v1/milestones/${milestone.entityId}`)
        .set(auth(bob))
        .send({ itemId: "sunflower" })
        .expect(200);
      assert.deepEqual(who((await agreements(alice).expect(200)).body), [
        [bob.user.id, "sunflower"],
      ]);
      await agree(alice).expect(200);

      // Nothing lands before everyone completes the milestone.
      // The island stores the same meadow pixels, choosing 16px tile centres.
      const centres = meadowPlacements().filter(
        ({ x, y }) => x % 16 === 8 && y % 16 === 8,
      );
      const spot = centres[0]!;
      const other = centres.find(
        (point) => !checkMeadowPlacement(point, [spot]),
      )!;
      await place(alice, spot!.x, spot!.y).expect(409);
      await create(
        alice,
        "logs",
        logBody(milestone.entityId, `eq-a-${nonce}`),
        200,
      );
      await place(alice, spot!.x, spot!.y).expect(409);
      await create(
        bob,
        "logs",
        logBody(milestone.entityId, `eq-b-${nonce}`),
        200,
      );
      const earned = (await state(bob)).rewards.find((r) => r.id === rewardId)!;
      assert.ok(earned.obtainedAt);
      assert.equal(earned.itemId, "sunflower");
      await agree(alice).expect(409);

      await place(alice, 224, 144).expect(400); // The pond.
      await place(alice, spot!.x, spot!.y + 1).expect(400); // Off the grid.
      await place(stranger, spot!.x, spot!.y).expect(404);
      const placed = (await place(alice, spot!.x, spot!.y).expect(200)).body;
      assert.deepEqual(
        placed.rewards.map(
          (r: {
            rewardId: string;
            itemId: string;
            x: number;
            y: number;
            placedByUserId: string;
          }) => [r.rewardId, r.itemId, r.x, r.y, r.placedByUserId],
        ),
        [[rewardId, "sunflower", spot!.x, spot!.y, alice.user.id]],
      );
      // Safe retries preserve the placement and its build deadline.
      assert.deepEqual(
        gardenContents((await place(alice, spot.x, spot.y).expect(200)).body),
        gardenContents(placed),
      );
      assert.deepEqual(
        gardenContents((await garden(bob).expect(200)).body),
        gardenContents(placed),
      );

      // The starter oak cannot be planted on top of it, and vice versa.
      await request(server)
        .post(`/api/v1/homebases/${base.id}/garden/starter-oak`)
        .set(auth(bob))
        .send(spot)
        .expect(400);
      const moved = (await place(bob, other!.x, other!.y).expect(200)).body;
      assert.equal(
        moved.rewards[0].buildReadyAt,
        placed.rewards[0].buildReadyAt,
      );
      assert.deepEqual(
        [
          moved.rewards[0].x,
          moved.rewards[0].y,
          moved.rewards[0].placedByUserId,
        ],
        [other!.x, other!.y, bob.user.id],
      );
      const oakGarden = (
        await request(server)
          .post(`/api/v1/homebases/${base.id}/garden/starter-oak`)
          .set(auth(bob))
          .send(spot)
          .expect(200)
      ).body;
      assert.equal(oakGarden.rewards.length, 1);
      await place(alice, spot!.x, spot!.y).expect(400);

      // Deleting the milestone removes its reward from the meadow.
      await request(server)
        .delete(`/api/v1/milestones/${milestone.entityId}`)
        .set(auth(alice))
        .expect(200);
      assert.deepEqual((await garden(alice).expect(200)).body.rewards, []);
      assert.deepEqual((await agreements(alice).expect(200)).body, []);
    });
    it("credits upgrades once per shared milestone and preserves them after deletion", async () => {
      const server = app.getHttpServer();
      const base = await create(alice, "homebases", {
        name: "Shared upgrades",
      });
      await create(bob, "homebases/join", { inviteCode: base.inviteCode }, 200);
      const activityIn = (connectionId: string, name: string) =>
        create(alice, "activities", {
          templateId: "read-book",
          name,
          connectionId,
          target: 1,
        });
      const source = await activityIn(base.id, "Read together");
      const sequel = await activityIn(base.id, "Read the sequel");
      const outsider = await activityIn(aliceBaseId, "Personal read");
      const earned = await create(
        alice,
        "milestones",
        milestoneBody(source.entityId, "cozy-cottage"),
      );
      const rewardId = (await state(alice)).milestones.find(
        (m) => m.id === earned.entityId,
      )!.rewardId!;
      const upgradeBody = {
        ...milestoneBody(sequel.entityId),
        upgradeRewardId: rewardId,
      };
      await create(alice, "milestones", upgradeBody, 400);
      const log = (session: Session, milestoneId: string) =>
        create(
          session,
          "logs",
          logBody(milestoneId, `${nonce}:${session.user.id}:${milestoneId}`),
          200,
        );
      await log(alice, earned.entityId);
      await log(bob, earned.entityId);
      await create(
        alice,
        "milestones",
        { ...upgradeBody, activityId: outsider.entityId },
        400,
      );
      await create(
        alice,
        "milestones",
        { ...upgradeBody, itemId: "sunflower" },
        400,
      );
      const gardenPath = `/api/v1/homebases/${base.id}/garden`;
      const spot = meadowPlacements([])[0]!;
      const placed: HomebaseGarden = (
        await request(server)
          .put(`${gardenPath}/rewards/${rewardId}`)
          .set(auth(bob))
          .send(spot)
          .expect(200)
      ).body;
      const initial = placed.rewards[0]!;
      const gardenRevision = async () =>
        (
          await request(server)
            .get(`/api/v1/homebases/${base.id}/live`)
            .set(auth(bob))
            .expect(200)
        ).body.gardenRevision;
      assert.equal(await gardenRevision(), placed.revision);
      let revisionBeforeUpgrade = placed.revision;
      assert.equal(initial.upgradeCount, 0);
      assert.ok(
        Date.parse(initial.buildReadyAt!) > Date.parse(initial.placedAt),
      );

      const milestones: string[] = [];
      for (let count = 1; count <= 4; count++) {
        const planned = await create(
          alice,
          "milestones",
          count === 1
            ? milestoneBody(sequel.entityId, "sunflower")
            : upgradeBody,
        );
        const path = `/api/v1/milestones/${planned.entityId}`;
        if (count === 1) {
          const patch = (changes: object) =>
            request(server).patch(path).set(auth(alice)).send(changes);
          // The request validator rejects an explicit conflict, and the command
          // also checks omitted fields against the existing reward choice.
          const conflict = await patch({
            itemId: "sunflower",
            upgradeRewardId: rewardId,
          }).expect(400);
          assert.ok(
            conflict.body.issues.some(
              (issue: { path: string }) => issue.path === "upgradeRewardId",
            ),
          );
          await patch({ upgradeRewardId: rewardId }).expect(400);
          await request(server)
            .patch(path)
            .set(auth(alice))
            .send({ itemId: null, upgradeRewardId: rewardId })
            .expect(200);
          await patch({ itemId: "sunflower" }).expect(400);
        }
        milestones.push(planned.entityId);
        await log(alice, planned.entityId);
        assert.equal(await gardenRevision(), revisionBeforeUpgrade);
        const partial = await state(alice);
        const plan = partial.milestones.find((m) => m.id === planned.entityId)!;
        assert.deepEqual(
          new Set(plan.upgradeRequiredUserIds),
          new Set([alice.user.id, bob.user.id]),
        );
        assert.equal(plan.rewardId, null);
        assert.equal(plan.upgradeCreditedAt, null);
        assert.equal(
          partial.rewards.find((r) => r.id === rewardId)!.upgradeCount,
          count - 1,
        );
        await request(server)
          .patch(path)
          .set(auth(alice))
          .send({ upgradeRewardId: null })
          .expect(400);
        const results = await Promise.all([
          log(bob, planned.entityId),
          log(bob, planned.entityId),
        ]);
        assert.deepEqual(results.map((result) => result.duplicate).sort(), [
          false,
          true,
        ]);
        const upgraded = await gardenRevision();
        assert.notEqual(upgraded, revisionBeforeUpgrade);
        revisionBeforeUpgrade = upgraded;
        const completed = await state(bob);
        const credited = completed.milestones.find(
          (m) => m.id === planned.entityId,
        )!;
        const reward = completed.rewards.find((r) => r.id === rewardId)!;
        assert.equal(reward.upgradeCount, count);
        assert.equal(
          Date.parse(reward.buildReadyAt!) -
            Date.parse(credited.upgradeCreditedAt!),
          10_000,
        );
      }
      await request(server)
        .delete(`/api/v1/milestones/${milestones[0]}`)
        .set(auth(alice))
        .expect(200);
      const kept = await state(alice);
      assert.equal(
        kept.rewards.find((r) => r.id === rewardId)!.upgradeCount,
        4,
      );
      assert.equal(
        kept.events.filter(
          (e) => e.type === "reward.upgraded" && e.entityId === rewardId,
        ).length,
        4,
      );
      const garden: HomebaseGarden = (
        await request(server).get(gardenPath).set(auth(bob)).expect(200)
      ).body;
      assert.equal(garden.rewards[0]!.upgradeCount, 4);
      assert.equal(garden.rewards[0]!.itemId, "cozy-cottage");
      await request(server)
        .delete(`/api/v1/milestones/${earned.entityId}`)
        .set(auth(alice))
        .expect(200);
      const removed = await state(alice);
      assert.ok(!removed.rewards.some((r) => r.id === rewardId));
      assert.ok(
        !removed.milestones.some((m) => m.upgradeRewardId === rewardId),
      );
    });
    it("rejects solo upgrade planning, rule changes and credit after a co-earner leaves another activity", async () => {
      const server = app.getHttpServer();
      const base = await create(alice, "homebases", { name: "Joint cottage" });
      await create(bob, "homebases/join", { inviteCode: base.inviteCode }, 200);
      const start = (name: string) =>
        create(alice, "activities", {
          templateId: "read-book",
          name,
          connectionId: base.id,
          target: 1,
        });
      const source = await start("First book");
      const sequel = await start("Second book");
      const original = await create(
        alice,
        "milestones",
        milestoneBody(source.entityId, "cozy-cottage"),
      );
      await create(
        alice,
        "logs",
        logBody(original.entityId, `solo-source-a-${nonce}`),
        200,
      );
      await create(
        bob,
        "logs",
        logBody(original.entityId, `solo-source-b-${nonce}`),
        200,
      );
      const before = await state(bob);
      const rewardId = before.milestones.find(
        (m) => m.id === original.entityId,
      )!.rewardId!;
      const root = before.milestones.find(
        (m) => m.activityId === sequel.entityId && m.kind === "join",
      )!;
      const upgrade = {
        ...milestoneBody(sequel.entityId),
        upgradeRewardId: rewardId,
      };
      const editable = await create(alice, "milestones", upgrade);
      const checkedIn = await create(alice, "milestones", upgrade);
      await create(
        bob,
        "logs",
        logBody(checkedIn.entityId, `before-leave-${nonce}`),
        200,
      );
      await create(
        bob,
        "logs",
        { ...logBody(root.id, `solo-leave-${nonce}`), isSuccess: false },
        200,
      );
      const scheduleUpdate = await request(server)
        .patch(`/api/v1/milestones/${editable.entityId}`)
        .set(auth(alice))
        .send({
          policy: "deadline",
          endAt: new Date(Date.now() + 3_600_000).toISOString(),
        })
        .expect(400);
      assert.match(scheduleUpdate.body.message, /all co-earners/);
      await create(
        alice,
        "logs",
        logBody(checkedIn.entityId, `after-leave-${nonce}`),
        200,
      );

      const rejected = await create(
        alice,
        "milestones",
        {
          ...milestoneBody(sequel.entityId),
          upgradeRewardId: rewardId,
        },
        400,
      );
      assert.match(rejected.message, /all co-earners/);
      const schedulePath = `activities/${sequel.entityId}/schedules`;
      const schedule = {
        name: "Read chapter 2",
        quantity: 1,
        itemId: "sunflower",
        timeZone: "UTC",
        startDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
        startTime: "09:00",
        endTime: "10:00",
        recurrence: { frequency: "daily" },
        count: 1,
      };
      await create(
        alice,
        schedulePath,
        { ...schedule, itemId: null, upgradeRewardId: rewardId },
        400,
      );
      await create(alice, schedulePath, schedule);
      const occurrence = (await state(alice)).milestones.find(
        (m) => m.activityId === sequel.entityId && m.name === schedule.name,
      )!;
      const response = await request(server)
        .patch(`/api/v1/milestones/${occurrence.id}`)
        .set(auth(alice))
        .send({ itemId: null, upgradeRewardId: rewardId })
        .expect(400);
      assert.match(response.body.message, /all co-earners/);
      const after = await state(alice);
      assert.equal(
        after.milestones.find((m) => m.id === editable.entityId)!.policy,
        "open",
      );
      assert.equal(
        after.milestones.find((m) => m.id === checkedIn.entityId)!
          .upgradeCreditedAt,
        null,
      );
      assert.equal(
        after.events.some(
          (event) =>
            event.type === "reward.upgraded" && event.entityId === rewardId,
        ),
        false,
      );
      assert.deepEqual(
        after.milestones.find((m) => m.id === occurrence.id),
        occurrence,
      );
      assert.equal(
        after.rewards.find((reward) => reward.id === rewardId)!.upgradeCount,
        0,
      );
    });
    it("proposes a recurring schedule's reward on behalf of its creator", async () => {
      const server = app.getHttpServer();
      const base = await create(alice, "homebases", { name: "Weekly flowers" });
      await create(bob, "homebases/join", { inviteCode: base.inviteCode }, 200);
      const activity = await create(alice, "activities", {
        templateId: "read-book",
        name: "Weekly reading",
        connectionId: base.id,
        target: 1,
      });
      const today = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Toronto",
      }).format(new Date());
      await create(bob, `activities/${activity.entityId}/schedules`, {
        name: "Reading session",
        quantity: 1,
        timeZone: "America/Toronto",
        startDate: today,
        startTime: "00:00",
        endTime: "23:59",
        recurrence: { frequency: "daily", interval: 1 },
        count: 3,
        itemId: "pink-tulip",
      });
      const snapshot = await state(alice);
      const rewardIds = snapshot.milestones
        .filter((m) => m.activityId === activity.entityId && m.rewardId)
        .map((m) => m.rewardId);
      assert.equal(rewardIds.length, 3);
      const { body } = await request(server)
        .get(`/api/v1/homebases/${base.id}/reward-agreements`)
        .set(auth(alice))
        .expect(200);
      assert.deepEqual(
        body.map(
          (row: { rewardId: string; userId: string; itemId: string }) => [
            row.userId,
            row.itemId,
          ],
        ),
        rewardIds.map(() => [bob.user.id, "pink-tulip"]),
      );
    });
    it("supports member-authorized CRUD with transactional cascades and revoked invitations", async () => {
      const server = app.getHttpServer();
      const base = await create(alice, "homebases", { name: "CRUD base" });
      await create(bob, "homebases/join", { inviteCode: base.inviteCode }, 200);
      const subject = await create(alice, "subjects", {
        templateId: "book",
        title: "Keep this subject",
      });
      const activity = await create(alice, "activities", {
        templateId: "read-book",
        connectionId: base.id,
        name: "CRUD activity",
        target: 10,
        subjectIds: [subject.entityId],
      });
      const sibling = await create(alice, "activities", {
        templateId: "read-book",
        connectionId: base.id,
        name: "Keep sibling activity",
        target: 10,
      });
      const parent = await create(
        alice,
        "milestones",
        milestoneBody(activity.entityId, "oak-tree"),
      );
      const child = await create(alice, "milestones", {
        ...milestoneBody(activity.entityId, "sunflower"),
        parentId: parent.entityId,
      });
      const patch = async (
        session: Session,
        path: string,
        body: object,
        status = 200,
      ) =>
        request(server)
          .patch(`/api/v1/${path}`)
          .set(auth(session))
          .send(body)
          .expect(status);
      const remove = async (session: Session, path: string, status = 200) =>
        request(server)
          .delete(`/api/v1/${path}`)
          .set(auth(session))
          .expect(status);
      const { serverTime: originalTime, ...original } = await state(alice);
      for (const path of [
        `homebases/${base.id}`,
        `activities/${activity.entityId}`,
        `milestones/${parent.entityId}`,
      ]) {
        await patch(stranger, path, { name: "Forbidden" }, 400);
        await remove(stranger, path, 400);
        await request(server).delete(`/api/v1/${path}`).expect(401);
      }
      const { serverTime: latestTime, ...unchanged } = await state(alice);
      assert.deepEqual(unchanged, original);
      assert.ok(Date.parse(latestTime ?? "") >= Date.parse(originalTime ?? ""));
      await patch(bob, `homebases/${base.id}`, { name: "Renamed CRUD base" });
      await patch(bob, `activities/${activity.entityId}`, {
        name: "Renamed CRUD activity",
        description: "Edited together",
        target: 25,
      });
      let snapshot = await state(alice);
      assert.equal(
        snapshot.connections.find((row) => row.id === base.id)!.name,
        "Renamed CRUD base",
      );
      assert.equal(
        snapshot.activities.find((row) => row.id === activity.entityId)!
          .description,
        "Edited together",
      );
      assert.equal(
        snapshot.participations.find(
          (row) =>
            row.activityId === activity.entityId && row.userId === bob.user.id,
        )!.target,
        25,
      );
      assert.equal(
        snapshot.participations.find(
          (row) =>
            row.activityId === activity.entityId &&
            row.userId === alice.user.id,
        )!.target,
        10,
      );
      // Changing/removing rewards exercises FK-safe updates before deletion.
      await patch(alice, `milestones/${parent.entityId}`, {
        itemId: null,
        quantity: 2,
        parentId: null,
      });
      snapshot = await state(alice);
      assert.equal(
        snapshot.milestones.find((row) => row.id === parent.entityId)!.rewardId,
        null,
      );
      await patch(alice, `milestones/${parent.entityId}`, {
        itemId: "oak-tree",
      });
      await patch(
        alice,
        `milestones/${parent.entityId}`,
        { parentId: child.entityId },
        400,
      );
      await patch(
        alice,
        `milestones/${parent.entityId}`,
        { policy: "paced", startAt: null, endAt: null },
        400,
      );
      await patch(alice, `activities/${activity.entityId}`, {}, 400);
      await patch(
        alice,
        `activities/${activity.entityId}`,
        { connectionId: aliceBaseId },
        400,
      );
      await create(
        alice,
        "logs",
        logBody(child.entityId, `crud-a-${nonce}`),
        200,
      );
      await create(
        bob,
        "logs",
        logBody(child.entityId, `crud-b-${nonce}`),
        200,
      );
      snapshot = await state(alice);
      const root = snapshot.milestones.find(
        (row) => row.activityId === activity.entityId && row.kind === "join",
      )!;
      const rewardId = snapshot.milestones.find(
        (row) => row.id === child.entityId,
      )!.rewardId!;
      assert.ok(
        snapshot.rewards.find((row) => row.id === rewardId)!.obtainedAt,
      );
      await patch(bob, `milestones/${child.entityId}`, {
        name: "Renamed completed milestone",
      });
      await patch(bob, `milestones/${child.entityId}`, { quantity: 3 }, 400);
      await remove(alice, `milestones/${root.id}`, 400);
      await patch(
        alice,
        `milestones/${root.id}`,
        { name: "No root editing" },
        400,
      );
      await remove(bob, `milestones/${parent.entityId}`);
      snapshot = await state(alice);
      assert.ok(
        !snapshot.milestones.some((row) =>
          [parent.entityId, child.entityId].includes(row.id),
        ),
      );
      assert.ok(
        !snapshot.logs.some((row) => row.milestoneId === child.entityId),
      );
      assert.ok(!snapshot.rewards.some((row) => row.id === rewardId));
      assert.ok(snapshot.milestones.some((row) => row.id === root.id));
      await remove(bob, `activities/${activity.entityId}`);
      snapshot = await state(alice);
      assert.ok(
        !snapshot.activities.some((row) => row.id === activity.entityId),
      );
      assert.ok(snapshot.activities.some((row) => row.id === sibling.entityId));
      assert.ok(snapshot.subjects.some((row) => row.id === subject.entityId));
      await remove(bob, `homebases/${base.id}`);
      snapshot = await state(alice);
      assert.ok(!snapshot.connections.some((row) => row.id === base.id));
      assert.ok(
        !snapshot.activities.some((row) => row.id === sibling.entityId),
      );
      const pool = app.get(DatabaseService).getPool();
      assert.equal(
        (
          await pool.query(
            "SELECT 1 FROM homebase_invite WHERE homebase_id = $1",
            [base.id],
          )
        ).rowCount,
        0,
      );
      assert.equal(
        (
          await pool.query(
            "SELECT 1 FROM homebase_member WHERE connection_id = $1",
            [base.id],
          )
        ).rowCount,
        0,
      );
      assert.equal(
        (
          await pool.query(
            "SELECT 1 FROM participation WHERE activity_id = $1",
            [activity.entityId],
          )
        ).rowCount,
        0,
      );
      await create(
        stranger,
        "homebases/join",
        { inviteCode: base.inviteCode },
        404,
      );
      await patch(
        alice,
        `homebases/${base.id}`,
        { name: "Already deleted" },
        400,
      );
      assert.doesNotThrow(() => schemas.State.parse(snapshot));
      const full = await app
        .get(DatabaseService)
        .transaction(false, (client) => loadDatabase(client));
      assert.doesNotThrow(() => parseDatabase(full));
    });
    it("round-trips a valid domain model through relational persistence", async () => {
      const snapshot = await app
        .get(DatabaseService)
        .transaction(false, (client) => loadDatabase(client));
      assert.doesNotThrow(() => parseDatabase(snapshot));
      schemas.State.parse(await state(alice));
      const db = app.get(DatabaseService);
      await assert.rejects(
        db.transaction(true, async (client) => {
          const log = snapshot.logs.find((row) => row.isSuccess)!;
          await client.query(
            "INSERT INTO activity_log SELECT $1, author_user_id, milestone_id, is_success, subject_id, category, title, quantity, unit, duration_minutes, occurred_at, origin, NULL, created_at FROM activity_log WHERE id = $2",
            [`copy_${nonce}`, log.id],
          );
        }),
        (error: unknown) => (error as { code: string }).code === "23505",
      );
    });
    it("credits concurrent welcome walks once per player without crediting the island", async () => {
      const base = await create(alice, "homebases", { name: "Walk practice" });
      const garden = "/api/v1/homebases/" + base.id + "/garden";
      const server = app.getHttpServer();
      const oak = meadowPlacements()[0]!;
      const destination = meadowPlacements([oak])[0]!;
      const claim = (actor: Session, point = destination) =>
        request(server)
          .put(garden + "/intro-walk")
          .set(auth(actor))
          .send(point);
      await request(server)
        .put(garden + "/intro-walk")
        .send(destination)
        .expect(401);
      await claim(stranger).expect(404);
      await claim(alice).expect(409);
      await request(server)
        .post(garden + "/starter-oak")
        .set(auth(alice))
        .send(oak)
        .expect(200);
      await claim(alice, { x: destination.x + 1, y: destination.y }).expect(
        400,
      );
      await create(bob, "homebases/join", { inviteCode: base.inviteCode }, 200);
      const { body: before } = await request(server)
        .get(garden)
        .set(auth(bob))
        .expect(200);
      const replies = await Promise.all([
        claim(alice).expect(200),
        claim(alice).expect(200),
      ]);
      for (const { body } of replies) {
        assert.deepEqual(body.introReward, { points: 10, earned: true });
        assert.equal(body.firstTour.points, before.firstTour.points);
      }
      const { body: other } = await request(server)
        .get(garden)
        .set(auth(bob))
        .expect(200);
      assert.deepEqual(other.introReward, { points: 10, earned: false });
      const count = await app
        .get(DatabaseService)
        .transaction(false, (c) =>
          c.query(
            "SELECT player_id FROM player_intro_completion WHERE player_id=$1",
            [alice.user.id],
          ),
        );
      assert.equal(count.rowCount, 1);
    });
    it("keeps the first of two concurrent cottage builds, but allows an explicit move", async () => {
      const base = await create(alice, "homebases", { name: "Two builders" });
      await create(bob, "homebases/join", { inviteCode: base.inviteCode }, 200);
      const garden = `/api/v1/homebases/${base.id}/garden`;
      const server = app.getHttpServer();
      const oak = meadowPlacements()[0]!;
      await request(server)
        .post(garden + "/starter-oak")
        .set(auth(alice))
        .send(oak)
        .expect(200);
      const {
        body: { firstTour: tour },
      } = await request(server)
        .put(garden + "/first-tour")
        .set(auth(alice))
        .send({})
        .expect(200);
      for (const member of [alice, bob]) {
        await request(server)
          .put(`/api/v1/rewards/${tour.rewardId}/agreement`)
          .set(auth(member))
          .expect(200);
        await create(
          member,
          "logs",
          logBody(tour.milestoneId, "first-tour:" + tour.milestoneId),
          200,
        );
      }
      const load = async (member: Session): Promise<HomebaseGarden> =>
        (await request(server).get(garden).set(auth(member)).expect(200)).body;
      const before = await Promise.all([load(alice), load(bob)]);
      assert.equal(before[0]!.firstTour?.points, 10);
      const [a, b, destination] = meadowPlacements([oak]);
      assert.ok(a && b && destination);
      const place = async (
        actor: Session,
        body: PlaceRewardInput,
      ): Promise<HomebaseGarden> =>
        (
          await request(server)
            .put(garden + "/rewards/" + tour.rewardId)
            .set(auth(actor))
            .send(body)
            .expect(200)
        ).body;
      const cottage = (g: HomebaseGarden) => {
        const matches = g.rewards.filter((r) => r.rewardId === tour.rewardId);
        assert.equal(matches.length, 1);
        assert.equal(matches[0]!.itemId, "cozy-cottage");
        return matches[0]!;
      };
      const [one, two] = await Promise.all([
        place(alice, { ...a, onlyIfUnplaced: true }),
        place(bob, { ...b, onlyIfUnplaced: true }),
      ]);
      const first = cottage(one);
      assert.deepEqual(cottage(two), first);
      assert.ok(first.buildReadyAt);
      assert.ok([alice.user.id, bob.user.id].includes(first.placedByUserId!));
      const aliceWon = first.placedByUserId === alice.user.id;
      assert.deepEqual({ x: first.x, y: first.y }, aliceWon ? a : b);
      const other = aliceWon ? bob : alice;
      assert.deepEqual(cottage(await load(other)), first);

      const moved = cottage(await place(other, destination));
      assert.deepEqual({ x: moved.x, y: moved.y }, destination);
      assert.equal(moved.placedByUserId, other.user.id);
      assert.equal(moved.buildReadyAt, first.buildReadyAt);
      // A delayed build must not undo the intentional move.
      assert.deepEqual(
        cottage(await place(alice, { ...a, onlyIfUnplaced: true })),
        moved,
      );
      const after = await Promise.all([load(alice), load(bob)]);
      after.forEach((g, i) => {
        assert.deepEqual(cottage(g), moved);
        assert.deepEqual(g.firstTour, before[i]!.firstTour);
        assert.deepEqual(g.introReward, before[i]!.introReward);
      });
    });
    it("pins one real pending board milestone after the solo walk without awarding or starting the team tour", async () => {
      const owner = stranger;
      const base = await create(owner, "homebases", { name: "First board" });
      const garden = "/api/v1/homebases/" + base.id + "/garden";
      const server = app.getHttpServer();
      const save = (actor: Session, name = "Plan a morning walk") =>
        request(server)
          .put(garden + "/intro-milestone")
          .set(auth(actor))
          .send({ name });
      await save(alice).expect(404);
      await save(owner, " ").expect(400);
      await save(owner, "x".repeat(81)).expect(400);
      await save(owner).expect(409);
      const oak = meadowPlacements()[0]!;
      await request(server)
        .post(garden + "/starter-oak")
        .set(auth(owner))
        .send(oak)
        .expect(200);
      await save(owner).expect(409);
      const before = (
        await request(server)
          .put(garden + "/intro-walk")
          .set(auth(owner))
          .send(meadowPlacements([oak])[0]!)
          .expect(200)
      ).body;
      const guest = (
        await request(server)
          .post("/api/v1/auth/guest")
          .send({ name: "Board visitor", inviteCode: base.inviteCode })
          .expect(201)
      ).body;
      await save(guest).expect(403);
      await save(owner).expect(409);
      await request(server)
        .post("/api/v1/auth/logout")
        .set(auth(guest))
        .expect(204);
      const [one, two] = await Promise.all([
        save(owner).expect(200),
        save(owner).expect(200),
      ]);
      const pin = one.body.introMilestone;
      assert.ok(pin.id);
      assert.deepEqual(pin, {
        id: pin.id,
        activityId: pin.activityId,
        name: "Plan a morning walk",
        completed: false,
      });
      assert.deepEqual(two.body.introMilestone, pin);
      assert.deepEqual(one.body.firstTour, before.firstTour);
      assert.deepEqual(one.body.introReward, { points: 10, earned: true });
      const s = await state(owner);
      const achievements = s.milestones.filter((m) => m.name === pin.name);
      assert.equal(achievements.length, 1);
      assert.equal(achievements[0]!.id, pin.id);
      assert.equal(achievements[0]!.activityId, pin.activityId);
      assert.equal(achievements[0]!.rewardId, null);
      assert.equal(
        s.logs.some((l) => l.milestoneId === pin.id),
        false,
      );
      await create(bob, "homebases/join", { inviteCode: base.inviteCode }, 200);
      assert.equal(
        (await request(server).get(garden).set(auth(bob)).expect(200)).body
          .introMilestone,
        null,
      );
      assert.deepEqual(
        (await save(owner, "Retry after a join").expect(200)).body
          .introMilestone,
        pin,
      );
      const team = (
        await request(server)
          .put(garden + "/first-tour")
          .set(auth(owner))
          .send({})
          .expect(200)
      ).body;
      assert.equal(team.firstTour.started, true);
      assert.notEqual(team.firstTour.milestoneId, pin.id);
      // Opening the pin is read-only. Retrying the same explicit completion
      // (for example, after a lost response) still records exactly one check-in.
      const checkIn = logBody(pin.id, `attendance:${pin.id}`);
      await Promise.all([
        create(owner, "logs", checkIn, 200),
        create(owner, "logs", checkIn, 200),
      ]);
      const recorded = (await state(owner)).logs.filter(
        (log) =>
          log.milestoneId === pin.id &&
          log.authorUserId === owner.user.id &&
          log.isSuccess,
      );
      assert.equal(recorded.length, 1);
      const after = (
        await request(server).get(garden).set(auth(owner)).expect(200)
      ).body;
      assert.deepEqual(after.introMilestone, { ...pin, completed: true });
      assert.deepEqual(after.firstTour, team.firstTour);
      assert.deepEqual(after.introReward, before.introReward);
      // A later team milestone still needs each actual player's distinct check-in.
      const teamId = team.firstTour.milestoneId;
      await create(owner, "logs", logBody(teamId, "board-team-first"), 200);
      await create(bob, "logs", logBody(teamId, "board-team-last"), 200);
      const together = (
        await request(server).get(garden).set(auth(owner)).expect(200)
      ).body;
      assert.equal(together.firstTour.visits, 2);
      assert.equal(together.firstTour.points, 10);
      assert.ok(
        together.unplacedRewards.some(
          (r: { id: string; itemId: string }) =>
            r.id === team.firstTour.rewardId && r.itemId === "cozy-cottage",
        ),
      );
      assert.deepEqual(together.introReward, before.introReward);
    });
    it("revokes a bearer session on logout", async () => {
      await request(app.getHttpServer())
        .get("/api/v1/auth/me")
        .set(auth(bob))
        .expect(200);
      await request(app.getHttpServer())
        .post("/api/v1/auth/logout")
        .set(auth(bob))
        .expect(204);
      await request(app.getHttpServer())
        .get("/api/v1/state")
        .set(auth(bob))
        .expect(401);
    });
  },
);
