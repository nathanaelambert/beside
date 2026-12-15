# First-island tour — design notes

**Status:** Core flow implemented (plant oak → invite friend → shared oak check-in → build Cozy cottage), plus optional walk and solo board milestone lessons. No points or generic currency are used (aligned with `docs/product/principles.md` §3.1 and §4.1). Unimplemented proposals below are marked **[Unvalidated draft]**.

## Core flow

1. **Plant the starter oak:** Highlight one plantable patch on the meadow; one tap plants the island's starter oak.
2. **Invite a friend (or explore):** Offer **Invite a friend** (opens the real QR/link invite sheet directly) and **Keep exploring** (minimizes without penalty).
3. **Shared oak welcome:** Once two or more registered members share an island with a planted oak, offer **Meet at the oak** — a welcome milestone whose reward is the island's first **Cozy cottage** keepsake. Each teammate checks in at their own pace (**I was there**).
4. **Build and retire:** Once everyone checks in, offer **Build the cottage** (race-safe via `onlyIfUnplaced: true`, with a graceful `/live` snapshot fallback if SSE is unavailable). After building, show a one-time celebration card with **Done** that permanently retires the guide.

## Optional solo / guest lessons

* **Take a short walk:** Optional one-time hint (`introWalkCompleted`) showing one reachable lawn tile and the regular **Move here** popup. Awards no points.
* **Pin your first milestone:** On a solo island with a planted oak, lets the player pin one normal editable milestone on the bulletin board (shown with a **Pending** / **Completed** badge). Opening it uses the regular activity detail screen and **I was there** button.
* **Invited guests:** Inspect the oak (or board if there is no oak yet), optionally try walking, and see a non-blocking **Join with an account** card.

## Interaction rules

* One target at a time on the real map object; compact caption banner below so spotlight controls and bottom card buttons are never duplicated.
* Reduced-motion static fallback, safe-area inset **Skip guide** control, and per-player / per-island hide & retirement state.
* Established islands with existing keepsakes never force the first-island guide.

## Unvalidated drafts (not shipped)

* **[Unvalidated draft] Mailbox spotlight detour:** Highlighting the physical mailbox before opening the invite sheet. Should only be prototyped if a formative test shows players fail to rediscover the mailbox unaided (e.g., < 8/10 first-tap success).
* **[Unvalidated draft] Lighthouse & post-cottage board lessons:** Teaching the lighthouse member list or prompting a post-cottage board visit. Deferred until the core flow is tested with players.
