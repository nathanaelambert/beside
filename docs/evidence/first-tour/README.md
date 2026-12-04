# First cooperative island milestone

[Review the English, silent PR video index: all 15 films](./PR-VIDEOS.md).

This is the actual Expo Home Base, backed by the local Nest API and PostgreSQL, not a timed tutorial simulation. Open a new island, plant its free starter oak and invite a friend. An invited guest can explore. After saving their account (or joining directly as a registered member), the island can start the cooperative visit. The roster is fixed at planning time and includes all eligible participants, not necessarily two. Each person checks in themselves. The island receives ten non-spendable points once, plus one earned Cozy cottage. Placing it uses ordinary garden construction, visible on both clients.

**API:** migration 015 adds a link from the island to its first real activity milestone and stores the one-time award. Authenticated members can call `PUT /api/v1/homebases/:homebaseId/garden/first-tour` (idempotent). The garden includes an optional viewer-specific `firstTour` summary for accounts; it is omitted for guests. Check-in uses the existing agreements and logs endpoints. The garden revision and existing SSE signal notify other sessions after commit. This is a welcome reward, not a general points system or a new currency. Regular check-ins are self-reported; physical proximity is not tracked.

**Local acceptance run:** use disposable PostgreSQL, apply API migrations, configure the web build to use loopback API port 3118 and allow the web origin on port 8126. Serve the Expo export with `BESIDE_QA_WEB_PORT=8126` and the existing `serve_export.py`. From the worktree root, run `python docs/evidence/first-tour/verify.py` with the dependencies already used for island evidence and, if needed, set `QA_CHROME`. The run creates two synthetic identities, verifies the real invitation, guest upgrade, live 0/1/2 check-ins, one house, persistence and duplicate retries. The included MP4 consists of captured frames from both web sessions. Invite QR/link and text fields are masked; account-entry steps and part of the build wait are omitted. No deployment or native-device test is implied.

## Playable first-touch guide

[Watch the live guide clear for the observer](./Beside-sse-observer-EN-silent.mp4). Unlike the earlier concept film, the game itself draws the spotlight, hand and paired pulse, and the target is an actual pressable above the same world coordinate used for the visual mask. Both the map target and the accessible card dispatch the same action. Skip is reversible. The hide preference and the first inspection are scoped to the viewer and island. Reduced motion uses a static hand and outline.

- **Solo:** plant the starter oak in the indicated legal patch. Inviting friends comes afterwards and is optional.
- **Invitation:** guests inspect the oak (or the bulletin board on an empty island) without recording a visit. An account may start or check in to a team milestone when the server says it can. A waiting or completed milestone never leaves a check-in target.
- **Live changes:** the existing island SSE subscription refreshes the garden; the card and map select the next action from that same snapshot. Guests cannot read private milestone data. For them the first-home guide ends when an earned cottage is present, whether or not it has been placed. On an established island there is no forced introductory spotlight.
- **Film:** Alex plants; Jamie follows the real invitation and inspects; after joining the team Jamie checks in. Riley watches the map change without reloading, tapping or sending an additional write. The assertions check the observer's SSE connection, no navigation, three retired targets, 2 qualifying visits and 10 points. Only framing and English captions are editorial. The new film has no audio track. The larger shaded white glove is rendered by the game itself, with its fingertip at the highlighted target and its cuff outside the circle.

To reproduce, use the same disposable loopback setup above and run `python docs/evidence/first-tour/verify_spotlight.py`. Set `QA_CHROME` to a Chromium executable if the matching Playwright browser is not installed. No usernames, passwords, invite secrets or account forms are filmed; the three display names are synthetic.


## Separate player-view films

- [Solo island — Alex](./Beside-solo-island-EN-silent.mp4): 8 seconds, from the first guided tap to the planted oak.
- [Invitation — Jamie](./Beside-invited-island-EN-silent.mp4): 26 seconds, from the guest entry form to a shared milestone and cottage. Remote actions appear without reloading the visitor’s page.

Both files are live captures, in English without audio, narration or added titles. Run `python docs/evidence/first-tour/record_player_routes.py` using the same local setup. Only visual transitions are used to bridge omitted steps.

## First invitation via the mailbox

[Silent English mailbox gameplay, 15 seconds](./Beside-mailbox-first-invite-EN-silent.mp4). After planting the oak, the player can keep exploring. Choosing **Invite a friend** activates the first-time mailbox highlight; tapping the actual mailbox (or its accessible card action) opens the real QR/copy sheet directly. Completing the lesson is local to the player and island. Copying a link does not add a member or award points. The QR and private link are masked only in the recording.

Implementation: HomeBaseScreen passes invite availability to useFirstTourGuide; FirstIslandTour, TourSpotlight and the islandTour locale resources present the choice and the mailbox target. Hook and projection tests cover opting in, opening the sheet, subsequent direct access, skip, live changes, permissions and the world coordinates. The three earlier acceptance recorders now follow the additional first-time tap.

Validation: exported Expo Web against the local API and ran `python docs/evidence/first-tour/record_mailbox.py`, which checks the real clipboard link, zero points, no page reload and video-only H.264. Also ran the mobile TypeScript check, scoped ESLint, and four Jest suites (15 tests passed). No native-device or production run.

## Personal welcome walk

- [Alex, on his own island](./Beside-solo-welcome-walk-EN-silent.mp4) (15.2 s): plant the oak, choose **Learn to move**, tap the marked lawn, then **Move here**.
- [Jamie, on an invited visit](./Beside-invited-welcome-walk-EN-silent.mp4) (16.5 s): inspect the shared oak, return to the map, then complete the same walk without signing up.

Both clips show the real English Expo Web UI, with visual dissolves and no audio.
The welcome badge appears after arrival and API confirmation. Inviting via the
mailbox remains optional. Skipping the guide or sending a link does not give points.
The two players each see their own bonus; the island's milestone stays at zero in these examples.

To reproduce against the local playtest, run `python docs/evidence/first-tour/record_intro_walk.py`.
The recorder also checks repeated claims, keeping the bonus on account upgrade and
on joining another island, denial for a nonmember, and absence of audio streams.

## Create a milestone at the board

[Solo board milestone — English, silent, 22.6 seconds](./Beside-solo-board-milestone-EN-silent.mp4).
Alex finishes the welcome walk, chooses **Create my first milestone**, follows
the glove to the board, edits the suggestion and saves a pending milestone.
The recording is live Expo Web against local Nest and PostgreSQL. There is no
voiceover, title overlay, or audio stream; only short dissolves between cuts.
Run `py docs/evidence/first-tour/record_solo_board.py` against the local playtest.
The script checks that the milestone is persisted, not completed, and that
the original welcome bonus and cooperative milestone snapshot did not change.

## Returning to complete the board milestone

[Return to the board — English, silent, 18 seconds](./Beside-board-return-complete-EN-silent.mp4).
On his next board visit, Alex opens the highlighted pending note, follows the
glove to **Mark complete**, and returns to the board to see **Completed**.
The two cuts are cross-dissolves. There are no added graphics or audio tracks.
The hand, dimming, and status changes are part of the running game.
The [validation notes](./BOARD-RETURN-VALIDATION.md) list commands, checks, and scope.

## Complete playthroughs

- [Solo: from the first oak to a completed personal milestone](./Beside-complete-solo-EN-silent.mp4).
  Alex plants the oak, walks, creates a goal on the bulletin board, returns to it,
  and marks it complete. The last shot shows the completed note.
- [Invited: from the first invitation to the finished cottage](./Beside-complete-invited-EN-silent.mp4).
  Alex uses the mailbox; Jamie follows the invitation, inspects the oak, walks,
  and saves the guest account. The film switches between the two real player
  sessions so both check-ins are visible, then shows the cottage being placed
  and the finished island. The QR, shareable URL, and filled account fields
  are deliberately kept off camera.

Each film is a fresh English-language playthrough with real local API and
PostgreSQL state, 20 fps, H.264, no audio stream and only cross-dissolves.
From the repository root with the loopback playtest running:

    py docs/evidence/first-tour/record_complete_routes.py solo
    py docs/evidence/first-tour/record_complete_routes.py invited

The recorder checks the actual milestone log and unchanged personal score for
solo, and two distinct authors, the island award, the placed cottage and the
server construction deadline for cooperative play.

## One host, two invited players — simultaneous views

[Watch Alex, Jamie and Riley side by side](./Beside-three-players-parallel-EN-silent.mp4).
The three columns keep their positions. The panels come from three isolated
browser sessions captured together, not separate playthroughs aligned in editing.
Jamie and Riley enter the same island a few seconds apart. Jamie can finish
the personal welcome walk while Riley's glove still points at the oak.

Both visitors save their accounts off-camera **before** the team milestone
starts. Each contributes once, along with the host. Compare the disappearing
glove in the column that has checked in with the remaining players' cues;
the island counter and eventually the finished cottage update on all three
screens without reloading. The labels identify each player's original role.
This does not test adding a member after a team milestone has already started.

From the repository root, run `py docs/evidence/first-tour/record_parallel_guests.py`.
The recorder checks separate personal bonuses, a successful SSE connection
for each session, three distinct successful check-ins, one cottage for the
milestone, and a video-only H.264 export. No credential or shareable link is filmed.

## Two builders, one cottage

Run `python docs/evidence/first-tour/verify_concurrent_build.py` against a freshly
exported web client and a migrated, disposable local API (same setup as above).
Set `BESIDE_QA_WEB_PORT`, `BESIDE_QA_API_PORT`, and optionally `QA_CHROME` if
not using the defaults. The API origin embedded in the web bundle must match
the test API; use an isolated Metro cache when switching origins.

Two separate browser sessions join one island, plant the oak and complete their
visits. Alex presses **Build** on the tour; Blair chooses a different tile at
the delivery crate. The test holds both outgoing requests until both players
have pressed, then forwards them unchanged. Both responses must contain the same
cottage, builder, coordinates and construction deadline. Blair then moves it
using the normal **Move** control. Both players must still see one cottage and
10 team points; neither player's welcome bonus changes.

Local acceptance run: the proposed coordinates were (88, 120) and (88, 104).
Both clients received (88, 120). After the explicit move they both read
(88, 104). The companion PostgreSQL API regression also replays a delayed build
after the move and checks that it cannot send the cottage back.

Implementation and regression coverage: [placement request schema](../../../packages/domain/src/api.ts),
[transactional placement](../../../apps/api/src/garden.service.ts),
[OpenAPI endpoint](../../../apps/api/src/controllers.ts), [API contract](../../../apps/api/README.md),
[client action and camera](../../../apps/mobile/app/screens/HomeBaseScreen.tsx),
[API race test](../../../apps/api/test/api.test.ts),
[screen tests](../../../apps/mobile/app/screens/HomeBaseScreen.test.tsx), and the
[two-browser acceptance script](verify_concurrent_build.py).

Validation commands: the API suite used `tsx --test --test-concurrency=1 test/*.test.ts`
after building the domain and migrating a fresh local database (44/44). The full
`jest --runInBand --runTestsByPath app/screens/HomeBaseScreen.test.tsx` run passed
62/65; the same two guest-account-sheet tests and one trail-reveal timeout
from the earlier audit still failed. The focused placement/move checks passed
5/5. Package-specific `tsc --noEmit` passed for domain, API client, API and mobile
(mobile uses its own TypeScript version). Web export and the two-browser run
passed; no physical device run, deployment or database migration change.

## Logout before the build reply

Run [verify_logout_during_build.py](verify_logout_during_build.py) using the same
local Expo export, freshly migrated PostgreSQL and loopback API configuration as
the two-builder test. The test registers two disposable accounts, closes the
setup sessions, and signs Alex and Blair in through the UI. After earning the
cottage together, only Blair presses **Build**. Playwright forwards the real
placement once and holds its actual HTTP 200 reply, not the request. Blair logs
out through the avatar menu (204); the old token must be rejected (401). Alex
stays on the island without reloading. Blair signs back in to the same account
**before** the original reply is released.

The test checks both rendered completion cards, the island snapshots actually
received by both clients, and a separate authenticated read for each player.
They must agree on one cottage, builder, coordinates, construction deadline,
and 10 team points, with unchanged personal bonuses. A DOM observer checks for
a reintroduced glove, spotlight or Build control throughout re-entry. This
covers a committed build with a delayed reply, not a request lost before commit.

## Disconnect before the first build reaches the API

Run `python docs/evidence/first-tour/verify_disconnect_before_build.py` with the same
loopback API, Expo Web export, PostgreSQL and Playwright settings as the two-builder
test. This is the opposite of holding a successful response: the first Build PUT
is intercepted **before dispatch**. Only Blair's browser context goes offline and
the request is aborted without forwarding it. Alex stays on the island.

The check requires the real save-error message and a disabled Build button while offline.
Alex's authenticated read must still show no placed reward, the cottage earned but
unplaced, and exactly 10 team points. After reconnecting, Blair also reads that
state; Build is enabled again only after live synchronization confirms it is still unplaced. Only the manual retry receives HTTP 200.
Both completion cards must be visible, both garden reads must agree on the same
single placement, the world guide and Build CTA must disappear, and personal
bonuses and team points must not change. Neither page is reloaded. This test
emulates a browser network outage; it does not interrupt a transaction already
running on the server.

## Alex builds while Blair misses the island update

Run `python docs/evidence/first-tour/verify_remote_build_reconnect.py` with the
same disposable PostgreSQL, loopback API and Expo Web setup as above. After both
players earn 10 team points, the test takes only Blair offline and checks an
uncached browser request fails. Alex presses Build and gets the real placement.
Blair sees a disabled **Construir · Sin conexión** control; a disconnected view cannot submit Build.

Restoring connectivity immediately starts a new island event stream. **Sincronizando…**
(**Syncing…** in English) replaces the disabled label while the locally rendered garden
catches up to the server revision for this player and island. The test deliberately
holds Blair's real garden response to inspect this interval, then releases it. If Alex
has already placed the cottage, the status goes directly to the completion card.
A DOM observer checks that neither an enabled Build control nor the world glove
appears during the transition. Both gardens must match Alex's coordinates and retain
10 team points; Blair sends no placement and neither page reloads. The companion
disconnect-before-build test covers re-enabling the control when nobody placed it.

Expo Web uses browser offline/online notifications; all platforms also invalidate
the build action on a live-stream failure, backgrounding or a change of island.
This does not add a new transport, polling loop, or reward mutation.
