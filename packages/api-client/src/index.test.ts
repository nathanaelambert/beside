import { it } from "node:test";
import assert from "node:assert/strict";
import {
  ApiError,
  BesideClient,
  type HomebaseGarden,
  type HomebaseLive,
} from "./index.ts";

it("checks only the scoped island signal with bearer auth and optional cursors", async () => {
  const calls: string[] = [];
  const stable: HomebaseLive = {
    joinCursor: "42",
    gardenRevision: "3",
    membersVersion: "0123456789abcdef0123456789abcdef",
    joinedUserIds: [],
  };
  const client = new BesideClient(
    "https://api.example.test",
    async (url, init) => {
      calls.push(String(url));
      assert.equal(init?.method, "GET");
      assert.equal(
        new Headers(init?.headers).get("Authorization"),
        "Bearer island-session",
      );
      return Response.json(stable);
    },
  );
  client.setToken("island-session");
  assert.deepEqual(await client.homebaseLive("base/1"), stable);
  await client.homebaseLive("base/1", {
    membersVersion: stable.membersVersion,
    after: stable.joinCursor,
  });
  assert.deepEqual(calls, [
    "https://api.example.test/api/v1/homebases/base%2F1/live",
    `https://api.example.test/api/v1/homebases/base%2F1/live?membersVersion=${stable.membersVersion}&after=42`,
  ]);
});

it("aborts an island signal when the viewer leaves its scope", async () => {
  let signal: AbortSignal | undefined;
  const client = new BesideClient(
    "https://api.example.test",
    async (_url, init) => {
      signal = init?.signal ?? undefined;
      return new Promise((_resolve, reject) => {
        signal?.addEventListener(
          "abort",
          () => reject(new Error("cancelled")),
          { once: true },
        );
      });
    },
  );
  const scope = new AbortController();
  const pending = client.homebaseLive("base", {}, scope.signal);
  scope.abort();
  await assert.rejects(pending, /cancelled/);
  assert.equal(signal?.aborted, true);
});

it("unlocks an expansion with bearer authorization and returns the garden snapshot", async () => {
  const garden: HomebaseGarden = {
    layoutId: "meadow-v1",
    oak: { itemId: "oak-tree", x: 104, y: 104 },
    rewards: [],
    expansions: [
      {
        zoneId: "driftwood-cove",
        status: "unlocked",
        requirements: [{ kind: "starterOak", required: 1, current: 1 }],
        unlockedAt: "2026-12-02T12:00:00.000Z",
        unlockedByUserId: "u1",
      },
    ],
  };
  const client = new BesideClient(
    "https://api.example.test",
    async (url, init) => {
      assert.equal(
        String(url),
        "https://api.example.test/api/v1/homebases/base%2F1/garden/expansions/driftwood-cove",
      );
      assert.equal(init?.method, "POST");
      assert.equal(init?.body, undefined);
      assert.equal(
        new Headers(init?.headers).get("Authorization"),
        "Bearer island-session",
      );
      return Response.json(garden);
    },
  );
  client.setToken("island-session");
  assert.deepEqual(
    await client.unlockHomebaseExpansion("base/1", "driftwood-cove"),
    garden,
  );
});

it("exposes recurring schedules with bearer authorization and encoded identifiers", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const client = new BesideClient("https://api.example.test", (async (
    url,
    init,
  ) => {
    calls.push({ url: String(url), init });
    return Response.json({});
  }) as typeof fetch);
  client.setToken("schedule-session");
  const configuration = {
    name: "Wednesday",
    quantity: 1,
    timeZone: "America/Toronto",
    startDate: "2030-01-02",
    startTime: "09:00",
    endTime: "10:00",
    recurrence: { frequency: "weekly" as const, weekdays: [3] },
  };
  await client.createSchedule("activity/1", configuration);
  await client.schedules("activity/1");
  await client.deleteSchedule("schedule/1");
  assert.deepEqual(
    calls.map((c) => [c.url, c.init?.method]),
    [
      [
        "https://api.example.test/api/v1/activities/activity%2F1/schedules",
        "POST",
      ],
      [
        "https://api.example.test/api/v1/activities/activity%2F1/schedules",
        "GET",
      ],
      ["https://api.example.test/api/v1/schedules/schedule%2F1", "DELETE"],
    ],
  );
  assert.deepEqual(JSON.parse(String(calls[0]!.init?.body)), configuration);
  assert.ok(
    calls.every(
      (c) =>
        new Headers(c.init?.headers).get("Authorization") ===
        "Bearer schedule-session",
    ),
  );
});

it("calls browser fetch with the global receiver", async () => {
  const client = new BesideClient("https://api.example.test", function (
    this: typeof globalThis,
  ) {
    assert.equal(this, globalThis);
    return Promise.resolve(Response.json({}));
  } as typeof fetch);
  await client.state();
});

it("uses bearer authorization, preserves idempotency keys, and encodes identifiers", async () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  const client = new BesideClient("https://api.example.test/", (async (
    url,
    init,
  ) => {
    requests.push({ url: String(url), init });
    return Response.json({ entityId: "log_1", duplicate: false });
  }) as typeof fetch);
  client.setToken("session-token");
  await client.shareLog("log/1", ["homebase_1"]);
  assert.equal(
    requests[0]!.url,
    "https://api.example.test/api/v1/logs/log%2F1/shares",
  );
  assert.equal(
    new Headers(requests[0]!.init?.headers).get("Authorization"),
    "Bearer session-token",
  );
  await client.recordLog({
    milestoneId: "m1",
    isSuccess: true,
    title: "Done",
    durationMinutes: 0,
    occurredAt: "2026-01-01T00:00:00.000Z",
    origin: "manual",
    externalKey: "retry-key",
  });
  assert.equal(
    JSON.parse(String(requests[1]!.init?.body)).externalKey,
    "retry-key",
  );
  await client.recordLog({
    milestoneId: "m1",
    isSuccess: true,
    title: "I was there",
    durationMinutes: 0,
    origin: "manual",
    externalKey: "attendance:m1",
  });
  assert.equal(
    "occurredAt" in JSON.parse(String(requests[2]!.init?.body)),
    false,
  );
});
it("returns validation errors and supports an empty logout response", async () => {
  const client = new BesideClient("https://api.example.test", (async () =>
    Response.json(
      {
        message: "Invalid milestone",
        issues: [{ path: "milestoneId", message: "Required" }],
      },
      { status: 400 },
    )) as typeof fetch);
  await assert.rejects(
    client.state(),
    (error) =>
      error instanceof ApiError &&
      error.status === 400 &&
      error.issues?.[0]?.path === "milestoneId",
  );
  const logout = new BesideClient(
    "https://api.example.test",
    (async () => new Response(null, { status: 204 })) as typeof fetch,
  );
  await assert.doesNotReject(() => logout.logout());
});

it("sends typed CRUD changes with encoded identifiers and bearer authorization", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const client = new BesideClient("https://api.example.test", (async (
    url,
    init,
  ) => {
    calls.push({ url: String(url), init });
    return Response.json({ entityId: "saved", duplicate: false });
  }) as typeof fetch);
  client.setToken("session-token");
  await client.updateHomebase("base/1", "New name");
  await client.deleteHomebase("base/1");
  await client.updateActivity("activity/1", {
    description: "New description",
    target: 12,
  });
  await client.deleteActivity("activity/1");
  await client.updateMilestone("milestone/1", { name: "New title" });
  await client.deleteMilestone("milestone/1");
  assert.deepEqual(
    calls.map((call) => [new URL(call.url).pathname, call.init?.method]),
    [
      ["/api/v1/homebases/base%2F1", "PATCH"],
      ["/api/v1/homebases/base%2F1", "DELETE"],
      ["/api/v1/activities/activity%2F1", "PATCH"],
      ["/api/v1/activities/activity%2F1", "DELETE"],
      ["/api/v1/milestones/milestone%2F1", "PATCH"],
      ["/api/v1/milestones/milestone%2F1", "DELETE"],
    ],
  );
  assert.deepEqual(JSON.parse(String(calls[2]!.init!.body)), {
    description: "New description",
    target: 12,
  });
  assert.ok(
    calls.every(
      (call) =>
        new Headers(call.init?.headers).get("Authorization") ===
        "Bearer session-token",
    ),
  );
});

it("plans a reward upgrade through the milestone API", async () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  const client = new BesideClient("https://api.example.test", (async (
    url,
    init,
  ) => {
    requests.push({ url: String(url), init });
    return Response.json({ entityId: "milestone/1", duplicate: false });
  }) as typeof fetch);
  const choice = { itemId: null, upgradeRewardId: "reward/1" };
  const plan = {
    activityId: "activity/1",
    parentId: null,
    name: "Read the sequel",
    quantity: 1,
    policy: "open" as const,
    startAt: null,
    endAt: null,
    ...choice,
  };
  await client.createMilestone(plan);
  await client.updateMilestone("milestone/1", choice);
  assert.deepEqual(
    requests.map(({ url, init }) => [
      url,
      init?.method,
      JSON.parse(String(init?.body)),
    ]),
    [
      ["https://api.example.test/api/v1/milestones", "POST", plan],
      [
        "https://api.example.test/api/v1/milestones/milestone%2F1",
        "PATCH",
        choice,
      ],
    ],
  );
});

it("keeps the bearer token when upgrading the guest and saving island avatar art", async () => {
  const guest = {
    id: "user_1",
    name: "Rowan",
    email: null,
    isGuest: true,
    color: "moss",
  };
  const member = { ...guest, email: "rowan@example.test", isGuest: false };
  const appearance = {
    version: 1,
    skin: "deep",
    hair: "ponytail",
    hairColor: "chestnut",
    glasses: "round",
    outfit: "sage-tunic",
  } as const;
  const requests: {
    path: string;
    authorization: string | null;
    body: unknown;
    method?: string;
  }[] = [];
  const client = new BesideClient(
    "https://api.example.test",
    async (url, init) => {
      const parsed = new URL(String(url));
      const path = parsed.pathname + parsed.search;
      requests.push({
        path,
        authorization: new Headers(init?.headers).get("Authorization"),
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
        method: init?.method,
      });
      switch (parsed.pathname) {
        case "/api/v1/auth/guest":
          return Response.json(
            {
              token: "guest-token",
              user: guest,
              expiresAt: "2030-01-01T00:00:00Z",
            },
            { status: 201 },
          );
        case "/api/v1/auth/upgrade":
          return Response.json(member);
        case "/api/v1/homebases":
          return Response.json([]);
        default:
          return Response.json(appearance);
      }
    },
  );
  const join = { name: guest.name, inviteCode: "invite/code" };
  const upgrade = { email: member.email, password: "my-long-test-password" };
  assert.deepEqual((await client.joinAsGuest(join)).user, guest);
  await client.homebases(join.inviteCode);
  assert.deepEqual(await client.upgradeGuestAccount(upgrade), member);
  assert.deepEqual(
    await client.saveHomebaseAvatar("island/1", appearance),
    appearance,
  );
  assert.deepEqual(requests, [
    {
      method: "POST",
      path: "/api/v1/auth/guest",
      authorization: null,
      body: join,
    },
    {
      method: "GET",
      path: "/api/v1/homebases?inviteCode=invite%2Fcode",
      authorization: "Bearer guest-token",
      body: undefined,
    },
    {
      method: "POST",
      path: "/api/v1/auth/upgrade",
      authorization: "Bearer guest-token",
      body: upgrade,
    },
    {
      method: "PUT",
      path: "/api/v1/homebases/island%2F1/avatar",
      authorization: "Bearer guest-token",
      body: appearance,
    },
  ]);
});

it("defers activation and revokes an earlier session without changing the current bearer", async () => {
  const session = { token: "older-guest" };
  const calls: [string, string | null, unknown][] = [];
  const client = new BesideClient(
    "https://api.example.test",
    async (url, init) => {
      const path = new URL(String(url)).pathname;
      calls.push([
        path,
        new Headers(init?.headers).get("Authorization"),
        init?.body && JSON.parse(String(init.body)),
      ]);
      if (path.endsWith("/logout")) return new Response(null, { status: 204 });
      if (path.endsWith("/invite-status"))
        return Response.json({ status: "other" });
      return Response.json(session);
    },
  );
  const inviteCode = "another-island-invitation";
  client.setToken("newer-member");
  await client.joinAsGuest(
    { name: "Sage", inviteCode },
    { activateSession: false },
  );
  await client.revokeSession(session.token);
  assert.deepEqual(await client.inviteStatus(inviteCode), { status: "other" });
  assert.deepEqual(calls, [
    ["/api/v1/auth/guest", "Bearer newer-member", { name: "Sage", inviteCode }],
    ["/api/v1/auth/logout", "Bearer older-guest", undefined],
    ["/api/v1/homebases/invite-status", "Bearer newer-member", { inviteCode }],
  ]);
});

it("propagates a lost upgrade response body after the successful HTTP headers", async () => {
  const timeout = new DOMException(
    "Timed out reading the response",
    "AbortError",
  );
  const client = new BesideClient(
    "https://api.example.test",
    async () =>
      new Response(
        new ReadableStream({ start: (stream) => stream.error(timeout) }),
      ),
  );
  await assert.rejects(
    client.upgradeGuestAccount({
      email: "sage@example.test",
      password: "a-long-test-password",
    }),
    (error) => error === timeout,
  );
});

it("reads, saves and deletes milestone linked notes with encoded identifiers", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const summary = {
    milestoneId: "milestone/1",
    noteCount: 1,
    unlocked: true,
    notes: [],
  };
  const client = new BesideClient("https://api.example.test", (async (
    url,
    init,
  ) => {
    calls.push({ url: String(url), init });
    return Response.json(init?.method === "GET" ? [summary] : summary);
  }) as typeof fetch);
  client.setToken("session-token");
  assert.deepEqual(await client.milestoneNotes("activity/1"), [summary]);
  assert.deepEqual(
    await client.saveMilestoneNote("milestone/1", { body: "Great day" }),
    summary,
  );
  assert.deepEqual(await client.deleteMilestoneNote("milestone/1"), summary);
  assert.deepEqual(
    calls.map((call) => [new URL(call.url).pathname, call.init?.method]),
    [
      ["/api/v1/activities/activity%2F1/milestone-notes", "GET"],
      ["/api/v1/milestones/milestone%2F1/notes/me", "PUT"],
      ["/api/v1/milestones/milestone%2F1/notes/me", "DELETE"],
    ],
  );
  assert.deepEqual(JSON.parse(String(calls[1]!.init!.body)), {
    body: "Great day",
  });
  assert.equal(calls[0]!.init?.body, undefined);
  assert.equal(calls[2]!.init?.body, undefined);
  assert.ok(
    calls.every(
      (call) =>
        new Headers(call.init?.headers).get("Authorization") ===
        "Bearer session-token",
    ),
  );
});
