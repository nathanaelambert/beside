# Milestone linked notes: implementation plan

Status: implemented. Branch: `feat/milestone-linked-notes`. Written 2026-11-29,
revised 2026-11-30 after merging `main` up to PR #42 (guests, avatars, island art),
and implemented 2026-12-01. See [Deviations from the plan](#6-deviations-from-the-plan).

This plan is for agents implementing the feature. Do the steps in order. Each
step names the files to touch, what to build, and how to check it. Where a step
says to follow an existing pattern, read that code before you write anything.

## 1. What we are building

When a participant reaches an achievement milestone (that is, records a
successful log, which in the mobile app is the **"I was there"** check-in), they
can attach a short text note to that milestone. Other participants who have also
reached the milestone can read it and add notes of their own. No one can read a
milestone's notes until they have reached it themselves.

### Confirmed product decisions

| Topic | Decision |
| --- | --- |
| Notes per person | **One note per user per milestone.** The author can edit or delete it. |
| Read access | Only users who have reached the milestone. |
| Write access | Same rule. You must reach the milestone before you can write a note. |
| After the window closes | Users who reached the milestone can **still add, edit, read and delete** notes at any time. Notes act as a keepsake. |
| Before reaching | The viewer sees **only a count** of notes (for example "2 linked notes waiting"). Authors and text stay hidden. |
| Notifications | **None in v1.** Do not emit events or deliveries for notes. |
| Milestone zero | Notes are not allowed. `kind = 'join'` milestones are excluded everywhere. |
| Guests | Guests can never reach a milestone (see below). The notes list returns `[]` for them, and writes return `403`. |

### Definition of "reached"

A user `U` has reached milestone `M` when all of the following hold:

1. `M.kind = 'achievement'`.
2. A row exists in `activity_log` with `milestone_id = M.id`, `author_user_id = U`
   and `is_success = true`.
3. `U` is a member of the home base that owns `M`'s activity:
   `homebase_member.connection_id = activity.connection_id`.
4. `U` is not a guest (`app_user.email IS NOT NULL`).

A user who reached a milestone and then left the activity keeps access while
they remain a home-base member. Success logs are permanent (the domain forbids
further outcomes once one succeeds), so access never needs to be revoked.

### Guests

PR #41 added guest users: invited visitors with `email: null` and
`isGuest: true`. Guests **cannot see milestones at all**:

- `stateForUser` (`packages/domain/src/view.ts`) returns no `activities`,
  `milestones` or `logs` to a guest, so the activity screen has nothing to show
  them. `guest.test.ts` asserts that these collections are empty.
- `AuthGuard` (`apps/api/src/auth.ts`) rejects a guest with **403** "Save your
  account to use this feature." on every route that isn't marked
  `@GuestAccess()`. That includes `POST /logs`, so a guest can't check in.
- Guests aren't added to activity rosters. Upgrading (`POST /auth/upgrade`)
  records a milestone-zero join for each activity in the home base, so the user
  then becomes an ordinary participant and this feature works for them like
  anyone else.

So the notes UI needs no guest-specific work: guests never see a milestone
card. On the API, mark the read route `@GuestAccess()` and return `[]` for
guests, so a guest client that calls it gets an empty list rather than an
error. Leave the write routes unmarked so the guard returns 403.

### UI behavior

"Modal" here means a dialog layered over the current screen: it dims the
screen behind it and takes focus until it is closed. It is not a new screen or
a full-page sheet.

- When the current user's check-in succeeds, the milestone card shows
  "✓ Attendance recorded" as it does today. Below it, two buttons appear:
  - **Add linked note.** If the user already has a note, this button reads
    **Edit my note**. It opens the **note editor** modal: a multiline text
    field, then **Cancel** and **Save** buttons. When the user is editing an
    existing note, the modal also shows a secondary **Delete note** action.
  - **View linked notes (N)**, where N counts notes by *other* users. It opens
    the **notes list** modal: one row per other user, showing their avatar,
    their name and their note, with a **Close** button at the bottom. If no
    one else has written a note, show "No one else has left a note yet."
- Milestones the user has not reached that already have notes show a muted
  teaser line, for example "2 linked notes waiting. Check in to read them." Show
  it only on milestones the user can still reach (open ones). Closed milestones
  that the user missed show nothing.
- A new **REACHED MILESTONES** section, placed near **PAST REWARDS**, lists
  closed milestones the user reached, newest first. Each one has the same two
  buttons, so notes stay reachable after the window closes.

## 2. Architecture decision: an API-only table

Store notes in a new SQL table, **outside the domain `Database` snapshot**,
following the precedent of `reward_agreement` and `reward_placement` (migration
`008`). Do not add notes to `packages/domain/src/types.ts` `Database`,
`/state`, the playground model, or `apps/api/src/db/tables.ts`.

Reasons:

- **Server-side gating.** `/state` sends large parts of the model to every home-base
  member. If notes were part of the snapshot, hiding them would depend on
  `stateForUser` filtering correctly. A dedicated endpoint makes the visibility
  rule a single SQL query that is easy to test.
- **No version bump.** The playground's `Database` version 3, its migrations, and
  its import validation stay unchanged.
- **Proven pattern.** `RewardsService` in `apps/api/src/rewards.service.ts`
  already does this: membership check, raw SQL, its own controller routes, and
  zod schemas in `packages/domain/src/api.ts`.

Cascades handle cleanup. Milestone deletion runs
`DELETE FROM milestone WHERE id = ANY(...)` in `apps/api/src/db/storage.ts`, so
an `ON DELETE CASCADE` foreign key removes that milestone's notes with it.

## 3. Step-by-step

### Step 0: Start from current `main`

The branch already includes `main` up to PR #42. Before you start, merge
`origin/main` again if it has moved on, and check that the latest file in
`apps/api/src/db/migrations/` is still `011_homebase_avatars_and_guests.sql`.
If a newer migration has landed, renumber step 1 to follow it.

### Step 1: Database migration

Create `apps/api/src/db/migrations/013_milestone_notes.sql` (following
`012_island_expansions.sql` on `main`):

```sql
-- One note per person per achievement milestone. Lives outside the domain
-- snapshot (like reward_agreement) so the playground model stays unchanged and
-- visibility is enforced by the API, not by /state filtering.
CREATE TABLE milestone_note (
  milestone_id text NOT NULL REFERENCES milestone(id) ON DELETE CASCADE,
  author_user_id text NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (milestone_id, author_user_id)
);
```

Update `latestMigration` in `apps/api/src/db/migrations.ts` to
`"013_milestone_notes.sql"` so `/health/ready` (`DatabaseService.ready` in
`apps/api/src/db/database.service.ts`) waits for migration `013`. Read
`apps/api/scripts/migrate.ts` to confirm how the migrator finds files. The
numbers 006 and 007 are unused; do not fill them.

Check: `pnpm --filter @beside/api db:migrate` runs cleanly against a local
database, and a second run does nothing.

### Step 2: Shared schemas and types

In `packages/domain/src/api.ts` there are two schemas, one for the request and
one for the response. Each follows an existing pattern:

- **Request:** follow `participationSchema`, which validates the caller's own row
  under a parent (`PATCH activities/:activityId/participation`). Name the schema
  after the resource, not an action, and write the field inline as
  `updateActivitySchema` does for `description`. Don't export a separate
  constant just for the body.
- **Response:** follow `agreeToReward`, where a write to the caller's own row
  returns the parent's current set (`RewardAgreement[]`) instead of only the
  written row. Here, a write returns the milestone's summary. The response doesn't
  need a separate schema for a single note.

```ts
export const milestoneNoteSchema = z.strictObject({
  body: z.string().trim().min(1).max(1000),
});
export const milestoneNotesSchema = z.object({
  milestoneId: id,
  noteCount: z.number().int().nonnegative()
    .describe("All notes on the milestone, including the viewer's own. Visible to every home-base member."),
  unlocked: z.boolean().describe("Whether the viewer has reached this milestone."),
  notes: z
    .array(z.object({
      authorUserId: id,
      body: z.string(),
      createdAt: z.iso.datetime(),
      updatedAt: z.iso.datetime(),
    }))
    .describe("Empty unless unlocked. Includes the viewer's own note."),
});
```

Export `MilestoneNoteInput` (`z.input<typeof milestoneNoteSchema>`) and
`MilestoneNotes` (`z.infer<typeof milestoneNotesSchema>`) with the other types.
Register both schemas in `schemas` in `apps/api/src/openapi.ts`, as
`MilestoneNote` and `MilestoneNotes`.

Build `@beside/domain` (`pnpm --filter @beside/domain build`); the API tests depend on it.

### Step 3: API service

Create `apps/api/src/milestone-notes.service.ts`, modelled on `RewardsService`.
Use `this.database.transaction(false, …)` for reads and `transaction(true, …)`
for writes, so writes take the shared advisory lock.

Write one helper query that resolves milestone `M` for viewer `U` and returns:
whether `M` exists *and* `U` belongs to its home base (otherwise **404**,
"Milestone not found."); `M.kind`; and whether `U` has reached `M`, using the
definition in section 1.

Methods:

- `summaries(userId, activityId, isGuest)`: if `isGuest`, return `[]`
  straight away, without querying. Otherwise return 404 if the activity is not
  in one of the user's home bases. Return one `MilestoneNotes` for every
  achievement milestone in the activity that has at least one note **or** has
  been reached by the viewer. Fetch all notes in one query, then build counts
  for every milestone and the `notes` array only for unlocked ones. **Never put
  note text or author IDs in a locked summary.** Order notes by `created_at`,
  then `author_user_id`.
- `saveMine(userId, milestoneId, body)`: 404 as above. **400** if the
  milestone is milestone zero. **403** "Reach this milestone before writing a
  note." if not reached. Otherwise run
  `INSERT … ON CONFLICT (milestone_id, author_user_id) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`
  and return the milestone's `MilestoneNotes`, the same way `agree` returns
  `forReward(...)`. Share a private `forMilestone(client, userId, milestoneId)`
  helper between this method and `summaries`.
- `deleteMine(userId, milestoneId)`: 404 as above. Delete the user's own row.
  This is idempotent and also returns the milestone's `MilestoneNotes`.

Serialize `timestamptz` columns with `.toISOString()`, as `serialize` does in
`rewards.service.ts`.

### Step 4: API routes

Add the routes to `DomainController` in `apps/api/src/controllers.ts`, next to
the reward-agreement routes, or put them in a new controller. If you create a
new controller, register it and the service in `apps/api/src/application.ts`,
as `SchedulingController`/`SchedulingService` are. All routes use `AuthGuard`
and take the actor from `request.actor`.

| Method and path | Guests | Body | Response |
| --- | --- | --- | --- |
| `GET /api/v1/activities/:activityId/milestone-notes` | `@GuestAccess()`; returns `[]` | none | `MilestoneNotes[]` |
| `PUT /api/v1/milestones/:milestoneId/notes/me` | not marked, so `403` | `MilestoneNote` (`{ body }`) | `MilestoneNotes` |
| `DELETE /api/v1/milestones/:milestoneId/notes/me` | not marked, so `403` | none | `MilestoneNotes` |

On the GET route, pass `request.actor.isGuest` to `summaries`, the same way
`state()` passes it to `DomainService.state`. Validate the PUT body with
`input.milestoneNoteSchema.parse(body)` and declare it with
`@ApiBody({ schema: ref("MilestoneNote") })`, as `updateTarget` does for
participation. Add `@ApiOperation` descriptions that state the visibility rule.

### Step 5: API tests

Recent PRs that changed the API also changed its tests (#33, #38, #39, #41).
This feature needs cases in three files.

**`apps/api/test/api.test.ts`.** Add a `describe("milestone linked notes")`
block, using the existing two-user home-base setup helpers. Cover:

1. A user who has not checked in gets **403** on PUT. The GET summary shows the
   milestone with `unlocked: false`, the correct `noteCount`, and `notes: []`.
2. After a successful check-in, PUT saves the note. A second PUT updates the
   same row: `noteCount` stays 1 and `updatedAt` changes.
3. A second user sees the count only while locked. After their own check-in,
   they see both notes with author IDs.
4. A **failed** log (`isSuccess: false`) does not unlock the milestone.
5. Milestone zero is rejected. Bodies that are empty, whitespace-only, or over
   1000 characters return 400. A body with an unknown extra field returns 400.
6. A non-member gets 404 on all three routes.
7. DELETE removes only the caller's own note and is idempotent.
8. Deleting the milestone through `DELETE /milestones/:id` removes its notes.
9. After the milestone's window closes, a user who reached it can still PUT and
   GET.

**`apps/api/test/guest.test.ts`.** Extend the existing "denies guest writes and
private reads by default" case, or add a case beside it, using the `join(...)`
helper. Set it up so a member has already written a note on a milestone in the
guest's home base, then check that:

1. A guest's `GET /activities/:activityId/milestone-notes` returns `200` with
   `[]`. It must not show the member's note or the note count.
2. The guest's PUT and DELETE both return `403`.
3. After `POST /auth/upgrade`, the same user sees the locked count and can write
   once they have checked in.

**`apps/api/test/migrations.test.ts`.** Every PR that added a migration (#38,
#39, #41) also extended this file. Follow the existing cases: apply the
migrations in a temporary schema, then check that `012` creates
`milestone_note`. Also check that the primary key rejects a second note from
the same author, that the `CHECK` rejects a whitespace-only body, and that
deleting the milestone cascades to its notes. These tests are skipped unless
`TEST_DATABASE_URL` is set; CI sets it.

Run `pnpm --filter @beside/api test` with `TEST_DATABASE_URL` pointing at a
local PostgreSQL database.

### Step 6: API client

In `packages/api-client/src/index.ts`, next to `rewardAgreements` and
`agreeToReward`:

```ts
milestoneNotes(activityId: string) {
  return this.request<MilestoneNotes[]>(`/activities/${encodeURIComponent(activityId)}/milestone-notes`);
}
saveMilestoneNote(milestoneId: string, note: MilestoneNoteInput) {
  return this.request<MilestoneNotes>(`/milestones/${encodeURIComponent(milestoneId)}/notes/me`, "PUT", note);
}
deleteMilestoneNote(milestoneId: string) {
  return this.request<MilestoneNotes>(`/milestones/${encodeURIComponent(milestoneId)}/notes/me`, "DELETE");
}
```

Since PR #41, `request` accepts an optional token as its fourth argument. These
methods don't need it. Add cases to `packages/api-client/src/index.test.ts` for
the method, the URL encoding and the body. Run
`pnpm --filter @beside/api-client test`.

### Step 7: Mobile modals

The codebase has no centred modal with a dimmed backdrop yet:
`RewardChangeSheet`, `AccountUpgradeSheet` and `InviteQrSheet` all use
`presentationStyle="pageSheet"`, and `AvatarEditPopup` is an anchored bubble.
Build one shared modal shell, then build both modals on top of it.

1. **Shared shell: `apps/mobile/app/components/WorldModal.tsx`.**
   - Use React Native `Modal` with `transparent`, `animationType="fade"`,
     `visible` and `onRequestClose`. The Android back button and the Escape key
     on web both call `onRequestClose`.
   - Fill the screen with a dimmed backdrop. Add a `scrim` token to `world` in
     `apps/mobile/app/theme/world.ts`, based on `world.ink`, for example
     `"rgba(52, 75, 61, 0.55)"`. Don't hard-code the colour in the component.
   - Centre a card on the backdrop using `world.paper`, `worldShape.radius`,
     `worldShape.border` and `world.line`. Limit its width (about 420) and
     height (about 80% of the window) so it works on both phone and desktop web.
     Give it `accessibilityViewIsModal` and a title using `worldEyebrow` or the
     `activityWorldStyles` heading.
   - Props: `visible`, `title`, `onRequestClose`,
     `dismissOnBackdropPress?: boolean`, `children` and `footer`. The footer is
     pinned below the scrollable content, for the action buttons.
   - Avoid the keyboard so the editor's Save button stays visible while the user
     types. `AccountUpgradeSheet` shows how this codebase handles the keyboard.
2. **`apps/mobile/app/components/LinkedNoteEditorModal.tsx`**, built on
   `WorldModal`.
   - Props: `visible`, `milestoneName`, `initialBody?: string`, `busy`, `error?`,
     `onSave(body)`, `onDelete?()`, `onCancel()`.
   - Layout: the title "Linked note · {milestoneName}", a multiline
     `WorldTextField` (from `ActivityWorld.tsx`) with a counter ("123 / 1000"),
     and a footer with **Cancel** and **Save** (`WorldButton`). Show
     **Delete note** only when `initialBody` is set, and ask for confirmation
     before deleting.
   - Set `dismissOnBackdropPress={false}`, so a stray tap can't throw away a draft.
     Escape or Back acts like Cancel.
   - Disable Save while `busy`, while the trimmed text is empty, or while the text
     is unchanged. Keep the draft text when a save fails.
   - Add test IDs: `linked-note-input`, `linked-note-save`, `linked-note-cancel`,
     `linked-note-delete`.
3. **`apps/mobile/app/components/LinkedNotesModal.tsx`**, built on `WorldModal`.
   - Props: `visible`, `milestoneName`, `notes: { author: { name: string; avatar?: Avatar }; body: string; updatedAt: string }[]`,
     `onClose()`.
   - Layout: a scrollable list. Each row shows the author's avatar, their name in
     semibold, and the note body. Draw the avatar the same way as the activity
     screen's "WHO'S IN" row: `<PixelArtSprite art={avatar.frames.idle} scale={avatarThumbnailScale(avatar, 2)} />`.
     `PixelArtSprite` comes from `BesideMark.tsx` and `avatarThumbnailScale`
     from `pixel-world/detailedAvatars.ts`. The footer has a **Close** button.
     Show the empty state from section 1 when there are no notes.
   - Set `dismissOnBackdropPress` to `true`, since this modal only displays notes.
   - Add test IDs: `linked-notes-list`, `linked-notes-close`.
4. Write jest tests next to each component, following
   `RewardChangeSheet.test.tsx` and `iso-world/AvatarEditPopup.test.tsx`. Cover
   the Save disabled and enabled states, Cancel discarding the draft, the Delete
   flow, a backdrop tap closing the list but not the editor, list rendering, and
   the empty state.

### Step 8: Wire into `ActivityDetailScreen`

File: `apps/mobile/app/screens/ActivityDetailScreen.tsx`.

1. **Data.** Fetch `besideApi.milestoneNotes(activityId)` alongside the
   existing screen load, and refetch it whenever the `refresh` counter changes.
   Store the result in a `Map<milestoneId, MilestoneNotes>`. If the fetch
   fails, the rest of the screen must still work: hide the note controls and log
   the error.
2. **Reached state.** A milestone counts as reached on the client when
   `attendanceMembers(data.logs, id).has(user.id) || confirmed[id] === user.id`.
   This is the same condition `renderMilestone` already uses for `done`. Before
   the refetch lands, fall back to an empty unlocked summary so the buttons appear
   immediately after "I was there" succeeds. The server already has the log, so
   saving works.
3. **Milestone card.** In `renderMilestone`, under the "✓ Attendance recorded"
   block, render the two buttons: **Add linked note** (or **Edit my note**) and
   **View linked notes (N)**, where N counts notes whose
   `authorUserId !== user.id`. Add test IDs: `milestone-add-note`,
   `milestone-view-notes`. On open milestones that are not reached and have
   `noteCount > 0`, render the muted teaser line instead.
4. **REACHED MILESTONES section.** Add it near the **PAST REWARDS** block. It
   lists the activity's achievement milestones that are closed and reached
   (`!isWindowOpen(...)`, from `utils/milestoneSchedule`), sorted newest
   first, each with the same two buttons. Share one helper for the buttons
   between this section and the milestone card.
5. **Authors.** Since PR #41, the screen's `members` list contains only
   *activity participants*, not every home-base member. An author may have left
   the activity, so don't look authors up in `members`. Build a separate lookup
   from every member of the activity's home base, the way `members` is built but
   without the `participantIds` filter. Then apply
   `avatarsForMembers(users, appearances).map(detailedAvatar)`, using the
   screen's existing `appearances` (`memberAvatarAppearances`), so each author
   wears their own avatar for this home base. If an author is no longer a
   home-base member, show "Former member" with no avatar.
6. **Mutations.** Save calls `saveMilestoneNote({ body })`, and Delete calls
   `deleteMilestoneNote`. Each one returns the milestone's updated
   `MilestoneNotes`. Put that into the map and close the modal. No refetch is
   needed. On a 403, show "Check in to this milestone before leaving a note."
   On any other error, show the server message inside the editor modal.
7. **Guests.** No special handling is needed. A guest's state has no activities,
   so this screen shows "Activity not found." for them and never renders a
   milestone card.
8. Keep `ActivityDetailScreen.test.tsx` passing. Add tests for these cases:
   buttons hidden before check-in; buttons shown after check-in; the teaser
   count; and each modal opening with the right content (mock `besideApi`).

Run `pnpm --filter mobile test` and `pnpm check-types`.

### Step 9: Manual verification

Test in the browser with the mobile web build, not the iOS simulator (the iOS 27
simulator isn't available). Start a local API, then run
`pnpm --filter mobile exec expo start --web --port 8081` and open
http://localhost:8081. To act as two users, open a second browser profile or a
private window. Use two accounts in one home base:

1. User A checks in, adds a note, and sees **View linked notes (0)** with the
   empty state.
2. User B sees "1 linked note waiting", checks in, sees **View linked notes (1)**,
   and reads A's note with A's avatar and name. B then adds their own note.
3. A edits their note, then deletes it. B's count updates after a refresh.
4. After the milestone closes, both still find it under **REACHED MILESTONES**
   and can open both modals.
5. Check how the modals look and behave in the browser:
   - The screen behind is dimmed, and the card is centred at both phone and
     desktop widths.
   - Long note lists scroll inside the card, with **Close** still visible.
   - Escape closes each modal.
   - Clicking the backdrop closes the list but not the editor.
   - Keyboard focus stays inside the modal while it is open.
6. Optionally, open a guest invite link in a third window. Confirm that the guest
   sees the island but no activities, and that nothing about notes appears.

### Step 10: Documentation

- In `apps/api/README.md`, add a "Milestone linked notes" subsection under
  "Routes and shared model". It lists the three routes, the visibility rule, the
  one-note-per-user limit and the 1000-character limit, and says that notes are
  not part of `/state`. Also add the notes GET route to the list of
  guest-readable routes in "Guest visits and saved accounts", noting that it
  always returns `[]` for guests.
- In `docs/architecture/playground-model.md`, add one sentence saying that linked
  notes are API-only and not modelled in the playground.
- Change this plan's status line to "implemented" and note any deviations.

## 4. Suggested PR split

1. **API:** steps 0–6 and the API README part of step 10. This can be reviewed
   without the mobile app.
2. **Mobile:** steps 7–9 and the rest of step 10.

## 5. Out of scope for v1, and open questions

- Notifications, events and deliveries for new notes. These were deliberately left out.
- Reactions, replies, images or formatting in notes. Notes are plain text only.
- Moderation and reporting. Raise this with the team before any public release.
- Showing notes in the playground or the showcase website.
- A user who reached a milestone and then *left the home base* loses access, along
  with all other home-base data. Their notes remain visible to others and are
  labelled "Former member". Confirm with the team whether these notes should
  instead be deleted when the user leaves.
- If guests are ever allowed to see activities, revisit the guest rules in
  section 1. The modals would then need a read-only state with an "upgrade to
  join in" prompt, like `HomeBaseScreen`'s `requireAccount`.

## 6. Deviations from the plan

- **Migration numbering & readiness check (step 1).** After merging `main`
  (which added `012_island_expansions.sql`), the migration was renumbered to
  `013_milestone_notes.sql` and `apps/api/src/db/migrations.ts` was updated to
  `"013_milestone_notes.sql"`, keeping `DatabaseService.ready()` free of runtime
  filesystem scanning on serverless deployments.
- **Milestone zero on DELETE (step 3).** `DELETE /milestones/:milestoneId/notes/me`
  also returns `400` on milestone zero (`kind = 'join'`) to match `PUT`.
- **Storybook immersion alignment (step 7).** `WorldModal`, `LinkedNotesModal`,
  and `LinkedNoteEditorModal` reuse the post-PR #45 immersion craft tokens
  (`world.scrim`, `world.outline`, `world.highlight`, `world.pixelShadow`,
  `world.paperEdge`, `world.forestLip`, and `worldShape.popupRadius`/`rowRadius`)
  with no additions to `apps/mobile/app/theme/world.ts`.
- **Delete confirmation (step 7).** The note editor asks for confirmation inline
  in its footer, not in a separate system alert. This adds one test ID,
  `linked-note-delete-confirm`.
- **Post-check-in loading state (steps 7–8).** Immediately after check-in while
  the unlocked notes refetch is in flight, the card preserves the waiting note
  count and `LinkedNotesModal` renders `"Loading linked notes…"` instead of an
  empty state.
- **Button size (step 8).** `WorldButton` in `ActivityWorld.tsx` takes a new
  optional `size="small"` prop. The note buttons use it, so they sit under
  "✓ Attendance recorded" as compact secondary actions.
