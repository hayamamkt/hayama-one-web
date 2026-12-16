---
title: "Devlog: The island is covered in grass, and the sea was redrawn"
date: 2026-12-16T10:09:00.000Z
summary: "Today was a big work day on the island: trees swapped for a new asset pack, a whole field of grass that sways in the wind, the sea completely rewritten, plus wind and wave sounds. In the end I wrestled four rounds with a ring of jagged edges in the sea before calling it a day."
translation: machine
---

Today was the day with the most work on the island. I gave Claude a work list in three batches, and it did them batch by batch while I looked at them batch by batch. In the morning I was still changing keys, and by evening I was looking for jaggies on the sea floor.

## Batch one: take care of the small things first

- **Music was hard to read in the dark theme**: The "♪ song title" capsule at the top right has a fixed dark background, but the text changes color with the theme, so dark mode became dark text on a dark background. The text is now a fixed light color, white in both themes.
- **Desktop photo keys rearranged**: arrow keys or WASD to turn your head, R F or the scroll wheel to zoom, Shift, Enter or a mouse click to shoot, right click to switch between portrait and landscape, and holding the space bar puts the camera away and rides off. Pressing a key that isn't used asks "Finish taking photos?", but tapping Ctrl, Tab and other window-switching keys alone doesn't count, otherwise switching tabs would ask you every time, which is annoying.
- **Rideable roads became terracotta**: before, rideable and non-rideable roads were almost the same color. Now rideable roads are terracotta with cream edge lines on both sides, like a riverside bike path.
- **A little cove next to Hayama's Room**: the beach was dug inward a bit, with a sea-facing lounge chair and a red-and-white parasol. Photographing them gets dedicated comments, such as for the lounge chair: "A sea-facing lounge chair, relaxed even when empty, more than you are."

The side story: at first the lounge chair tilted toward the sea and floated in midair. Later Claude suspected the whole chair was placed backwards, calculated using the distance from the sea, and found it was actually right; the backrest is just very easy to misread from behind.

## Batch two: the island has sound, and the trees were swapped

**Ambient sound**: the island now has wind, leaves, waves and birdsong, all synthesized in the browser on the spot, without downloading a single audio file. While riding, the closer you get to the sea the louder the waves, the more trees the more leaf sounds and birdsong, and the faster you ride the stronger the wind; at night the birds go to sleep. The homepage didn't have a sound button, but once there's sound it has to be possible to turn it off, so I put one there too.

The browser Claude used for testing has no speakers, so it secretly attached an analyzer to the sound output, measured the volume and counted how many times the birds chirped, using numbers to confirm "riding away from the dock really does make the waves quieter."

**Trees swapped to Quaternius's Ultimate Stylized Nature** (a free CC0 asset pack): in the first version the whole island looked like autumn, because the birch in the pack has yellow leaves to begin with. I switched to green trees as the stars and added the pack's grass clumps, flower clumps and palm trees planted along the beach. Only after measuring did I find that the part with the most triangles was the bark hidden inside the foliage that you can't even see; after reducing it, the island's plants slimmed from 820,000 triangles to 610,000.

Also, while taking a photo on the plateau, I noticed a sharp "turf carpet" laid on the path. Claude first suspected grass planted on the road, then terrain poking through the road, and it was neither. In the end, it fired rays straight down from directly above each road segment in Blender, and caught that the ring of turf on top of the rock wall had covered the road.

## Batch three: grass and sea

**A whole field of grass that sways in the wind**: the ground is covered in individual blades, growing only near the camera. The grass positions tile onward like floor tiles, so as you ride forward, the grass behind wraps around to grow in front. In the first version grass also grew on the road, because the threshold deciding "should this blade grow" was written wrong, and about 15% of the grass grew where it shouldn't.

I looked at it and thought it looked like a "green floor," and I wanted thick turf. So Claude switched to a technique called shell texturing: stacking twelve translucent shells over the ground, each layer keeping only a cross-section of the grass, finer and brighter toward the upper layers, so stacked together they look like individual short blades. The first time it was stacked, the picture barely changed, because the ground was as bright as the grass tips and the gaps between blades couldn't be seen. Once the ground under the grass was darkened, the turf stood up all at once.

**A procedurally generated sea**: the old sea looked like a single sheet of slick cellophane, so this time I rewrote it entirely:

- waves became Gerstner waves, with sharp crests and round troughs, and a few whitecaps appear occasionally in the open sea
- six fine ripples in different directions that reflect the sky color when viewed at a slant (the Fresnel effect: the more slanted you look, the more the water acts like a mirror)
- the sandy bottom in shallow water has a wobbling web of light patterns, and the shore has breaking surf and foam pushing up
- sunlight and moonlight on the broken waves make little sparkles

Looking at the night sea, I thought it looked a bit like glowing waves. It turned out Claude had made the sea surface brighter itself so the night sea wouldn't be too dark, and the foam glowed along with it. After the foam was pressed down to a gray-blue under the moonlight and the sparkles kept only along the moon's path, the night finally calmed down.

## Four rounds with the jaggies

Last is the longest part of today. Looking at the sea on my phone, I noticed a row of jagged teeth a little way off the shore.

- **Round one**: Claude fixed three flaws on the shoreline, all real, but one look and I said: "It's still there."
- **Round two**: it removed the pale green on the wave crests, also a real flaw, but still not the one I saw.
- **Round three**: this time it didn't guess; it put the camera right above the sea looking back at a slant, and really caught the row of teeth; then it hid the water surface, and the culprit appeared: the sand floor's edge was a staircase of squares, floating just above the open-sea base plate and showing through the translucent water. I pushed the threshold for deleting cells deeper so the staircase sank below the base plate, and the teeth were gone. These teeth had actually been there since the island was scaled up, you just had to zoom in and look at a slant to see them.
- **Round four**: with the teeth gone, I asked again: "But that edge still shows up, can't it be hidden?" This time the sand-colored sea floor and the deep-blue open sea meet; the colors are close, but the open sea has ripples and reflections and the sand floor doesn't, so the mismatched patterns still show the seam. I changed it so the deeper the sea floor, the more it looks like the open sea, identical by 2.2 meters of depth.

Looking at the preview for the first time, I still saw an edge, and went back to Claude saying "It's still there!" It checked the timing and found my screenshot was only a minute after the deploy finished, and the page caches for an hour, so what I saw was the old version. After a forced refresh, the edge was gone.

## Wrap-up

Today the island gained grass and sound, and the sea went from cellophane to water that really moves. Next time you visit, remember to turn on the sound and ride to the shore to hear the waves. 🌊🌿
