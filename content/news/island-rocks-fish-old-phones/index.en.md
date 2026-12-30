---
title: "Devlog: Rocks on the shore, fish in the river, and old phones can tour the island too"
date: 2026-12-29T12:40:00.000Z
summary: "A big clean-up after the alpine island: the straight walls by the sea got a stone texture, small fish and a koi moved into the river, the sunflower field grew longer, a trail leads to the museum, riding no longer freezes, and slow phones lower the graphics quality on their own."
translation: machine
---

After the mountain grew, the island was full of construction marks: straight walls by the sea, green patches on the beach, dark green under the buildings. This is the clean-up log, and a few fish moved in along the way.

## The straight walls by the sea are rock now

Where the walls came from: when the ground in front of the cave was raised, it only looked front to back, not left to right, so it built one 8.4 m platform across the whole island, which turned into a wall at the coast. The first version shaved it into a gentle slope, but the original drop looked better, so the drop stayed and the wall face became rock with a stone texture.

The stone texture caused one big mess: the rock walls were marked by a secret code in the vertex color, and the places on the mountain where moss and rock colors blend happened to match the code, so the whole mountain got covered in stone texture. A separate mark on the terrain brought the mountain back.

The sweeping didn't stop at the shore:

- The green patches on the east beach and at the river mouth are gone; the moss color at the foot of the mountain had bled all the way down onto the sand
- The dark green under three buildings was because grass height was capped at 8 m while their foundations sit at almost 10 m, so all the grass was planted underground. The cap is now 16 m
- Southwest of the arcade, a 2 m step between two foundations was too steep for grass and not tall enough to get rock automatically, so it got rock on its own
- The mismatched shades, snow spots and dirt-colored spikes above the cave are now one rock color; the dirt path in front of the mouth is gone and turned into grass

## There are fish in the river

A dozen or so small fish plus one golden-orange koi swim back and forth along the river. They're put together from a few spheres and cones, very simple bodies, but they get their own photo commentary all the same, in three languages.

The sunflower field also grew, from 16 m to 26 m long, and the scoring is split into "Sunflower field" and "Sunflowers by the house."

## You can walk to the museum now

The road is 3.9 m higher than the plaza, and walking straight down would be a slope of over 40%, more or less a slide, so the trail makes an S-bend at about 27% on average. The loop around the hall is 1.3 m wide and squeezes right between the cardboard box and the Sigiroll tower. Ride to the plaza, get off, and follow the trail across the road and around the museum.

## Riding no longer freezes

Riding to the foot of the mountain toward the Mimic, the whole screen would freeze. The road and slopes were fine; it was the rendering:

- Before taking off, the dragon plots its route, measuring the ground height with rays one cell at a time, and the terrain has 140,000 triangles, so each takeoff stalled for 1 to 3 seconds. Now the terrain is swept once into a height table: 40 ms the first time, almost nothing after that
- A light in the cave was only added after the Mimic loaded, and changing the number of lights meant recompiling 24 shaders. The light is now there from the start

## Old phones can visit too

There was no old phone to test on, but the island could go on a diet first: small grass, flowers and shrubs no longer cast shadows, desktop turf went from 12 layers to 8, and the sea grid is coarser. Triangles per frame in the homepage overview dropped from 3.24 million to 2.89 million.

On top of that, quality lowers itself: it doesn't guess the phone model, it just counts frames per second, and after two seconds under 25 it drops a level. There are three levels, lowering resolution, grass and shadows together. It only goes down, and the frame for a photo is still drawn at the original resolution, so photos don't blur. To try a level, add `?quality=0` to `3` to the address.

The two lowest levels first kept only 3 layers of turf, which showed the grass roots and made the whole meadow look darker, like it had just been trampled. The minimum is now 4.

![Riding page: original, level 1, level 3](/content/news/island-rocks-fish-old-phones/quality-levels.jpg)

## Not done yet

- Performance on real phones, especially old ones, hasn't been measured
- Trees you can't see are still drawn; they need to be cut into chunks

Next time you ride by the river, look down. The koi is easy to spot. 🐟
