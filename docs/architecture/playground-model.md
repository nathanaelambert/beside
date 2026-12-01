# Milestones, logs, and shared rewards

Implemented in the playground from Nathaniel and Mosaab's entity discussion on 2026-10-20. Source: [`docs/entities.md` on `docs/entities`, commit `51fe15b`](https://github.com/nathanaelambert/beside/blob/51fe15b/docs/entities.md). The original draft also discusses reward-type logging policies and leaves strict-policy failure behavior unresolved.

A milestone is the smallest loggable achievement in an activity: one chapter, one episode, one workout day. Every **new** log references exactly one milestone and records success or failure. A successful `(milestone, user)` pair is unique. Recording Chapter 5 never silently completes Chapters 1–4. Progress credit belongs only to the milestone's own activity.

## Home bases and items

The existing playground `connections` rows serve as home bases, with `memberships` as the user/home-base map. This keeps existing experiment references stable. Every activity uses its home base’s `connectionId`. Credentialed members have equal activity access regardless of how many people belong. Signup with an invitation code joins that base. Signup without a code initializes an ordinary inviteable base. Invalid codes leave no account behind. The ERDs and SQL call these models `homebase` and `homebase_member`.

`Membership.avatarAppearance` optionally stores a version 1 appearance for one user on one island. A missing appearance keeps the legacy avatar. Invitation joins start from a neutral set of hairstyles and outfits, and members can edit their own appearance in each Home Base.

A guest has a regular `User` row with `email: null` and a membership tied to the invited island. V3 snapshots still accept legacy users and memberships, allow multiple null emails, and require unique non-null emails. A guest can view the island, active members, and earned rewards, and edit their own avatar. Guests do not enter activity or reward rosters and do not receive event deliveries. The API filters expired and revoked guest sessions out of the active roster while storing the memberships and artwork.

Saving a guest account adds credentials to the same user and joins their existing Home Base activities through milestone zero. The upgrade preserves the session, memberships, appearances, and previously saved reward rosters. Migration 011 applies these fields to the existing PostgreSQL tables.

Milestone linked notes are API-only. They are stored in their own `milestone_note` table, served by dedicated routes and not modelled in the playground `Database` (see [the API notes contract](../../apps/api/README.md#milestone-linked-notes)).

An item is the reusable `@beside/rewards` catalog definition, including its pixel-art artifact. A reward is a separate record referencing `itemId` and `homebaseId`, plus `obtainedAt` and a saved `requiredUserIds` roster. A milestone optionally references that reward. Its ownership belongs to the whole home base, with no per-user duplicate items or generic currency. Temporary catalog placement remains a preview, independent of earned rewards.

## Milestone zero

Creating an activity first creates exactly one root milestone, whose `parentId` is its own ID and whose `kind` is `join`. A successful milestone-zero log is then recorded automatically for every participant in the same transaction, with origin `automation`. All activity participants start active without manually logging or accepting an invitation. Every activity initializes all of its home-base members. Joining a base later initializes participation in its existing activities in the same transaction.

Milestone zero is the first milestone and initial log for every participant. Its automatic success initializes participation; logging a later failure leaves the activity. Milestone zero has no schedule or reward and never grants achievement progress. Participation rows retain personal targets and project the latest root decision. A user may successfully join once; after leaving a joined activity they cannot successfully join it again. Historical invited/declined states remain readable for compatibility with older experiments.

Other milestones have a parent in the same activity. The hierarchy must be acyclic and reach milestone zero. Parents organize achievements; logging a child does not complete its parent or siblings. Milestone names are editable. Parent, quantity, schedule and reward choice can change until the milestone has its first log. Existing reward rosters stay fixed. Milestone zero cannot be edited or deleted separately.

## Implemented schedule policies

- **Open:** no time restrictions or scheduled dates.
- **Paced:** requires a start and end. Accept submissions within that window, including the exact boundaries.
- **Deadline:** requires an end, with no start restriction. Several milestones can be logged in the same session before that deadline.

All entry points (manual, simulated voice, MCP, automation) use the same command validation. The actual submission time decides success eligibility. A reported historical occurrence cannot bypass a closed window, and occurrence times cannot be in the future. Failure can be recorded after closing but not before opening. Browser clocks are the sandbox clock; the API supplies authoritative server time.

An unsuccessful attempt grants no progress or reward. It may be followed by a successful attempt while the schedule remains open. Once successful, that user cannot add further outcomes to that ordinary milestone. A missed or failed milestone does not automatically block later milestones.

The policy is explicit on the milestone rather than inferred from an artwork category: a tree's image alone must not decide whether a log is accepted. The draft's Plant/Decoration/Building combinations, reward sacrifice, policy cascades, and saved placements are not modeled as hidden behavior.

The API now supports explicit recurring schedules (daily, weekly, monthly by date or weekday), producing independent paced milestones. A protected Vercel cron generates upcoming occurrences and records missing outcomes as automatic failures after closing; API reads also settle expired milestones. The local sandbox does not run a background scheduler. See [the API scheduling contract and hosting limits](../../apps/api/README.md#recurring-milestones-and-missed-deadlines).

## Shared reward requirement

Confirmed rule: when a milestone reward is planned, snapshot all currently joined participants. That saved roster must all successfully complete the milestone to obtain one item for the home base. Joining later does not expand the roster; leaving does not reduce it. The form previews the exact people required before creation, and the milestone and rewards screens show completion counts. An activity in a one-member base requires its sole participant. Automatically initialized activity participants are included when a cooperative reward is planned.

Obtaining a reward and recording the final successful log are one transaction with one `reward.obtained` event, delivered to home-base members. Replaying a request returns the original log before checking schedule expiry or repeat completion and emits no extra credit, reward, or delivery.

A milestone can instead target an earned reward in the same home base through `upgradeRewardId`. It snapshots the current activity's active participants in `upgradeRequiredUserIds`. When the entire roster has successfully checked in, the final log sets `upgradeCreditedAt` and increments the reward's persisted `upgradeCount` once. Level is one plus this count, and deleting an upgrade milestone preserves the level. Any catalog item can be the target.

Upgrading a jointly earned reward requires at least two active participants from the upgrade roster, including all co-earners who still belong to the home base. This applies when planning, editing milestone rules, and crediting the upgrade. Leaving before credit can block an upgrade even after a check-in. Leaving after credit preserves the level.

Activities are accessible from the island's Activities list. The island displays earned items after members place them, alongside the starter oak and wild trees. A cottage is a catalog choice, in one of five Buildings styles. The API stamps `buildReadyAt` on first placement and after an earned upgrade for a short visual countdown. Older placements with a null timestamp display as finished. The countdown requires no settlement. Island art reads the same fields: a cottage's level selects its starter, wing or loft frame (the loft from level 3 on), and a first-placed tree or flower grows from sprout to mature across its countdown.

The reward requirement, submission-time schedules, and failed-attempt behavior were confirmed by Mosaab. Milestone zero was clarified to be automatically logged for every participant.

## Existing experiments

Database payloads now use version 3. Storage remains under `beside.playground.v1` so current experiments are found and upgraded. Migration preserves original v1 log IDs, contributions, events, ownership, and timestamps; those historical logs have `milestoneId: null`. It adds home bases and root decision logs for existing participation, without guessing achievements or retroactively granting items. The v2 → v3 migration removes personal-owner fields, points former personal activities at their existing base, and backfills their log audiences. IDs, memberships, progress and rewards remain intact. The API SQL migration also backfills invitation codes, preserving existing codes. New members can see that base’s earlier activity history. Old activity targets and progress remain intact. Add explicit milestones to continue logging in a migrated experiment, or reset the seed for chapter, episode, and workout examples.

Import validation checks foreign keys, home-base membership, same-activity ancestry and cycles, one root per activity, unique successful user/milestone pairs, reward scope and completion, contribution attribution, schedule windows, and root/participation consistency. The browser remains a local sandbox with simulated identities and last-writer-wins storage; the SQL is a reference shape, not a deployed migration.

Earlier version 3 snapshots default to level one for earned rewards, with no upgrade plan or construction deadline.

## Editing and deletion

All home-base members can manage its records. Home bases can be renamed; activities can change name and description, with personal targets applying only to the editor. Both the API workspace and the local experiment expose edit/delete controls.

Deletion permanently removes dependent records. Milestone deletion includes descendants, their milestone logs, contributions and the rewards they originally earned. Upgrades credited to surviving rewards stay earned. Activity deletion includes all its milestones, participation and subject links. Home-base deletion includes its activities, members, audiences and invitation code. Accounts, subjects and unrelated activities remain. Related events and deliveries are removed with their records. A deletion notice points at a surviving activity, home base or actor. All SQL changes commit together under the shared write lock.
