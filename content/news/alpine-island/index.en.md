---
title: "Devlog: The island grew a mountain, a river runs from its flank to the sea, and there's a cave on the back side"
date: 2026-12-27T12:40:00.000Z
summary: "The whole island now rises from the shore up to a snow-capped mountain: a river runs from a waterfall on the flank into the southern sea, with two bridges across it; the dragon's nest moved to the back of the mountain, and a real cave was dug into the rock where the Mimic hides."
translation: machine
---

Since the last post, the island's terrain has been completely swapped: the flat island grew a snow-capped mountain. This post goes from the sketch to the cave.

## A sketch first, then the island

It started from an illustration of an island with a high mountain, a river and a forest: the dragon's nest behind the mountain, the Sigiroll tower at its foot, and a big forest with Hayama's Room beneath it. Before touching the island I drew a top-down layout sketch in HTML, where I can tick boxes to compare with the current positions, and it automatically checks whether anything overlaps.

![Alpine island layout sketch](/content/news/alpine-island/layout.jpg)

The first sketch had only a simplified loop road, and that's how I noticed several riding roads were missing, so it was redrawn from the island's actual road network. The scarecrow field had also been mislabeled as the sunflower field and moved away, so it went back to its place; the sunflower field moved to the grass southeast of the plaza.

What the sketch settled:

- The river starts at the waterfall on the mountain's flank and runs all the way to the southern sea, and the whole island has only two bridges: one on the shore road, one on the foothill road beside the arcade. The roads follow the river, not the other way around
- The bridges and the river can both be photographed and scored, with names and commentary in three languages
- You must be able to ride to the dice plaza; the sunflower field has to actually grow
- The Works Museum moves east and the notice board moves west, out of the river's path

## The mountain didn't look like a mountain, so it was redone three times

The first mountain was "pinched-up flat ground": each peak used a rounded-dome formula, and stacked together they made one lump. The mountain's shape moved into a standalone script, which can be plotted without opening Blender. It became seven sharp cones merged with a cubic sum, with saddles and ridges between peaks, then ridged noise on top to carve steep ridges and gullies and shallow rock strata, and the main peak rose to 44.

Next came the height map of Sakurajima: an island isn't a mountain stuck on flat ground, it rises slowly from the shore: beach, flatland, gentle slope, hills, plateau, deep mountain. So the second version turned "one mountain in the north" into "the whole island rising toward the center": the south shore is 0, and going north it reaches a 10.5 m plateau; buildings and the plaza stand on slopes, so each got a platform, and the roads and bridges follow the terrain. The mountain also got a snow line, a tree line and rock distribution.

Side story: the mountain's color once showed magenta patches, because the color blend ratio went over 1; clamping it to 1 fixed it.

![The alpine island at night](/content/news/alpine-island/cover.jpg)

## The river: like a board stuck on the beach

The river mouth kept looking like a board stuck on the beach, for two reasons: the water material had never been applied to the water mesh, and the tip of the river mouth was being cut off by the sea's depth.

It was replaced with a dedicated river shader: two phases of flowing ripples that alternate, ripples that tilt the normals so light glints, transparent banks with bits of foam, and a mouth that fades out into the sea. The river is drawn before the sea, and glows at night on its own like the sea does. The flow direction was once reversed because glTF's v axis is the opposite of Blender's; the weights of the two phases were also swapped, so water jumped backwards at the moment of a reset, and swapping them fixed it. At steep drops the water surface was buried by the terrain, so the water height now slopes down along the riverbed, which closed the gap in the waterfall.

## Roads hug the ground, junctions are rounded

- The road surface was 0.09 to 0.19 m above the terrain, most noticeable on the riverbanks near the bridgeheads. Now the terrain on both sides of every road is flattened to the road surface, then blends back to the slope over 4.5 m, so the road sits only about 0.02 above the ground
- The real break was at the dock: the road stopped before the planks, leaving a sand gap of about 0.5 m. The road now extends onto the planks
- Where two roads meet in front of the cave, each was off by 11 degrees, folding 22 degrees together. Rounding off 8 m of each road's centerline on both sides removed the point

## The back of the mountain: the nest, the road and the woods

The dragon's nest was once on a small platform on the mountain's south face, then moved to the back. Bikes can't ride up there; you photograph it from the road behind, through the telescope. The back side got grass, clustered woods and flowers, and the road behind goes around the mountain and rejoins on the east side, so it isn't a dead end. When the dragon flies over the mountain, it measures the ground at every point, staying at least 14 m up, and the height is smoothed; near the tower and the nest it takes off and lands as before.

The island itself grew too: 38 m more to the north, 7 m on each of east and west, and the mountain is 1.4 times as thick north to south.

## Digging a real cave

The Mimic's cave went through a lot of versions:

1. A hollow stone cave: a half-hidden mouth, with a chest and glowing mushrooms inside
2. A new cave model: the mouth looks like a big toothed maw, with gold coins scattered all the way in to lure people toward the chest. But on the back of the mountain it looked like an obvious round mound, with no mystery
3. Terrain covering the outside of the cave shell, and steep rock walls raised behind and at the sides, leaving only a stone ring at the mouth
4. The final method: first make the back of the mountain a complete mountain body (main ridge, two side ridges, shoulder), then dig a hole straight out of the mountain's terrain, 7.2 wide, 5.6 high and 12 m deep, with the cave's own rock wall as its shell. Then the Mimic, gold coins, bones, glowing crystals, rock spikes and vines at the mouth and stone steps were put back into the cave, and shrubs and trees in front half-hide it

The mouth stays dark to keep the mystery: no added light, only a faint glow from the chest and crystals deep inside. You have to walk up close before you can see the entrance.

## Other things

- **Shutter key**: the shutter moved from Shift to Z (Enter as before), starting a photo is still C, and the hint text was changed in all three languages
- **Photo commentary for the dragon's fishing**: eating a small fish, catching a big one, carrying the giant one, and the giant fish escaping each have a name and three lines of commentary
- **Scoring**: the fountain dice tower, the cave, the bridges and the river all have their own scoring names and commentary
- The announcement and the "How the Island Grew" album both got new photos of the alpine island

## Not done yet

- The scene of the Mimic being woken up by a photo
- Testing on a phone
- Riding a full lap to confirm the camera and the rider don't pass through trees and bridge rails

The island's mountain finally looks like a mountain. 🏔️
