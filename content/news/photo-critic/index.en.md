---
title: "Devlog: The computer grades your photos with a sharp tongue, and the treasure chest bites"
date: 2026-12-13T12:40:00.000Z
summary: "The riding photo mode got a complete rework: stop anywhere and shoot freely, the computer scores your photo with a snarky comment, and good ones get pasted into a photo book. Slimes appeared on the island, the chest in the cave bites, clouds drifted into the sky, and the night sea finally has just one moon."
translation: machine
---

In the last installment, taking photos while riding meant "ride to a photo spot, stop, press the shutter," and everyone's photos came out the same. For the past two days I tore it all down and rebuilt it: stop wherever you like and shoot, and afterward the computer gives a score and throws in a snide remark.

## Stop, and shoot freely

Now while strolling the island, as soon as the bike stops, a 📷 pops up on screen. Press it and the camera flies to the rider's eyes: the rider is holding the camera, so they never appear in the shot. You can drag to turn your head, look up and down, and zoom in and out, but you can't move; if you want to ride on, it first asks "Finish taking photos?" Being forced to stop when you reached a photo spot used to be a thing, and that's gone too.

Later I added portrait shots (2:3), which suit the Sigiroll Tower and the arcade better. I used to think a portrait shot could fit the whole tower in, but after trying it I figured it out: the vertical field of view doesn't change, a portrait shot just crops the left and right, so the tower doesn't suddenly fit entirely, it just looks bigger and taller in the photo.

## The computer is a judge, and a nasty one

There were several ways to do the scoring: look at the composition, analyze the pixels, or throw the photo at an AI. I chose "composition score plus a snarky comment."

Photos aren't uploaded, because the 3D scene already knows what's in the frame. A subject sitting on a rule-of-thirds point earns the most bonus, getting the entire building in the frame adds "full view," and a slime crashing the shot adds points too. After you shoot, a score card pops up on the left: the score, stars, the subject, every bonus and penalty, and a comment. Each situation has three comments, and the same photo always gets the same one, so you can't keep retaking it to draw lots.

The first photo in testing was of a very pretty cherry tree. It scored 15, with the comment: "Very atmospheric, but I can't tell what you were shooting." A cherry tree isn't a landmark, and the computer doesn't accept it.

Every landmark also hides a "best photo spot." It isn't marked on screen, it just makes you feel "this place looks especially good to shoot," and gets you 10 extra points. I let the computer find those spots itself: it stops at intervals along the road, turns in a few directions, tries a few distances, and scores each landmark. The first version took 7 minutes for a single landmark. The result was interesting: the Sigiroll Tower's original parking spot scored only 40 (too big to fit), and the best position was actually on the plaza road 36 meters away. To let people capture the full view, I moved the tree blocking the way in front of the hangar, and while at it built a runway, with a center line, zebra crossing, runway lights and a windsock.

Landmarks kept piling up: the scarecrow got its own little path, shooting the construction lot adds "sneak peek at the construction site," and the notice board adds "stopped to read the notice." Later I shot the little sailboat at the dock and the comment was about street lamps, so the sailboat, bicycle, sunflowers and dock each got their own comments too. When there's no subject, it comments on whatever is in the photo: forest, flowers, street lamps, sea, clouds, grass, three lines each.

## What's actually in the photo: count the cells

At first the scoring was a guess: project each thing's outline onto the photo as a box, then fire a few rays to see if anything blocked it. Guess for long enough and you guess wrong:

- Shooting a slime, the score card said "subject cut off," but the slime in the photo was clearly whole. A slime is round while its bounding box is square; turn it and the box is a size bigger than the body itself, so its corners went out of frame first.
- Shooting the Sigiroll Tower in portrait, the card said the subject was "the construction lot, with a piece cut off," but the lot wasn't in the photo at all. When standing right at the side of a building, some of its points go behind the camera and get counted as a huge subject stuck to your face.

After several fixes, I simply switched approaches: when the shutter is pressed, the frame is drawn again at a very small resolution (120×80 cells), each thing is painted in a color that stands for it, and then I count how many cells each color takes up. Drawing an extra ring outside the photo tells how much has gone out of frame; drawing each thing alone and comparing with the full scene tells how much is blocked. Round, long or slanted, everything is counted as it is actually drawn, and all the rules I'd patched in for special cases are no longer needed.

When I saved this "color map" and looked at it next to the photo, at first glance I thought the two didn't match and got a fright. In fact I'd forgotten that the outer ring is outside the photo, and against the white frame it lined up perfectly.

While at it, I set a rule: from now on, any new thing added in Blender is recognized by the site when photographed, as long as it's named according to the rules. If there's no dedicated comment for it yet, the score card says "unrecognized object," with the comment: "What is this? It looks important, so shoot first, ask later."

## The photo book

The old travel journal became a photo book, one book per island. Photos you've taken go into the film tray first, you pick the ones you want and paste them in yourself, and bad ones get thrown away. Pasted photos can be switched to landscape, square or portrait, and can be enlarged, moved and rotated, using a crop, so the original isn't touched. The postcards you collected earlier were moved in too, so they won't disappear.

After pasting a dozen or so photos I found the whole book scrolled away along with the bookshelf and the film tray, so I changed it to keep the top and bottom fixed and scroll only the pages in the middle. Each book has a limit too: 20 pages and 40 photos, otherwise someone would surely keep stuffing it nonstop. (There is more to photograph on the island now, so the book has since grown thicker.) Tap a photo in the film tray to spread it open and see its score from back then.

## Island residents: slimes and the Mimic

There are slimes on the riding islands now. They pop up out of the ground by the roadside, hop around nearby for about half a minute, then shrink back underground and move somewhere else. When you take a photo, nearby slimes turn to look at the camera and hop happier. The first time, I turned all the way around and saw nothing, and thought the slimes hadn't come out; when I looked, three of the four were strolling elsewhere, and the nearest one was hiding behind a pine tree looking at the camera.

I also prepared a "slime outbreak": 18 pop up on the island at once, and a slime in a photo then gets a red "Rare" stamp. When does it happen? That's a secret for now, consider it a surprise for everyone. If you feel there are especially many slimes while riding, remember to take out your camera.

The home island's treasure chest has been hidden in a cave, and you can't see it from the homepage no matter how you rotate or zoom. When you ride over to photograph it, the chest suddenly pounces at you. It's actually a Mimic, with a model exported from Sigiroll Chronicles. It waits until it has pounced to the cave mouth and its mouth is open widest before the shot, accompanied by a low growl, then snaps three times.

To make sure the chest really can't be seen from the homepage, I wrote a test that sweeps every position the homepage camera can reach and fires rays at the chest. In the first version, from a certain lowest angle, you could see a small flag stuck beside the chest, so I had to push the cave mouth lower and the chest further in. After switching to the real model, the first photo scored 15 with "nothing captured": I'd pushed the chest in too deep, and at the moment of the shutter the Mimic was still inside the cave. I changed it so it leaps all the way out past the cave mouth, and the photo got 100. One shot along the way got 98, with the comment: "What you caught wasn't treasure, it was teeth."

## Clouds in the sky, a moon over the sea

After looking at the island I felt the sky was too empty, so I added clouds. Each cloud is a few low-polygon spheres squeezed together with the bottom cut flat, in the same art style as the island, slowly circling the island in about 25 minutes. In the first version the clouds were placed too high, and their shadow landed right on the beach next to Hayama's Room; at night the clouds were so dark they looked like bruises. I lowered them, pushed them outward and brightened them at night, and then they looked right.

I redid the sea too. Comparing with someone else's mini island, theirs had a deep sea with sparkles, while our open sea was one flat blue like a sheet of colored paper; at night it was even worse, a nearly black navy that looked more like outer space. Now the open sea gets deeper the farther out you go, with strokes of glimmer slowly lighting up and fading. The first version's glimmer was too dense and the whole sea looked like it was snowing, so I thinned it out.

At night I added a strip of moonlight, and then found a problem: the light casting the shadows was at the front left of the island, while the moonlight on the sea assumed the moon was behind the island, which meant two moons hung in the sky. I moved that light to the moon's direction, and the shadows and the moonlight on the sea finally lined up.

## Wrap-up

After two days, riding went from "check in at spots" to "stop anywhere, shoot anything, get criticized by the computer." Next time before taking a photo, remember to look for the best photo spot first, or the comment might not be very nice. 📷🦷
