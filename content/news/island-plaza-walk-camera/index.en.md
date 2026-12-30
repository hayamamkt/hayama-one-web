---
title: "Devlog: The plaza path is paved, walking no longer snags, and the camera stays above ground"
date: 2026-12-30T12:40:00.000Z
summary: "The stone walkway at the dice plaza was relaid; on foot you now slide along edges instead of stopping, you can turn the camera yourself, and phones get a joystick; getting stuck after getting off the bike and feet sinking into the stones are fixed too."
translation: machine
---

The whole day was about one thing: letting people walk around the island properly. The path has to be flat, feet have to reach the ground, and the camera shouldn't go sightseeing underground.

## The plaza walkway, relaid

Riding past the dice plaza, the walkway looked unfinished, as if it were broken in two. It was one straight flat slab leaning from the road down to the plaza, but the ground there is an S shape, flat then steep then flat, so the lower half of the slab hung in the air and the upper half was buried. The sand-colored path painted on the ground next to it was also off by a few degrees, leaving a dark green patch with no grass.

Now the ground is first shaped into an even slope and the stones are laid against it, with the same stone texture as the bike road and the plaza's terracotta trim on both sides. Grass was filled in up to the road, and the road's edge line has a gap at the junction.

The first version still had a 19 cm step up to the plaza. After raising it, soil poked through the gaps between the stones, because terrain cells are 60 cm and the triangles cut through them. Lowering the soil a little below the stones finally cleaned it up.

![Left: before, right: after](/content/news/island-plaza-walk-camera/plaza-walk.jpg)

## Walking no longer snags

Walking from the plaza to the Works Museum, you kept stopping. The walkable strip was under two meters wide with invisible walls beside it; walking out at an angle only tried sliding due east-west or north-south, and since the path runs diagonally, neither worked and you got stuck. Pushing 60 degrees sideways at every point along the way, in the worst case you stood still 30% of the time.

Now you slide along the edge and only stop when you hit something head-on. The walkable area is 1 m wider on each side, so you can step on the grass; walls and tree trunks now really block you.

## The camera stays above ground, and you can turn it

Going downhill from the museum, the camera got buried in the soil. When dodging obstacles it only looked at buildings, trunks and the dice tower, never the terrain. Now it orbits around you and stays where you leave it; if there's a slope behind, it rises first, and only moves closer if rising doesn't help.

- Computer: WASD or arrow keys to walk, hold and drag the mouse to turn the view, scroll to zoom
- Phone: joystick at the lower left to walk, swipe the screen to turn, pinch to zoom
- Forward follows the camera

A stutter got fixed along the way: next to the museum, the camera's building check swept the whole model, up to 34 ms in a single frame. Terrain and buildings are now sorted into 1 m cells and only the nearby ones are checked.

## Stuck after getting off, feet sinking into stones

You can get off the bike within 4 m of the parking spot, but the walkable area was only 2.6 m. Park in between and you'd get off standing outside it, unable to move in any direction. Now the area beside the bike counts as walkable, and if you do end up somewhere wrong, you walk out toward the spot.

Feet sank because walking height came from the center line of the walkway, while the stones at the junction tilt with the road, differing by up to 40 cm, enough to swallow both feet. Feet now stand on the ground you can see. The junction was also relaid, with rounded corners meeting the white line.

![Left: the old junction, right: relaid](/content/news/island-plaza-walk-camera/plaza-curb.jpg)

## Not done yet

- The new walking and camera haven't been tried on a real phone

Next time you pass the plaza, hop off and take a few steps. Your shoes won't disappear this time. 👟
