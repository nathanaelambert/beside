# Beside · Five-minute presentation

[Open the public deck](https://beside-presentation.vercel.app/) or open [index.html](index.html) directly in a modern browser. The slides work offline. Joining the audience island or opening a team profile needs internet.

Use arrows, Space, Page Up or Down, swipe or the on-screen controls. **F** toggles full screen, **G** opens the slide list and **I** hides the captions and controls for an unobstructed view. Press **I** again or advance to return. Tap **Check in** on the linked notes slide to reveal the spoiler.

## Exporting

Run `node docs/presentation/pack.mjs` from the repository root. Publish only `docs/presentation/dist/public/`. Its standalone HTML contains the audience slides and navigation.

## Rehearsal

Open [the local presenter deck](dist/Beside.html) after packing. Press **N** to open the notes and stopwatch on the same screen. Start the watch manually. The [timed script](dist/Rehearsal.md) and [comparison with Gemini’s draft](dist/Compare.md) are also generated outside the publishing directory.

Edit [notes.json](notes.json) to change the script. Each slide’s `data-label` identifies its time budget in `seconds`, spoken `text` and optional delivery `cue`. The budgets must add up to five minutes.

The script leaves about 25 seconds for pauses and reactions at 120 words a minute. The italic cues in the script and notes panel are for you to follow silently.

- **0:00–1:17** · Slides 1–5. Start with the question on the cover. Watch the hiking plan disappear in the chat, point out the island switcher and walk through setting a reading milestone.
- **1:17–2:32** · Slides 6–9. Give the garden four seconds to grow as you introduce rewards. On slide 7, the last reader checks in at 14 seconds. Slide 8 shows 36 examples from the catalogue. Tap through to the porch swing’s history.
- **2:32–3:16** · Slides 10–11. Move from watching at different times to avoiding spoilers. On slide 11, say “Spoiler alert!” and pause. Only the **Check in** button reveals the reaction to the season one finale of *The Good Place*. Tap **Close** to hide it, or advance. Returning to the slide resets the note.
- **3:16–4:29** · Slides 12–18. Introduce the six groups. Allow 17 seconds for the resolutions joke on slide 14 and 14 seconds for the Builder Club story on slide 17.
- **4:29–4:46** · Slide 19. Thank the team and keep talking through the glitch. It starts 6.2 seconds in and lasts 1.9 seconds. Press **B** for a manual take. Re-entering resets the timer. **P** toggles between the pixel characters and original portraits. Each QR opens that person’s GitHub profile.
- **4:46–5:00** · Slide 20. Leave the invite visible during questions. The QR is also a link. It grants access to the live group, so distribute the deck accordingly.

## Audience island

**CivicTech · Beside Live** is a fresh production group hosted on Mosaab’s account. Guests can explore with an avatar. Saving an account enrolls them in **Meet the room**, with two open milestones for setting up an avatar and introducing themselves. The original host is the required participant for these two rewards. To include audience members in a cooperative unlock, add a new milestone once they have saved their accounts. The presentation never creates check-ins or changes the island.

## Editing and artwork

The `data-camera` values in [index.html](index.html) give the focal point in art coordinates and the zoom relative to the screen. The bay measures 520 × 300 units and each showcase measures 450 × 255. Slides with the same `data-scene` share a camera. Changing the scene sends the camera through clouds. Adjust the landing views and cue times in [deck.js](deck.js).

The six use cases and cover are custom presentation illustrations built from Beside’s reward sprites, avatar art and terrain textures. Their shorelines, placement, light and camera moves are specific to the talk. They are separate from the live invite and existing showcase groups. The group chat is an illustration. The product screens come from the app, including local demo data for Hikers, Read together and The Good Place. The reaction is an original spoiler about the show. See [team image and logo sources](assets/team/sources.md). Fonts are bundled under the [Jersey 10](assets/jersey-LICENSE.txt) and [Nunito](assets/nunito-LICENSE.txt) licenses.
