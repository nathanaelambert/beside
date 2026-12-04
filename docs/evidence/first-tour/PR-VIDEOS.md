# PR evidence: first island tour

English gameplay from the real local Expo Web game, Nest API and PostgreSQL. All files are silent H.264 MP4s. The first seven films are the main review path; the remaining eight are focused clips. Split-screen labels identify real simultaneous sessions. Credentials and shareable invite values are not part of the review.

1. [Solo: from oak to completed milestone](./Beside-complete-solo-EN-silent.mp4) — Follow the glove, plant the oak, walk, create a personal milestone, then return to the board and complete it. Only the walk grants the 10 personal points.
2. [Invitation: from the mailbox to a shared cottage](./Beside-complete-invited-EN-silent.mp4) — Join through the host’s invitation, learn to move, check in together and build the first cottage.
3. [Two invitees, three views](./Beside-three-players-parallel-EN-silent.mp4) — Watch Alex, Jamie and Riley side by side. Each guest has an independent guide; the three check-ins finish one team milestone.
4. [Two players build at once](./Beside-concurrent-build-EN-silent.mp4) — Alex and Blair submit different tiles. Both receive the first accepted placement; an intentional move still works. One cottage, 10 island points.
5. [Blair signs out before the build reply](./Beside-logout-during-build-EN-silent.mp4) — The server accepts Blair’s build. Blair signs out before receiving the reply and signs back in; Alex stays online. Both see one cottage, with no returning glove or Build button.
6. [Blair loses connection before the build is saved](./Beside-offline-before-build-EN-silent.mp4) — The first tap never reaches the server. Build remains disabled offline. Reconnecting does not retry automatically; one deliberate retry places the cottage.
7. [Alex builds while Blair is offline](./Beside-remote-build-reconnect-EN-silent.mp4) — Compare Build · Offline, Syncing… and the completed cottage on Blair’s screen. No extra tap, glove or points. The real garden response is held to make the sync state visible.

## Focused clips

8. [First invitation through the mailbox](./Beside-mailbox-first-invite-EN-silent.mp4) — Choosing Invite a friend after planting activates the mailbox glove. Opening and copying the link gives no points. Shareable values are masked.
9. [A teammate completes the milestone](./Beside-sse-observer-EN-silent.mp4) — Jamie checks in. Without tapping or reloading, Riley sees the old guide disappear when the shared island updates.
10. [First touch on a solo island](./Beside-solo-island-EN-silent.mp4) — The spotlight, pulse and glove mark the first planting spot.
11. [First touch after an invitation](./Beside-invited-island-EN-silent.mp4) — The invited player inspects the island and sees the shared milestone progress.
12. [Personal welcome walk: solo](./Beside-solo-welcome-walk-EN-silent.mp4) — The player moves to the marked spot and earns the personal welcome bonus.
13. [Personal welcome walk: guest](./Beside-invited-welcome-walk-EN-silent.mp4) — The invited player completes their own walk independently.
14. [Create a personal milestone](./Beside-solo-board-milestone-EN-silent.mp4) — After the walk, follow the board glove and pin a new goal.
15. [Return to the board and finish](./Beside-board-return-complete-EN-silent.mp4) — Open the pending goal and mark it complete without receiving another 10 points.

## Reproduction and scope

From the Git root, with the disposable loopback API, migrated PostgreSQL and matching Expo export described in [the playtest notes](./README.md), run:

```sh
python docs/evidence/first-tour/record_complete_routes.py solo
python docs/evidence/first-tour/record_complete_routes.py invited
python docs/evidence/first-tour/record_parallel_guests.py
python docs/evidence/first-tour/record_build_cases.py
```

The four build films run the same race, logout, retry and reconnect assertions as the nonrecording checks. The English remote-build recording does not replace the Spanish-label regression test. The player/archive clips are not native-device results or a substitute for the full test suite. The short observer clip is the two live game panels from the existing first-touch run (14.5–20.7 seconds), without its editorial frame.
