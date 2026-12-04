# Return to a pending milestone

The lesson begins on reopening the board with the author's pending note. It
does not ask for a check-in immediately after creating the goal. Tapping the
note opens the real activity. The second hint targets that exact achievement's
existing completion action, brought above the plot; other milestones cannot
inherit it. The glove is decorative and does not catch taps. The lesson can be
skipped and the controls still work with reduced motion.

## Files

- Mobile UI: `BulletinBoardSheet.tsx` and `MilestoneFocus.tsx` under
  `apps/mobile/app/components/iso-world/`, the HomeBase and ActivityDetail
  screens, `navigationTypes.ts`, and the English/Spanish islandTour resources.
- Screen tests: `HomeBaseScreen.test.tsx` and `ActivityDetailScreen.test.tsx`.
- PostgreSQL regression: `apps/api/test/api.test.ts`. No production server,
  schema, migration, reward, or SSE contract changes for this lesson.
- Evidence: `record_board_return.py`, the silent MP4, the first-tour evidence README
  and the feature-discovery brief.

## Executed checks

- Mobile TypeScript (`tsc --noEmit`) and scoped ESLint (`--max-warnings 0`)
  passed. Focused Jest on HomeBaseScreen and ActivityDetailScreen: 15 passed,
  61 filtered out. Covers return vs creation, exact target even with more than
  one open milestone, omission for other users/completed pins, confirmation
  before showing success, and retry after an error.

- `tsx --test --test-name-pattern="pins one real pending board milestone|credits concurrent welcome walks" test/api.test.ts`
  against local PostgreSQL: both tests passed. An exact retry, sent concurrently,
  persisted one successful log with the author's id. The bonus remained ten,
  with no contribution to the cooperative milestone. Two later distinct team
  visits still awarded the island its normal points and cottage.
- `expo export --platform web --output-dir ../../.expo/qa/tour-web` (mobile):
  exported the actual gameplay client, pointing at the loopback Nest API.
- `py docs/evidence/first-tour/record_board_return.py`: real English Chromium
  session at 440×740. Set up the oak, welcome walk and pending note via the UI.
  No follow-up guide on the creation screen; no successful log on opening the
  note. At explicit completion, a single POST for the correct id, one stored
  success, personal points **10 → 10**, island points **0 → 0**, reward list
  unchanged. Returning and reloading displayed **Completed** without the glove.
  FFmpeg decoded the final 18-second H.264 file and verified no audio stream.
- Same script with `QA_COMPACT=1`: passed at **375×667**, reduced motion enabled;
  both targets at least 90% in the viewport before input, same persistence and
  no additional award. The compact run does not overwrite the film.

Visual QA: inspected frames of the actual pending note and **Mark complete**
button with the white glove, halo and dimmed surroundings. No physical-phone
or production test. This playtest remains local, in the pre-existing detached
worktree with other changes; no commit, push or deployment.
