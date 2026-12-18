# First island guide

## Design review

The first draft made the island look interactive while disabling most of its controls. The glove, spotlight and caption competed for attention. Walking got priority over making a plan. Guests saw an account prompt before exploring, and members arriving late could see a waiting message or a celebration for a visit they missed.

The goal for 1.2 is to let people do something useful in their first few seconds. The island stays interactive. Nothing requires a tour, a practice walk, a friend on standby or a final acknowledgement.

## What appears

| Situation | First useful action |
| --- | --- |
| Empty home base, including a second island | Preview a suggested oak location. Keep it, move it or cancel before planting. |
| Solo after planting | Pin a goal on the bulletin board or invite someone. The example is a placeholder. Saving creates a real activity. |
| Guest | See who is here and explore. The board explains why activities are private. Saving an account there returns to the board. |
| Host with a guest | Guests can explore. A shared visit requires at least two registered members. |
| Newly invited member on an established island | Open the board. A current check-in takes priority if the member is eligible. |
| New group with an oak | Start a shared visit and check in with one explicit action. Each remaining participant can check in independently. |
| Already checked in or joined too late | No waiting prompt. The oak shows group progress. The server determines who counts toward the reward. |
| Cottage awarded | Preview its location once the garden is in sync. Placement uses the same confirmation and race protection as the crate. |
| Cottage placed | The keepsake and its story are the result. No completion panel. |

## Getting out of the way

- Each suggestion appears automatically once per member, island and action on that device. Walking or opening the board or mailbox clears the current suggestion. A later action can appear when the island changes.
- Close or Escape hides future suggestions for that island. The lighthouse and member count open island details. Members can show the guide there when an action is available. Previous dismissals are respected.
- The crate, board, mailbox, oak and lighthouse work independently of suggestions. Tapping the oak can reopen an available group visit. Opening the visit never records a check-in by itself.
- A pending check-in uses the existing per-member log key on retry. The client reconciles with the garden after an interrupted request. The board refreshes when a new goal, visit or award arrives ahead of its activity data.

## Usability checks

Try a fresh account, a second island, a guest link, an invited account and a returning member. On a small phone and a wide browser, check whether someone can find the board unaided after closing the guide. Watch for taps on scenery, repeated closing, accidental commitments and any need to explain the word “check-in.” Measure time to the first saved goal or shared check-in. Guide completion is not a success metric.

The images in the adjacent first-tour folder document the original draft.
