---
title: "Devlog: The island gets a new skin, and a walking rock moves in"
date: 2026-12-18T12:41:00.000Z
summary: "Photo scoring was rewritten and now recognizes everything in a photo, including mixes; the bike road was paved with flagstones and the sunflowers were sculpted anew; and three new monsters came to the island, one of which pretends to be a rock so well that even Claude couldn't find it."
translation: machine
---

Three things today: photo scoring was overhauled, the island got a fresh layer of skin, and three new monsters moved onto the island.

## Photo scoring: it recognizes everything, and mixes too

A few days ago I made three wishes: score anything, recognize mixes, and make the scoring reliable. Today it all got done at once.

First, the principle. When the shutter is pressed, the site already secretly redraws the frame at a very small resolution, painting each thing with a numbered color, so it knows what's in the photo. Scenery didn't use this before; it fired 48 separate rays from the photo, and guessed trees and flowers from their positions. This time I removed that whole approach, and in the same numbered image I use the unused blue color channel to write "which kind of scenery this cell is": sea, sky, clouds, grass, beach, path, trees, flowers, rocks, street lamps, stairs, all counted at once.

The harder part is "who's the subject." Claude first took a set of photos from before the change as a baseline, and the cause showed up right away:

- Shooting a bicycle dead center from a bit far away, a half-cut-off sunflower beside it had a larger area, so the subject became the sunflower
- Shooting a whole field of sunflowers, 25 flowers each counted separately and "blocked" each other, so a big chunk of the Room behind them won

In the first version I added up the scores of a group of sunflowers, and the bicycle lost again, because a pile of edge-cut sunflowers is still big when added together. In the end I changed it to "the most scene-stealing one of each kind counts fully, the others at half," then looked at who sits in the center cell of the rule-of-thirds grid, and the bike in the middle won back steadily.

The score card and the photo book's report card also got a new "In frame" line, listing everything recognized in the photo, such as "sunflower ×9, slime ×3, tree, sea." When enough different things share the frame it counts as a "mix," earning 5 points, and the comment even names them: "Slimes, a lounge chair, a parasol and flowers in one frame, all the island's stars are here."

The side story: one dark-mode test photo was judged as a sunflower again, which gave me a scare. Looking at the thumbnail, I saw the test script had pressed the shutter too fast, before the camera had turned, and there really was a big sunflower in front in the photo. The judgment was right, and the photographer was at fault.

## The island's new skin: flagstone road, new sunflowers

I gave Claude two pictures: a gray-brown photo of a flagstone road, saying "change the road the bike rides on to this," and a single sunflower, saying "make the sunflowers like this." I also asked whether the grass and stone textures in the Quaternius plant pack could be used.

- **Flagstone road**: the road model has no texture coordinates, so I project the flagstones straight down from above, one image per 3 meters, so however the road bends, the flagstones connect. In the first version the flagstones didn't go on the road and went onto the white line at the edge, because the line is thin and long and has more vertices than the road surface. Changing it to "the face with the largest area is the road" fixed it.
- **Rocks**: the original rock texture is very dark, and pasting it on directly turned the seaside into a row of charcoal. After brightening it and multiplying it back into the original two grays, the rocks could be told apart as light gray and dark gray.
- **Sunflowers**: following the picture I gave, I sculpted a new one with code: two rings of pointed petals, a seed pattern arranged by the golden angle, a stem that tapers upward, and four heart-shaped big leaves hanging down. Only the shape changed, not the positions, so the wind still moves them and photos still recognize them as sunflowers.
- **Grass**: the pack's grass texture turns out to be just a bottom-to-top gradient, from deep olive at the root to yellow-green at the tip. This time I made the turf, the blades and the ground underneath all use this same set of colors, so the island's green is more consistent.

## Three new monsters on the island

Three new monsters were finished over on the Sigiroll Chronicles side. The models came in yesterday, and today they officially moved onto the island. All three come with animations made by the artist.

- **Little Treant**: hides on the far side of the big tree behind Hayama's Room, facing the Room. From the Room's side it's blocked by the trunk, and every few seconds it peeks out. Claude tried to photograph it from the front of the Room, and the test camera went straight into the wall and took an all-green photo. Shooting from the side finally showed it tucked beside the trunk.
- **Big Puru King**: the Slime King's new name, twice the size and slow, appearing only on the riding page. You won't see it on an ordinary ride: only when the island suddenly fills up with slimes does it pop out of the road in front of the bike. Then it circles the outermost ring of the island, and shrinks back underground. When it comes out, every slime (including hidden ones) pops out and lines up behind it, and they disband on the spot after the lap.
- **Golem**: the one with the most drama. While pretending to be a rock, its body sinks into the ground and its limbs and head tuck in, so it looks like just a rock. Stay a bit far away and it stands up and walks nearby; come close and it turns back into a rock immediately.

The Golem's first version wore its own gray and also showed up by the roadside, so it obviously wasn't a rock. I said it should have the same material as the rocks beside it and stay near real rocks. So it now wears the same material as the seaside rocks, and crouches only next to the home island's 106 real rocks; while pretending to be a rock, it even tucks away its black outline, since real rocks have no outline.

The side story: after the fix, up close there was still a ring of black line, because the outline mesh's name ends in lowercase "line," and the comparison had been written in uppercase. After fixing that, it blended in so well that even Claude couldn't find it, and in the end I had to hide it and take a comparison shot to confirm the rock on the beach was it.

## Wrap-up

Next time you ride to the shore and pass a pile of rocks, look back. If one of them is walking, your eyes aren't playing tricks. 🪨🌻
