# Beside API

A NestJS API for mobile and web, deployed separately from the website and
playground. PostgreSQL is hosted on Neon. The initial schema follows the current
playground model; it is disposable while product decisions are changing.

## Run locally

From the repository root, use Node 24 and the repository's pnpm version:

```sh
pnpm install
docker compose -f apps/api/compose.yaml up -d
cp apps/api/.env.example apps/api/.env
pnpm --filter @beside/api db:migrate
pnpm --filter @beside/api dev
```

An existing PostgreSQL database works too: set `DATABASE_URL` in `apps/api/.env`.
Use a separate local/test database instead of the production Neon connection.
The migration seeds templates and the eight reward items, with no demo accounts.
Register without an invitation code to create an ordinary, inviteable home base.
Pass optional `inviteCode` during registration to join an existing home base instead;
no extra base is created. An invalid code rolls back the account so signup can be retried.
Invited signups and new invitation joins start with a randomly selected avatar.
The migrator can be run again safely and uses a transaction and migration lock.

- API: `http://localhost:3001/api/v1`
- Interactive OpenAPI explorer: `http://localhost:3001/docs`
- OpenAPI JSON: `http://localhost:3001/openapi.json`
- OpenAPI YAML: `http://localhost:3001/openapi.yaml`
- Process liveness: `/health`
- Database and migration readiness: `/health/ready`

Docs and liveness work before database configuration. Data routes require a
configured, migrated database. `PORT` defaults to 3001.

## Use the API

### Island updates

`GET /api/v1/homebases/:homebaseId/live` needs a bearer session and membership
in that home base. Invitation codes grant no read access. Guests may read their
own island's signal and garden, but this does not change their write or
activity permissions. The response is private and uncached; it contains only:

- `membersVersion` and the ordered public `members` roster (IDs, display names,
  and saved avatar appearances). Send the previous `membersVersion` to omit an
  unchanged roster. Guests cease to appear when their last session expires or
  is revoked.
- `joinCursor` and `joinedUserIds`. Send the last `joinCursor` as `after` only
  during an uninterrupted session viewing that island. Omit it for the first
  snapshot or after reconnecting: existing members should appear without
  greetings. Repeating a join or editing a name/avatar does not create a new
  admission.
- `gardenRevision`, a decimal string. Read only this island's `/garden` when
  the revision differs from the cached snapshot. Garden reads and writes
  return the saved `revision`, `unplacedRewards`, and `serverTime`.
  Revisions change with committed oak planting, expansion clearing,
  earned/unplaced inventory, reward placement and construction upgrades, not
  when a build timer completes. Display completion from `buildReadyAt`
  relative to the snapshot's `serverTime`.

The client subscribes to `GET /api/v1/homebases/:homebaseId/events` with
a bearer header, not a timer. This private SSE response sends an initial
snapshot and then the changed roster or garden revision. Heartbeat comments
keep the transport open but issue no SQL. Reconnection starts from current
state, without replaying greetings. Session expiry/revocation is enforced.
If the host cannot keep a direct `LISTEN` session open (503), the client falls
back to a one-shot `/live` + `/garden` snapshot so builds stay unblocked.

Apply migrations 014 and 015 before rolling out the API, then update clients.
Committed PostgreSQL changes notify one direct LISTEN connection per API
instance with active viewers; use `DATABASE_URL_UNPOOLED` when the normal
URL uses transaction pooling. Messages contain only the island ID. Each
interested stream rechecks membership and its own session before emitting;
guest expiry schedules a check at its deadline. No viewer means no listener.
Configure the proxy/host for streaming without buffering. Host-imposed
connection time limits cause reconnections.

### Guest visits and saved accounts

| Request | Input and result |
| --- | --- |
| `POST /api/v1/auth/guest` | Send `{ name, inviteCode }`. Returns `201` with `{ token, expiresAt, user }` and a 30-day bearer session. The profile has `email: null` and `isGuest: true`. An invalid invitation returns `404` and rolls back the visit. |
| `POST /api/v1/auth/upgrade` | Send `{ email, password, name? }` with the guest bearer token. Returns `200` with the same user's upgraded profile and `isGuest: false`. An existing account or occupied email returns `409`. |
| `PUT /api/v1/homebases/:homebaseId/avatar` | Send a version 1 appearance with `skin`, `hair`, `hairColor`, `glasses`, and `outfit`. Returns `200` with the saved appearance. The bearer session identifies the member whose avatar changes. Missing membership returns `404`. |

These request bodies reject unknown fields. Display names are trimmed and must
contain 1–200 characters. Guest invitation codes are trimmed and must contain
20–100 characters. Upgrade uses the registration email rules and a 12–128
character password. Guest joins and upgrades each allow 30 attempts per IP
per 15 minutes and return `429` when the limit is reached.

Guests can read `GET /auth/me`, `GET /state`, `GET /homebases`,
`GET /homebases/:homebaseId/garden`, and
`GET /activities/:activityId/milestone-notes`, which always returns `[]` for a
guest. They can save their own island avatar,
upgrade their account, and revoke the session with `POST /auth/logout`.
Other bearer-protected routes return `403`. A guest snapshot includes the
invited island, active members and their avatars, and earned rewards. Guest
state uses a single scoped PostgreSQL snapshot instead of loading the entire
command model. Expired milestones are settled by account reads or scheduled jobs.
Guest Home Base listings return `inviteCode: null`. Pass a known code as
`GET /homebases?inviteCode=…` to check whether it matches an existing membership.
To resolve a link before asking a guest to upgrade, send `{ inviteCode }`
to `POST /api/v1/homebases/invite-status` with their bearer token. It returns
`{ status: "current", homebaseId }` for an existing membership,
`{ status: "other" }` for a valid invitation to another island, or `404`
for an unknown code. Invitation checks have a separate 30-per-IP limit
per 15 minutes and return `429` when it is reached.

A guest sees the island without joining activities or receiving domain event
deliveries. Upgrading retains the same user ID, token, memberships, and avatars.
It records a milestone-zero join for each existing Home Base activity and
preserves the rosters on saved rewards. Revoked or expired guest sessions hide
the guest from the active roster. Migration 011 adds the optional appearance
on `homebase_member` and allows a null email on `app_user`.

### Shared starter oak

The signed-in Home Base offers one free oak for the whole garden. The
authenticated `GET /api/v1/homebases/:homebaseId/garden` returns
`{ oak: null }` or `{ oak: { itemId: "oak-tree", x, y } }`. To plant it,
`POST /api/v1/homebases/:homebaseId/garden/starter-oak` with world coordinates
on the 8-pixel grid, such as `{ "x": 104, "y": 104 }`. The server uses the
same terrain and clearance rules as the preview. Only members can read or
plant. Retrying the same placement returns the existing oak; planting a
second oak returns HTTP 409. Migration 005 creates the coordinate-based garden
table directly, with one oak per Home Base and grid bounds enforced in PostgreSQL.

The app renders the same fixed map position on web and mobile after reopening
or refreshing the Home Base. This does not consume milestone rewards and
does not add moving or removing decorations. Run the database migrator
before starting the updated API.

### API client example

The `@beside/api-client` package works with browser, Node, and React Native fetch:

```ts
import { BesideClient } from "@beside/api-client";

const api = new BesideClient("http://localhost:3001");
await api.register({
  name: "Alex",
  email: "alex@example.com",
  password: "a-long-unique-password",
});
const [base] = await api.homebases(); // The base initialized during signup.
const activity = await api.createActivity({
  templateId: "read-book",
  name: "Read together",
  target: 10,
  connectionId: base.id,
});
const milestone = await api.createMilestone({
  activityId: activity.entityId,
  parentId: null,
  name: "Chapter one",
  quantity: 1,
  policy: "open",
  startAt: null,
  endAt: null,
  itemId: "oak-tree",
});
await api.recordLog({
  milestoneId: milestone.entityId,
  isSuccess: true,
  title: "Finished chapter one",
  durationMinutes: 20,
  occurredAt: new Date().toISOString(),
  origin: "manual",
  externalKey: crypto.randomUUID(), // Keep this value when retrying this log.
});
```

Every home base, including the one created during signup, has an invitation code
available immediately to credentialed members from `client.homebases()`. Give a friend that code to pass as
`inviteCode` in `client.register({ name, email, password, inviteCode })`, or to join
later through `joinHomebase`. Joining initializes
participation in existing activities without changing previously saved reward
rosters. To require both people for a reward, have both join before planning it.
Invitation codes grant membership to anyone who has them. A friend can also
visit through `client.joinAsGuest({ name, inviteCode })`.

Registration/login returns a 30-day opaque bearer token. Send
`Authorization: Bearer <token>`; `logout()` revokes it. Tokens are stored hashed
in PostgreSQL and passwords use scrypt with random salts. Requests derive the
actor from the session; clients cannot submit `actorId` or `authorUserId`.
Credential endpoints have a database-backed IP rate limit. Email verification,
password recovery, invitation expiry/rotation, and account deletion remain
outside this first pass.

The client retains tokens only in memory. A mobile sign-in flow should persist
the token in secure device storage and restore it with `setToken`. The mobile
app exposes this client as `besideApi` in `app/services/api/beside.ts`, configured
by `EXPO_PUBLIC_BESIDE_API_URL`. For a physical device use the deployed API or
your computer's LAN address instead of localhost.

## Routes and shared model

All data routes are under `/api/v1` and require a bearer session. See the served
OpenAPI document for request fields, response schemas, and HTTP status codes.

- Auth: register, login, guest join, account upgrade, current user, logout.
- Home bases: list, create, join with invitation code, rename, delete, save own avatar.
- Read: state, templates, catalog, subjects, activities, milestones, logs,
  rewards, events.
- Write: create subjects/activities/milestones, link subjects, change personal
  targets, record milestone outcomes, and distribute logs to home bases.
- Manage: `PATCH` and `DELETE` on `/homebases/:homebaseId`,
  `/activities/:activityId`, and `/milestones/:milestoneId`.
- Rewards (equal-value experiment): `GET /homebases/:homebaseId/reward-agreements`,
  `PUT /rewards/:rewardId/agreement`, and `PUT /homebases/:homebaseId/garden/rewards/:rewardId`
  to place or move an earned reward. See
  [the design note](../../docs/experiments/rewards-equal-value.md). For a local demo, run
  `scripts/seed-equal-rewards-demo.ts` (it wipes the local database it is given).

Every credentialed home-base member can edit and delete its records. There are no owner/admin
roles in this first pass. The playground exposes inline Edit/Delete controls, with
a separate confirmation describing the deletion scope.

Home-base edits change the name and keep membership/invitation codes. Activity
edits change name, description, and optionally the caller's personal target;
the template and home base stay fixed. Milestone edits accept partial name,
parent, quantity, policy, schedule and reward-item fields. Parent links must stay
in the same activity without cycles. After any log exists on a milestone, only
its name can change. Changing an unlogged reward's item preserves its saved roster.
Milestone zero is managed automatically and cannot be edited/deleted separately.

Deletion is permanent and transactional. Deleting a milestone also deletes its
descendants, milestone logs, progress contributions, attached rewards (including
earned ones), and related events/deliveries. Deleting an upgrade milestone
preserves the level already earned on the target reward. Removing the original
reward also clears any surviving milestones' links to it. Activity deletion includes all its
milestones, participation and subject links. Home-base deletion includes all its
activities, memberships, invitation code and audience links. Accounts, subjects,
other bases and their activity history remain. Standalone legacy logs retain
their unrelated credit and sharing. A deletion notice references the surviving
activity, base or actor so event references remain valid. The last base can be
deleted; the account can create or join another.

`GET /state` is an audience-filtered projection rather than an import/export
format. User profiles omit email, and deliveries are limited to the recipient.
A shared log can refer to a milestone outside the viewer's visible activities.

`packages/domain` is the source of truth for types, validators, templates, and
the command engine. Its build bundles JavaScript for Node/Vercel while browser
and React Native consumers can use the TypeScript sources. The local playground re-exports these modules to preserve
its import paths and saved experiments. API request/response schemas live there
too; OpenAPI uses those validators directly so its contract stays aligned.

Activities require an explicit `connectionId` for a home base the caller belongs
to. Home bases have no personal/shared type or special owner. The v3 migration
converts existing one-person bases in place and backfills their invitation codes;
existing activity logs become visible to anyone who subsequently joins that base.

The API persists normalized relational tables with foreign keys and unique
constraints. Each write loads the model in a transaction, applies the shared
command, then saves only new or changed rows. A PostgreSQL advisory lock
serializes writes across Vercel instances. This intentionally simple approach
keeps the evolving first pass consistent; replace whole-model reads and the
global write lock with scoped queries and row locks when scale warrants it.

Milestone submission uses server time. Log retry keys are scoped to author and
origin. Logs, progress, rewards, events, and recipient deliveries commit together.
Database records are the event trail; push/email delivery workers are not
implemented yet. Non-log creation requests are not idempotent.

### Milestone linked notes

A participant who reaches an achievement milestone can leave a short note on it.

| Request | Input and result |
| --- | --- |
| `GET /api/v1/activities/:activityId/milestone-notes` | Returns `MilestoneNotes[]`: one summary per achievement milestone in the activity that has notes or that the caller has reached. Returns `404` if the activity isn't in one of the caller's Home Bases, and `[]` for guests. |
| `PUT /api/v1/milestones/:milestoneId/notes/me` | Send `{ body }` to create or replace the caller's own note. Returns that milestone's updated `MilestoneNotes`. |
| `DELETE /api/v1/milestones/:milestoneId/notes/me` | Deletes the caller's own note and returns the milestone's `MilestoneNotes`. Deleting a note that doesn't exist also succeeds. |

A user has reached a milestone once they have a successful log on it, are a
member of its Home Base, and aren't a guest. Only users who have reached a
milestone can read or write its notes. This still applies after the
milestone's window closes, so notes stay readable as a keepsake. Every other
member gets only a `noteCount`, with `unlocked: false` and an empty `notes`
array, so a locked summary never includes note text or authors.

Each user can have one note per milestone. Saving again replaces the body and
updates `updatedAt`. Bodies are trimmed and must contain 1–1000 characters.
Unknown fields return `400`. Milestone zero can't have notes (`400`). Writing
before reaching the milestone returns `403`, and a milestone outside the
caller's Home Bases returns `404`. Guests get `403` on both write routes.

Notes live in the `milestone_note` table (migration 013), outside the domain
snapshot, like reward agreements. They are not part of `/state`, and they emit
no events or deliveries. Deleting a milestone deletes its notes.

## Island rewards and upgrades

A milestone can earn one catalog item after everyone on its saved
`requiredUserIds` roster successfully checks in. Members can place the earned
item using `PUT /api/v1/homebases/:homebaseId/garden/rewards/:rewardId`. The
optional `onlyIfUnplaced: true` in the placement body distinguishes an initial
build from a move. Concurrent builds return the first committed placement to
both players; retries (even after a move) do not change its position, builder,
or construction deadline. A normal placement without the flag still allows an
intentional move. The catalog's Buildings are five cottage styles: Cozy cottage
(drawn as Terracotta),
Woodland cottage, Plum cottage, Moss cottage and Clubhouse. Activities
themselves add no island objects.

To plan an upgrade through `POST /api/v1/milestones` or
`PATCH /api/v1/milestones/:milestoneId`, send `itemId: null` and set
`upgradeRewardId` to an earned reward in the same home base. The upgrade
snapshots the milestone activity's active participants into
`upgradeRequiredUserIds`. For a jointly earned reward, this roster must include
at least two active participants and every co-earner who still belongs to the
home base. This requirement applies when changing the milestone rules and when
crediting the upgrade. A co-earner who checks in and then leaves before credit
prevents the upgrade. The choice locks at the first log. The final required
success sets `upgradeCreditedAt`, increments the reward's `upgradeCount`, and emits
one `reward.upgraded` event in the same transaction. Level starts at one and
equals one plus the upgrade count. Any earned item can be upgraded, even before
it is placed.

In mobile, **Plan milestone** on Activity Detail creates a milestone that members
can check in to any time. Members can choose a new reward, upgrade an earned
reward, or leave the milestone without a reward.

Migration 009 adds these fields and the cottage catalog item. It also adds
`buildReadyAt` to rewards. First placement and each earned upgrade set this
timestamp from server time. The garden endpoint returns it with `upgradeCount`
and a `serverTime` for the client clock. Moving or retrying placement preserves
the deadline. Existing placements have a null deadline and render fully built.
Set `REWARD_BUILD_SECONDS` to a whole number from 0 to 86400. It defaults to 10
seconds, and 0 disables the effect. When the deadline passes, the client
displays the finished object without another server write.

Migration 010 seeds the four newer cottage styles into existing databases. On
the island, levels are visual only: a cottage shows its starter frame at level
1, adds a wing at level 2 and a loft from level 3 on, while the level itself
keeps counting. A tree or flower's first placement grows from a sprout to young
(a bud for flowers) halfway through its `buildReadyAt` window and is mature once
it passes; upgrades never shrink a grown plant.

Sprouting shares `buildReadyAt`; there is no separate growth column. The client
places the sprout-to-young midpoint halfway between `placedAt` and
`buildReadyAt`. Moving a plant mid-countdown keeps its deadline, and the app
keeps the stage it already showed for the rest of the session. Because a move
updates `placedAt`, another device or a cold restart recomputes the midpoint
from the new `placedAt`, so that plant may stay a sprout a little longer there.

## Recurring milestones and missed deadlines

Create, list, and stop recurring schedules through:

- `POST /api/v1/activities/:activityId/schedules`
- `GET /api/v1/activities/:activityId/schedules`
- `DELETE /api/v1/schedules/:scheduleId`

The shared client exposes `createSchedule`, `schedules`, and `deleteSchedule`.
After all four people join the home base and the activity is created:

```ts
await api.createSchedule(activity.entityId, {
  name: "Wednesday workout",
  quantity: 1,
  timeZone: "America/Toronto",
  startDate: "2026-11-11",
  startTime: "09:00",
  endTime: "10:00",
  recurrence: { frequency: "weekly", interval: 1, weekdays: [3] },
  count: 12,
});
```

Weekdays use Sunday = 0 through Saturday = 6. Other recurrence shapes are
`{ frequency: "daily", interval: 1 }`,
`{ frequency: "monthly", interval: 1, dayOfMonth: 4 }`, and
`{ frequency: "monthly-weekday", interval: 1, weekday: 3, ordinal: 1 }`
(first Wednesday; `ordinal: -1` means last). Weekly intervals use Monday-starting
calendar weeks. `until` is an inclusive local start-date cutoff; use either
`until` or `count`, or omit both for no end. `endDayOffset` permits overnight
windows, up to seven days. `itemId` optionally adds a separate shared reward to
each occurrence, with the active roster saved when that occurrence is generated.

Schedule creation requires active participation and a start date today or later
in the chosen timezone. Each occurrence becomes an ordinary `paced` milestone
with independent UTC timestamps, logs, progress, and reward. Creation generates
through 35 days ahead. A generated occurrence can be switched to an upgrade
through its milestone before the first check-in. The recurring schedule still
plans its regular item for later occurrences.
Cron extends the horizon. A future schedule starts
generating when it enters that horizon. Timezone conversion keeps wall times
stable across DST. Months missing the requested day and nonexistent spring DST
times are skipped; autumn overlaps use the earlier instant. Count limits actual
generated occurrences, excluding skips. Stopping a schedule cancels future
unlogged occurrences and their rewards, preserving current/past milestones and
outcomes. To change recurrence, stop the schedule and create a replacement.
Schedules are server-managed records exposed by their own routes; `/state`
contains the generated milestones, not the recurrence configuration.

Success is accepted only within the inclusive logging window, based on server
submission time. Failure can be submitted after closing, but not before opening.
An outcome after a successful completion is still rejected. After an achievement
window closes, missing outcomes for active participants are recorded as failures
with origin `automation`, zero progress, and the deadline as `occurredAt`.
Existing successes and manual failures are preserved. People who joined after
the deadline and people who have left are excluded. Open milestones and
milestone zero never expire.

`GET /api/cron/milestones` extends schedules and settles expired milestones in
one database transaction under the same write lock as user submissions.
Concurrent invocations and retries cannot duplicate occurrences or automatic
failures. A persisted date cursor catches up after outages (at most 366 scanned
days per schedule per invocation); any remaining backlog resumes on the next run.
State-backed reads also settle expired milestones, so a refreshed workspace
reflects missed outcomes between scheduled runs. These reads now take the shared
write lock. As with existing commands, whole-model processing is intended for
the current small deployment, not unbounded production scale.

### Vercel activation

The current `mosaab-emams-projects` team is on **Hobby**. Its native cron schedule
is restricted to once a day; `vercel.json` schedules the sweep at `0 5 * * *`
(05:00 UTC, potentially anywhere within that hour). Unattended failure records
therefore appear on the next daily sweep. Reading the workspace settles them
immediately; success eligibility always closes at the exact deadline. For
unattended minute-level processing, upgrade the hosting plan or use an external
scheduler calling the same protected endpoint. See [Vercel's cron limits and
authentication](https://vercel.com/docs/cron-jobs/manage-cron-jobs).

Before production deployment, set a random, server-only `CRON_SECRET` in the
API project's **Production** environment. Vercel supplies
`Authorization: Bearer <CRON_SECRET>` automatically. Missing or incorrect secrets
return 401 before database access; user sessions cannot run the cron. Keep this
variable out of frontend projects and client bundles. Apply migration
`004_milestone_schedules.sql`, then deploy through the existing CI/CLI flow.
Cron configuration takes effect on production deployments.

For a local test, set `CRON_SECRET` in `apps/api/.env` and invoke the endpoint
with the matching bearer token after closing a short milestone window. The API
responds with `processedAt`, `milestonesCreated`, and `failuresRecorded`.
The PostgreSQL test suite covers the complete four-person scenario with a
controlled clock, concurrency, late membership, retries, recurring catch-up,
and cancellation without waiting for real Wednesdays.

## Vercel and Neon

Current production projects:

- API and explorer: https://beside-api.vercel.app/docs
- OpenAPI JSON: https://beside-api.vercel.app/openapi.json
- Playground: https://beside-playground.vercel.app/#api
- Neon resource: `beside-api-db` (free plan), connected to `beside-api`.

The first deployment was made through the authenticated Vercel CLI. The Vercel
account could not connect `nathanaelambert/beside` through its GitHub integration.
A collaborator cannot connect another user’s personal GitHub repository through
Vercel’s native integration. [GitHub Actions](../../.github/README.md) now handles
checks and production deployments with the Vercel CLI, using a repository
`VERCEL_TOKEN` secret.

Create a separate Vercel project with root directory `apps/api`, the NestJS
framework preset, Node 24, and Fluid compute. Deploy the repository root so
workspace dependencies are available. `vercel.json` pins the API to `iad1`;
provision Neon in the corresponding region.

Connect Neon through Vercel Marketplace. Set:

- `DATABASE_URL`: pooled Neon connection for API requests.
- `DATABASE_URL_UNPOOLED`: direct Neon connection for migrations, if provided.
- `CORS_ORIGINS`: comma-separated exact browser origins permitted to call the
  API, including the deployed playground.
- `API_PUBLIC_URL`: canonical HTTPS API origin for OpenAPI's server URL.
- `REWARD_BUILD_SECONDS`: optional visual build duration for island rewards.
- `DATABASE_POOL_TIMEOUT_MS`: optional deadline for acquiring a pooled connection
  (including opening a new one). Accepts integer milliseconds from 1 to 15000.
  Unset or invalid values use the existing 15-second SQL statement timeout as
  the acquisition budget. The two deadlines apply separately, not per request.

The database pool is reused per warm instance, capped at five connections, and
attached to Vercel's lifecycle with `attachDatabasePool`. No durable state lives
in function memory. TLS is verified for Neon connections.

Run migrations against the new database before deploying. Builds do not connect
to the database or run migrations. For an existing Vercel project:

```sh
pnpm dlx vercel link --cwd apps/api --project beside-api --scope YOUR_TEAM
pnpm dlx vercel env pull .env --cwd apps/api --environment production --scope YOUR_TEAM
pnpm --filter @beside/api db:migrate
```

Set `NEXT_PUBLIC_BESIDE_API_URL` on the playground project and redeploy it. Its
Backend API destination includes the explorer/spec links and a live workspace;
the remaining playground sections keep their independent local experiments.

Connect the Vercel project to GitHub for subsequent `main` deployments. Preview
deployments should use a separate Neon branch/database, not production data.

## Checks

```sh
pnpm --filter @beside/api check-types
pnpm --filter @beside/api build
pnpm --filter @beside/api test
pnpm --filter @beside/api-client test
pnpm --filter playground test
```

The API test command always checks the public OpenAPI endpoints and authentication
boundary. Database integration tests run when `TEST_DATABASE_URL` is set. Migrate
a disposable database first, then run:

```sh
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/beside_api_test \
  pnpm --filter @beside/api db:migrate
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/beside_api_test \
  pnpm --filter @beside/api test
```

These tests exercise real PostgreSQL transactions, authorization, persistence,
server-time schedules, late membership, session revocation, and concurrent
cooperative completions and retries. They create test accounts; never point
`TEST_DATABASE_URL` at production.

### First-island tour

Apply migrations `016_first_island_tour.sql`, `017_personal_intro.sql`, and
`018_intro_board_milestone.sql` before deploying the updated API.

- `PUT /api/v1/homebases/:id/garden/first-tour` starts the island's one-time
  welcome oak milestone (`"Meet at the oak"`, linked to `cozy-cottage`) once an
  oak is planted and at least two registered members belong to the island.
  Check-ins use the existing reward agreement and log endpoints; completing it
  awards the Cozy cottage keepsake (no points or currency).
- `PUT /api/v1/homebases/:id/garden/intro-walk` records completion of the
  optional walk lesson once per player across islands (`introWalkCompleted`).
- `PUT /api/v1/homebases/:id/garden/intro-milestone` creates a solo member's
  first board milestone idempotently (`introMilestone`, 1–80 trimmed characters)
  after planting the oak. Deleting the milestone removes its board link.
