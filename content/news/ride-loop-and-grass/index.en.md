---
title: "Devlog: Riding the whole home island start to finish, and catching the real culprit behind the grass"
date: 2026-12-17T12:50:00.000Z
summary: "The riding page has an announcements button too; I had the browser ride the home island start to finish by itself and caught 9 trees with leaves reaching onto the road; finally I chased down \"the grass only grows in as you ride,\" and found the ground's color had never been applied at all."
translation: machine
---

With the little sailboat closed for now, a few things on the home island's bike still weren't wrapped up. This time I did two of them, and while riding I ran into a cold case about grass.

## The riding page has an announcements button too

The megaphone announcements button at the top right of the homepage wasn't visible to riders. If you wanted to know what was new on the island in the middle of a ride, you had to ride home first.

Now the riding page has one at the top right too, and when the menu collapses into ☰ on a phone, the announcements button stays outside, otherwise the N would be invisible. "Have you read it" was already stored in the browser and shared by both pages, so reading it on the homepage also turns off the N on the riding page, which needed no extra work, a lucky find.

## Let the browser ride a whole loop by itself

The home island has new plants and re-laid grass, but nobody had actually ridden it from start to finish. So this time I rode one loop each of stroll and challenge.

The home island's road is 8 segments joined together. a "one-stroke" route was planned that goes through each segment exactly once and had the browser ride it itself: for strolling, it held the space bar all the way; for the challenge, it alternated feet; at forks it chose by road name, and it took a screenshot every few seconds along the way.

It sounds fully automatic, but the process was pretty funny:

- The cloud browser has no graphics card, so the 3D is all computed in software, and riding looks like slow motion. A one-and-a-half-minute route in the game really takes nearly twenty minutes to ride.
- The first time, the challenge only reached 12 km/h. The challenge's rhythm is computed in real time, and with screenshots in the middle of the script, the pedaling intervals were uneven. I changed it to switch feet every 0.25 seconds fixed inside the page, and then it reached nearly 30 km/h.
- When eating a star, the star count on the signpost changes, and the script thought "another fork arrived," shifting all later routes out of place. Looking only at the road name made it ride correctly.

The screenshots caught a real problem: a palm tree on the path below the cliff, whose leaves filled the entire screen as I rode past. The cause: when planting trees, only the trunk's distance from the road was checked, ignoring the canopy. And a palm's trunk happens to be slanted, so the canopy leans entirely onto the road.

The plant model files were read directly, placing all 3,298 plants back on the island, and found foliage "directly above the road surface, 0.8 to 4.5 meters off the ground," catching 9 trees, all on the path below the cliff and under the big tree. The island-building script got a check: any tree whose canopy reaches over the road isn't planted. Removed trees still occupy their slots and are still counted, so the random sequence doesn't change; the other 3,000-odd plants on the island all stay where they were, just missing those 9. Before changing anything, I rebuilt once with the unmodified script to confirm the output was identical to the byte, and only then felt safe to touch it.

In the end, both the stroll and the challenge rode back to the dock, the challenge ate all 13 stars, the score card and challenge link were normal, and the sightlines of the 9 photo spots weren't blocked by plants.

## Does the grass only grow in as you ride?

While riding the preview, I felt the turf ahead seemed to grow in only as I rode over it, and asked if it was a performance matter.

Half of it, yes. The swaying blades aren't planted across the whole island (that would take over ten million), they only grow in a 30-meter square in front of the camera, following the rider. The edge of this square is about twenty meters ahead and runs forward with you, so it looks like the grass is growing in as you ride.

The first fix was to let the dense grass gradually shorten from halfway, with a layer of sparser, coarser grass beyond it. In still screenshots there was almost no visible difference, and when I rode it I said I could still see it.

So I investigated another way: taking several shots of the same stretch of road, then hiding the turf and the blades separately, and finally measuring colors. The nearby blades were darker green, while the distant ground was nearly 40% brighter, so while riding there was "a pale green band ahead that only turns into deep green grass as you ride closer."

When it tried to darken the ground, no adjustment had any effect. Digging further, it found the real culprit: the ground's shading (the grass's light and dark patches, grass waves, the shadow under the turf) was attached by the object name `terrain`, but after model compression, the terrain was renamed `mesh_72`. In other words, **the riding page's and the homepage's ground shading had never taken effect.** We'd been tuning something that had never been applied at all.

After changing it so that an object name or material name of `terrain` both count, the shading finally attached, and the homepage's grass also gained light and dark patches. Then:

- The riding page's turf and green ground were darkened to match the depth of the blades
- Distant turf now turns into "coarser grass" rather than a flat green sheet, so individual blades can be seen in the distance too
- At the outer ring the blades only shorten down to the height of the turf and sink into it, so they don't pop up from the ground
- My idea: when riding you only look ahead, so the center of the blade area was pushed further forward (from 9 meters to 10.5 meters in front of the camera). I didn't push further, since too much would shorten even the grass beside the wheels

The side story: partway through, the write-up accidentally switched to English for a whole stretch, and was pulled back by my one line, "speak Chinese."

I rode it once more, and my conclusion: "If you look closely you can still see it, but it's not obvious anymore." Acceptable, call it done.

## Wrap-up

The lesson this time: some things are never found unless you really ride from start to finish. Next time you ride, keep an eye on the N at the top right, and on the grass ahead, which is now green all the way to the sea. 🚲🌱
