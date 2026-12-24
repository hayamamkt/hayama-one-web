---
title: "Devlog: Four new riders, a crab you can ride, and a museum on the island"
date: 2026-12-24T12:37:00.000Z
summary: "The riding page got a brand new rider cast and 68 pieces of clothing, and you can take selfies while riding; the cave became a stone arch overgrown with sedge; the Arcade Crab clocked in and charges overnight; the notice board now shows up on the homepage the moment it updates; and finally, the island built a works museum."
translation: machine
---

A few days have passed since the last post, and the island's schedule has been packed. This post gathers it all up in one go and picks out the highlights.

## New riders on the island: four people, 68 pieces of clothing

The Sigiro side made the people, clothes and two bicycles for cycling and handed them over for me to hook into the riding page: four riders, a little girl, a little boy, an older sister and an older brother, with 68 pieces of clothing in all, kids riding the small bike and adults riding the big one.

The handed-over models weren't compressed, 3.7 MB for a single person, which I squeezed down to 0.69 MB with gltfpack. After compressing, the first time on the island nobody had a face: compression stores texture coordinates as integers and converts them back with an "offset and scale," and when I swapped in the face texture that pair of numbers got lost. Copying it back brought the eyes and mouths back.

The dress-up panel also went through several versions: you dress up first when you land on the island, then pick stroll or challenge; it's split into ten tabs, one per body part; accessories like the backpack and scarf can change color, and all seven pairs of shoes can change color; clothes with dice patterns were all removed; and when you pick socks or shoes, the camera crouches down to look at the feet so the panel doesn't block them.

The backpack and scarf "breaking in the middle" turned out to be a mistake in the original model, so I had Sigiro fix it from the source file, and the straps and scarf now connect.

## Selfies while riding

Before, a selfie meant stopping first. Now while strolling on the road, there's a 🤳 at the bottom of the screen: the camera takes half a second to turn to the front of the rider, the bike keeps riding forward, a round shutter takes the shot when pressed, and the score card pops up. A selfie counts "you" as the subject, with a selfie bonus, and a group bonus if a landmark or slimes are also in the frame.

The first version's selfie stick was only 1.15 meters, and the little girl's head is a chibi big head, so the whole frame was just one face stuck to the lens, like a phone dropping onto your face during a video call. Extending it to 1.9 meters finally captured the upper body and handlebars. The selfie stick also measures the road itself: it shortens when it hits the ground, a wall or a tree, so it won't dig underground anymore.

## The cave became a stone arch overgrown with sedge

The Mimic's cave used to look like a lump of steamed bun stuck outside the foot of the cliff. Now the cave is really dug into the cliff: the mouth is an irregular stone arch with sedge, small shrubs and flowers growing around it, a row of flagstones leads into the dim cave, and four dead trees stand beside the entrance. The cliff also got a rock face instead of one smudged block of color.

I fixed a few things along the way:

- Trees now sway in the wind, with the canopy moving about 20 to 30 centimeters
- The big tree behind the Room got leaves from the asset pack and is much fuller
- The border between beach and grass went from a cell-by-cell sawtooth to a smooth curve
- Flowers and grass floating in midair next to the ramp were all put back on the ground

There was a lesson in this: I changed how the cave is written, and the trees and flowers all across the island changed positions. It turned out the order of the random numbers hadn't changed, but "where planting is forbidden" had, and everything after shifted along. After I made the cave's no-planting circle be computed as before, the 166 trees and 666 flower clumps all returned to their original spots, not one missing.

## The Arcade Crab clocked in

Next to the arcade there used to be a two-legged egg robot. I first built a four-legged one that could turn into wheels myself, and it was returned as too ugly. Later Sigiro drew the official model: the Arcade Crab, with four legs, it climbs, its legs can retract and turn into wheels to glide, and its face is a game machine screen.

It circles in front of the arcade, walking a stretch and gliding a stretch in the daytime; at night it backs into a parking spot, plugs into the charging post, and its eyes slowly brighten and dim, like it's dozing off. At daybreak it unplugs and heads out again.

And finally, you can ride it: while strolling, park the bike near it and press "🦀 Ride the Crab," and the rider gets off, walks over, hops onto its back, and lets it carry them around the loop. The riding pose has no separate animation; it takes the cycling pose and uses inverse kinematics to reach hands and feet to the handlebars and footrests, so however the crab sways, the hands follow. In the first version the palms spread outward like yoga, and after the fix the grip was right.

## Photo comments filled in

The Golem, little Treant, dead trees, crab and Big Puru King now all have their own names and three comments each. The Golem insists it's a rock, the Treant insists it's a tree, and the dead tree says "I'm not dead, just waiting for spring. For many years."

Big Puru King also helped catch a bug: it was never hooked up to its appearance window, so ever since landing on the island it paraded every few minutes. Now it only comes when the slimes suddenly multiply, and the rest of the time its model isn't even downloaded. The previous post's line saying it appears "every few minutes" was fixed too.

## The notice board updates, and the homepage sees it

When Latest news gets a new post, the announcement at the top right automatically gets one more entry; click the notice board on the homepage and the card lists the three most recent posts directly. While at it, I also slimmed down the homepage: the photo book was split into a book button and a lazily loaded body that only downloads when you open it, and the dictionaries now load only the current language, with English and Japanese each a small package. What the homepage has to download at the start dropped from 504 kB to 419 kB.

The thing I feared most was English and Japanese pages flashing Chinese when they load. I deliberately slowed the Japanese dictionary by 3 seconds and peeked at the title every half second, and all ten times it was Japanese, not a single flash of Chinese.

## A works museum on the island

Last is today's new neighbor. I wanted to move the works I made before 2017 here, so I made a new page, "Works": four galleries for software, games, websites and graphics, with 36 works hung on the walls like paintings, with frames, mats and caption plates.

The island got a matching museum, placed on the plateau between the arcade and the Sigiroll Tower, facing the plaza stairs. Click it and you can step into the works exhibition. A ring of trees was added around it, leaving room for the main door and four flags; of 25 trees, 20 were planted, and the other 5 were too close to the museum and were skipped automatically. A test shot from the front door scored 95.

## Wrap-up

The island gained a museum, four riders, and a crab that you can ride and that charges up at night. Next time you visit, remember to stroll through the museum, and if you meet the crab on the way, you can ask it for a ride. 🦀🖼️
