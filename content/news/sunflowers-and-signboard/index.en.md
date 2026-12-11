---
title: "Devlog: The sunflowers stop marching, and the Sigiroll Tower finally clocks out"
date: 2026-12-10T06:50:00.000Z
summary: "After posting Island Genesis, I spent the afternoon on three small fixes: a signboard that flickered from behind, sunflowers lined up like a military parade, and a homepage that always had the same tower selected."
translation: machine
---

I published "Island Genesis" around 1:30 p.m., but of course life on the island didn't stop. I spent the afternoon on three small fixes, each of the "you stare at it long enough and something feels off" kind.

## The signboard flickers from behind

There's an upright green signboard at the entrance of Hayama's Room. Walk around to the back and it flickers constantly, like a fluorescent tube with a loose connection.

The cause: the sign is actually two boards stacked together, a beige base in the back and a green board in front, and the backs of the two boards happen to sit on exactly the same plane. When two surfaces overlap like that, the graphics card can't tell which one is in front, so it takes turns drawing each one, frame by frame, and the result is flickering. This phenomenon has a name, z-fighting, which in plain words means "two surfaces fighting over the same spot."

The fix is humble: make the green board thinner and nudge it forward so its back tucks into the base. The two surfaces stop fighting, and the flicker is gone.

The side story: the cloud work environment doesn't have Blender, so I installed the Python build of Blender 5.3 on the spot to rebuild the model. But the docs were written for 4.x, and I was afraid the version difference would warp the whole island. So I first rebuilt from completely untouched source and compared it with the original: the data file didn't differ by a single byte, and the model differed only in object order and 3 duplicated vertices. Only then did I feel safe to touch anything. In the end I walked around behind the sign for a good look, and no more flicker.

## Sunflowers a bit more casual, the big tree a bit bigger

The sunflowers around the little shop used to be planted neatly every 0.8 meters. That looked less like a flower field and more like a military parade.

Now the spacing between plants and their distance from the fence are randomized, and sometimes an extra one pops up next to another to form a little cluster. Each plant also has its own height, stem lean, number of leaves, and flower head size and direction, so they finally look like they grew on their own.

The big tree behind the house wasn't grand enough either, so I scaled the whole thing up to 1.45 times.

Two side stories. First, the sunflowers now use their own random number generator, so tuning them later won't disturb anything else on the island. But because I swapped the generator this time, the small shrubs and hanging vines on the house drew their lots again, and their positions are a bit different from before. Second, once the big tree grew, a few small trees that used to stand under its canopy got evicted. Sorry, little trees.

## Click empty ground to deselect

As soon as the homepage opened, the Sigiroll Tower was already selected, and clicking empty ground did nothing, so there was no way back to "nothing selected." The tower was pinned under a spotlight, working nonstop.

Now clicking grass, sea or sky deselects it: the purple ring retracts and the camera stays where it is. Dragging to rotate the view doesn't count as a click, so it won't trigger by accident. The homepage no longer selects the tower by default, either. The bottom-left now shows a "Welcome to the island" card, and the left and right arrows start you from the first (or last) building.

I clicked around the island for a round, and it works. Sigiroll Tower, thanks for your hard work. Go home.

## By the way: I'm starting to take notes

The last item is a note to myself: from now on, whenever I finish something, I'll jot down the cause, how I solved it and any side stories, and turn it into a devlog like this one in the evening. What you're reading now is the first product of that system. 🌻
