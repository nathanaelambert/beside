
## Future Update - Movement
1. The character is very jumpy in its movement it feels wrong. 
2. Move faster
3. Animate
4. The boat is completely broken there are two boats stacked up. docs/references/broken_boat.png. When Sailing behind the island there is an issue. The player's boat is rendered after the island instead of before, making it look like the boat is on the island and not behind.





## Nov 26 2026 - Dusk Sun
1. Change the lighting of dusk, use a very low sun in the back. Color grade everything into orange and shadows with a tint of pink. Use stronger longer shadows
## Nov 26 2026 19:00 - Wave Checklist
Here are a few things to check :
1. Waves that hit the back of the island rise high enough to be seen. And they stay behind the tile that they crash into (respecting rendering order). Make sure that no foam leaks in from of the tile and appears briefly on the tile. 
2. Make edge of crashes realistic. When a wave crashes into the end of a wall, make sure that the foam animation is allowed to spread a bit on the surviving wave. Otherwise, the foam animation stops abruptly with a vertical line artifact separating the white foam and the blue sea.
3. Be careful with the integration of foam animations and of waves. They can often cause discontinuous visuals that look very bad like in docs/references/broken_wave_cut_in_pieces.png. Keeping things smooth and continuous is so important with water. 
## Nov 26 2026 18:45 - Wave Segments
1. You must go from infinitely long waves to wave segments. A wave that crashes into a wall or another wave gets cut where it crashes. The segment that intersected with the other wave or the wall disappears in foam. 
## Nov 26 2026 18:25 - Waves
1. Make the islands infinitely deep with a column of rocks. This way we can have bigger waves with more amplitude. 
2. The island must absorb the whole energy of the wave. The wave is cut and cannot come out from the other side of the wave.
3. Two waves that intersect must absorb each other in foam. 
4. There seems to be some weird glitches with vertical lines as if part of the screen was treated differently. see docs/references/broken_wave_vertical_glitch.png.
## Nov 26 2026 17:00 - Water
Change how the water works. It is broken right now. 
- The reflection doesn't work, we are stopping to use reflection. 
- The noise texture is too smooth. The noise must be pixelated. 
- The foam shader is broken. Foam is added around the character or lighthouse when it stands on the island. Foam is even added around the "+" button, this is very weird. See docs/references/broken_reflection
- I got rid of all the partially submerged tiles. (069 onward). Do not use them.
Here is the rework that we are going to implement:
1. Make the island deeper (copy the tiles on the edge of the island in the front, move them down to make a second layer). 
2. Compute waves in the water as a plane that gets deformed by multiplied sinus waves of different amplitudes (in the coordinate system of the grid). 
3. Create a varrying water level on the cliffs (the sides of the tiles), using the sine noise computed at the visible edges
4. Use the noise to deform a normal map and make the water reflect sunlight. 
5. Add propagating waves that randomly start from outside the screen, grow and move towards the island, then crash on the flat edges of the islands. Make animations a bit like this: https://youtu.be/P8DQjFX8OB8?list=RDP8DQjFX8OB8
6. The propagating wave should move in as one straight line at a constant speed. When it meets the edge of the island, it will most of the time hit it from an angle. This means that different part of the wave will meet the wall at different instant. Similarly to this video : https://www.youtube.com/shorts/VZyNetU8ZRI?feature=share
7. Keep everything pixelized. Make crashing waves quite foammy. 
Take your time and try to get excellent visual result that don't slow frame rate. Iterate. Watch the videos again. Be creative and innovative. 


## Nov 26 2026 16:15 - Graphics Edits 2
1. the lighthouse is very ugly. It's way too smooth. you must completly replaint it. The reference is for the overall shape and angle. But you must use the same syle as the other tiles. And the same level of details in the pixel. It is way too smooth. add some stome brick texture. 
2. Make the "+" button move with the joystick to face in front of the character. If I look right, it should go in the sea on the right. If I look left, it should go left.
## Nov 26 2026 15:30 - Graphics Edits 1
1. When I walk to the edge of the island and add a tile, that tile must be integrated into the island, so that I can walk on it and reach new tiles that were previously too far. 
2. The island must be flat. right now you have some tiles that are a bit higher than others causing elevation. This must be removed. 
3. Normal maps cause excessive contrast. You must reduce the constrast between the dark lateral sides and the surface on top of the color tile images. The normal map will add shadows already. 
4. Adding a second character crashes the app with "Cannot set property 'StartTime' of undefined".
5. Design a proper lighthouse, save it as an asset. Take inspiration from docs/references/lighthouse. Design a normal map for it too. 
## Nov 26 2026 14:00 - Graphics
1. Use the tiles under apps/mobile/assets/isometric. (from [pack](https://scrabling.itch.io/pixel-isometric-tiles).
2. Create a Normal map for each tile under apps/mobile/assets/isometric/normal
3. Create an island with interesting shape within a 30x30 tile
4. Use tile_061 for the port. Make it simply 1 tile. Forget about the 5x5 tile port. Spawn the boat to the nearest edge of the island. Let the player dock by letting go of the joystick while in a boat in a 2 tile radius of the port.
5. Stack 3 tile_062 for the lighthouse
6. For testing purposes, replace the whole activity system with a simple tile placing when I go close to the edge and click "new". Make me choose a tile from the list of isometric tiles and add it to the island. 
7. For testing purposes add multiple characters and let me control them. 
8. For testing purposes let me click any tile and add and remove things to it (another tile, a player, a light source), let me modify the heights by clicking an element and adjusting its height.
7. Use 2D lighting. Use the normal map to affect elements. 
8. For casting shadows: use a small rectangle or circle as base for each tile/element/player, project a black cone of shadow according to the position of the lights (no big object that cast shadows will be floating). Objects are simple boxes. 
9. Realistic water: a semi-transparent blue layer, with reflection, and a moving perlin noise texture to create wave deformation.
## Nov 24 2026 23:00 - Failed Activity
There is a difference between a burned activity to veto and a failed activity. When participants log in a milestone, they can log in the milestone as a failure or a success (for the attendance one "I was there" and " I didn't go"). If more than half the participants failed a given milestone, the activity is failed. This can therefore finish the activity before the reward is in sight.
## Nov 24 2026 12:30 - Lighthouse
0. All those changes are frontend. The backend must be left untouched.
1. change all mentions of "homebase" to "island"
2. remove the "plant a tree" button on the island view
3. Remove the footer with new activity
4. replace the default "meadow" with a simple 3x3 island with a lighthouse in the center. a level 1 port is attached to the default 3x3 island. The port is 5x5. At level 1 there is only one dock. The lighthouse takes one tile the center of the 3x3. The starting  island looks like:
[".OOO...",
 ".OLO...",
 ".OOO...",
 ".OPEPPP",
 ".OPPPPP",
 ".OPPPPP",
 ".OPPPPP",
 ".OPPPPP",
 ]
Where "O" is grass, "L" is the lighthouse (on grass)m "." is the sea (not part of the island), and "P" is the port, "E" is the port entrance.
5. Add a joystick in the bottom of the screen to move the character, and navigation so the character can move around the island. Make the lighthouse partially transparent if a the character is behind it. If the character moves on the tile of the lighthouse and lets go of the joystick, the character enters the lighthouse. Hide the character inside the lighthouse and show the lighthouse door being opened. 
6. When the player is in the lighthouse have the footer slide up with the lighthouse card. The lighthouse card must show the island name with an option to rename it. There is a button that can be switched on and off "Light". With a little info that explains that strangers can discover the island if the light is off. They won't be able to see and interact with the island, but will be able to sail close by, see its shape, and send flag signals. Turning it on and off also changes the lighthouse visual, the light is clearly off or on. Then there is a list of recent flag signals that have been seen around the island. Each flag signal has a date, an emiter (player), and a signal (the flag itself). The lighthouse can be closed by swiping the footer down out of the screen, and the player comes out of the lighthouse, on the lighthouse tile, in front of the lighthouse closing the door behind. Briefly pressing the joystick and releasing would enter the lighthouse again.
7. Extending the island: The island follows the 16px grid. When the player is walking, a "new" button must move in the sea next to the island. The position of that button updates with player motion, choosing the closest sea tile center to the player.If the user clicks that button it created a new activity on that tile. (see activity rework). There is a special rule. The port must always have access to the sea, so the "new" button should never appear on a sea tile that is necessary to access the port. There should always be a path of connected sea tiles from the port to the outside sea (diagonal doesn't count as connected).
9. Port leveling. The port has one tile that is walkable: the entrance. The rest is unwalkable (like the sea). When the player is on the island tile and releases the joystick they enter the port (similar to lighthouse). The footer opens from the bottom with : a list of participants that are on the island. With a button at the end to "invite and level up". When clicked it shows an invite link and copies it to the clipboard. If a use logs in using the invite link, the port gets upgraded +1 level and the new participants avatar is added to the island. The port's sprite changes with each level. The port also has a "explore" button. When clicked the port footer is closed, the player goes in a boat in the port and can navigate the sea. The boat moves like their avatar but in the sea/port, it cannot go on land. If the joystick is released within the port the player is teleported to the entrance, the port footer is opened, the boat disappears. At all time the user can exit the port by swiping down the port footer, this is a standard interaction to exit buildings/elements. 
10. Exploring. When exploring (sailing) the user can navigate the sea. If they reach an other island's port and let go of the joystick they are in the other islands port entrance as a player (boat disapears). If they click an island while being on the boat they can signal the island with flags. This will be reported in the island's lighthouse. 
11. Flag signals: possible flag signals are "help", "nice island", "come to {invite code}".
12. island placement: All the islands that the player is part of must be placed in the sea as a cluster of islands with a margin on 5 tiles distance. Islands don't have a fix positions. They are placed by an algorithm that tries to keep all the players islands as tight as possible from one another, taking their shape into account, and keeping a 5 tile minimum margin between islands. This placement must be saved at the level of the user for geographical consistency for the user. If the user quits islands, joins new ones, or one island expands into the 5 tile margin, the algorithm must be rerun, moving the islands. The previous state must serve as input of the placement algorithm to minimize unnecessary layout shifts. The algorithm must place the islands while respecting the 5 tile margin, this creates a placement. The placement has a box: the maximum and minimum x and y coordinates. The placement is scored **1pt** for every sea tile in the box. The placement is also penalized for reshuffling islands: changing the previous layout a lot. This is measured as follows. For each pair of island in the cluster, measure the dot product of the vector connecting their lighthouses before and after the layout change. Multiply the dot product by the sum of the areas of the two islands in the pair. The placement is scored **({sum of the areas * product of the norms of the two vectors involved} - scaled_dot_product)pts** for each pair of islands. The added shuffle score and sparse score must be minimized by the algorithm. 
13. Discovery. When sailing outside the cluster of island (when no island is visible on screen), the player enters "deep sea. Exploring new horizons". The sea is darker and wavier. As they navigate, every 1s-15s (random), an island that they are not part of randomly appears (as if the island was there). They can flag signals the island and look at the overall shape. They don't see the island's name or the name of participants. This is a real island that exists. It is randomly pulled from the database with more weight given to islands that their friends are part of. 
10. Activities: activities are reworked. The "new" button in the sea creates a new activity. Keep the existing menus for now. Add a new menu with "start in {datetime}" (default to 24h). and with "quickstart" (default to on) option that when activated shows further options: "if {number} players have joined" (default to number_of_player_in_island * 0.5 rounded up). When selecting the milestones, show at which milestone the reward will be obtained (on the 5th milestone by default). When choosing a reward, one must also choose the type of terrain. Some rewards only grow on some type of terrain (cactus on sand, meadow oak on grass). Once the activity is created, the tile must appear with a "construction site sign" on it. When players enter the tile with the construction site sign, the activity's footer opens with the proposed activity info and 2 buttons "veto", "approve". If approve is clicked, the user must click "join" or "pass". User that joined are shown on the activity info. If at least one user clicks veto, the tile burst in flame and will be destroyed when we reach the start time real time returning to the sea. Once the start time is reached (or the quickstart condition is met), the construction sign disapears and gives space to the "seed" activity. When entering an activity, players can log milestones "i was here", The ativity must grow as milestones are completed. A plant looks tiny upon creation (seed state) (a small grass), after 25% of the milestones reached until next reward the plant becomes "small", "medium" at 50%, "big" at "80%". Finally "completed" at 100% or "failed" if not enough participating players completed enough milestones (see formula). 