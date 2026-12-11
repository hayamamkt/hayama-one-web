---
title: "Devlog: Sailing out to ride a bike at the foot of Mt. Fuji"
date: 2026-12-10T12:40:00.000Z
summary: "The little sailboat by the dock can finally sail: take it out to sea, draw an island, ride a loop along the road, snap postcards and race your friends. I also fixed a flickering dungeon entrance and a boat that kept flooding."
translation: machine
---

After posting this afternoon's devlog, I only meant to fix a few small things. Instead I kept going until evening, and the island now has a sea route: the little sailboat by the dock can take you out to sea.

But let me start with the small stuff.

## Warm-up: the top bar, entry buttons and the loading screen

**The top bar sticks.** Scrolling down in "Latest news" used to scroll the top navigation bar away. Now it sticks to the top, with a background about 70% opaque plus a layer of frosted-glass blur, so article cards faintly show through as they scroll past. The side story: the RSS subscribe box on the right used to stick to the top as well, and the new top bar covered it completely, so I had to move it down a bit. On phones the top bar has two rows and was a whopping 127px, too much screen to give up while sticky, so I tightened it to 99px.

**Click a building, and the entry button appears right under its name.** Before, after clicking a building you had to move your eyes to the card at the bottom left to go in, which was a bit roundabout. Now buttons like "Go play →" pop up right under the name label. Construction sites have nowhere to go, so they get no button. Along the way I fought with Angular's style encapsulation: the button's styles were written on the homepage side and couldn't reach the button component, so in the end the button had to carry its own styles.

**The slime is moving the island.** Before the 3D island on the homepage loaded, it used to flash a flat illustrated island and then suddenly swap to 3D, which felt abrupt. Now a full-screen cover shows while loading: a gritted-teeth "> <" slime bounces forward with speed lines and flying sweat behind it, with the caption "The slime is working hard to carry the island over…" and the download progress underneath. It's pure SVG plus CSS animation, visible the moment the page opens, with no need to wait for the 3D engine. To capture it, I had to deliberately hold back the island model for 6 seconds during testing, otherwise it vanished in a blink.

## Flickering again, and a boat full of water

This morning I fixed the signboard's z-fighting (two surfaces in the same spot, the graphics card can't tell which is in front, so it takes turns drawing them and it looks like flickering). This afternoon I found the dungeon entrance next to the hangar flickering too. The entrance is a black block serving as the hole, with a three-step staircase going down inside, and the top of the first step happened to be at the same height as the hole. Lifting the whole staircase by 0.03 fixed it. Same trick the second time around went more smoothly, and I learned the lesson: when two things overlap, never let their faces line up exactly.

The little sailboat by the dock looked like it had a puddle of seawater in the cabin. The cause: the boat has only a single hull layer and no bilge, so the big flat sea surface passes straight through the middle of the boat. The gunwales are only slightly above the water, the site also bobs the boat up and down and rocks it side to side, and the sea itself has waves, so the two add up and the water rises and falls inside the cabin. I lifted the whole boat a bit and added a wooden floor panel, and the cabin finally dried out.

When I was fixing this boat, I didn't know it would be going out to sea that night.

## Ride out to sea: take the sailboat to Fuji Island

I've always wanted to ride a bicycle on the island. My first idea was to cruise around the main island, but the main island is just too small, and you hit the end after a couple of pedal strokes. So the plan changed: take the sailboat from the dock out to a new island and ride there.

The first island is Mt. Fuji. At the real Hayama coast, on a clear day you can see Mt. Fuji across Sagami Bay, so this island had to be it.

Now when you click the sailboat on the homepage, the entry button says "Sail out." The little sailboat carries the bicycle in from the open sea, the fog slowly clears, and Mt. Fuji appears; once you land, the bike hops onto the dock and you hold the space bar (on a phone, hold the screen) to pedal. You slow down uphill and speed up downhill, and the bike leans into corners. Near a fork, signposts hang above the road for you to choose: Lakeside Road, Coast Road, or the Fifth Station mountain path. At night the headlight turns on.

At the summit there's a crater, with snow running down the gullies in streaks; the foot of the mountain is pine forest, with a dock, a red torii gate and a little village in the south, a five-story pagoda with cherry blossoms in the east, and a lake in the west.

What I'm proudest of is the rider's legs. They really pedal: every frame, the bend of the thigh and shin is computed from the crank angle using inverse kinematics. Inverse kinematics, in plain words, means "given where the foot has to be, work backwards to how the knee bends." When you stop pedaling, the crank stops too, like a real flywheel coasting.

There were plenty of pitfalls along the way:

- I ran the road network tests on the real island, and caught the descent from the Fifth Station being so steep it dropped 45 cm for every meter traveled. That's not a cruise, that's a cliff jump. I added a slope limit that squeezes down the height difference of each step.
- In a real test run, I rode for 400 seconds and never got back to the dock. It wasn't broken: if you don't choose at a junction, the default is the straightest path, and the straightest path at the southern junction keeps circling the mountain, so it just circled forever. To go home, you have to choose "back to the dock" yourself, which seems fair enough.

## Two more islands, one drawn at random each trip

One island isn't enough to feel like "sailing out," so I built two more:

- 🗼 **Lighthouse Cape**: a long island running east to west, with a beach, parasols and a small fishing village on the south shore, and a grassy plateau to the north that you climb up to, where the plateau drops in a clean cut to white cliffs on its north side. On the eastern cape stands a red-and-white lighthouse whose light rotates, and sheep graze on the meadow. Only when I shot the preview from the north did I realize the white cliffs plus a few sea stacks in the water look a bit like the coast of Dover in England.
- 🌻 **Sunflower Island**: on gently rolling hills, rows of sunflowers all face south toward the sea, with a red barn, hay bales, and a white windmill on the hilltop that keeps turning. In the first version the sunflowers looked like a handful of sesame seeds scattered from above; I planted them denser and made the flowers bigger before it looked like a flower field.

Now sailing out from the homepage draws one island at random, and it remembers where you went last time, so you never get the same island twice in a row. When you ride back to the dock, you can choose to sail home, ride another loop, or switch islands.

Two problems turned up in test rides. First, on phones you couldn't choose a fork: while one finger holds down to pedal and another taps the signpost, the browser treats it as a multi-touch gesture and doesn't send the click. I changed it so the moment a finger touches a signpost, it counts as chosen. Second, when parking, the rider still had both feet on the pedals, like a stunt performance. Now when you stop, the bike leans slightly and the right foot reaches down to the ground. The first time I wrote it, the lean was in the opposite direction from the outstretched foot, so the rider was falling left with the right foot bracing against thin air, which was very brave.

## The islands were too small, so I scaled them up

All three islands were built, but still too small. I want a loop to take three to five minutes, so I first wrote a simulation: pedal nonstop from the dock, choose forks along a fixed route, and see how many seconds it takes to get back. The result: under a minute.

So I scaled the horizontal size of all three islands up several times (Fuji Island about 4.4 times) and the height only slightly, otherwise Mt. Fuji would be too steep to climb. I added a few more bends to the roads, and Fuji Island also got a coast road in the southeast. The cruising speed went from about 31 km/h down to 24, which is more like a relaxed ride.

Once the islands got big, there had to be many more trees and flowers or they'd look bare; Fuji's sea of trees alone has 3,600 trees. Storing them one by one would blow up the model file, so I switched to "one template, scattered into many copies," which lets the graphics card draw them all in one go. This trick is called GPU instancing.

After scaling up, I ran the simulation again: the main route with nonstop pedaling takes a bit over three minutes, a detour up to the Fifth Station takes three and a half minutes or more, and taking shortcuts takes a little over two. Stopping along the way to enjoy the scenery lands right in the three-to-five-minute range.

The side story: after the islands got bigger, patches of sand color appeared in low-lying inland spots, like an oasis in the desert in reverse. It turned out the ground color only looked at height, and anything low enough got painted as sand. Now only the ring along the coast becomes beach.

## Postcards and the travel journal

Each island has a few photo spots: on Fuji Island, the red torii gate, the five-story pagoda, the torii in the lake and the Fifth Station; on Lighthouse Cape, the lighthouse, the white cliffs and the fishing village; on Sunflower Island, the windmill, the flower field and the red barn. Ten postcards in all across the three islands.

When you ride up to a photo spot, the screen flashes white and a little postcard pops up at the bottom left: "Click! Got a postcard." The postcard has a photo, a stamp, a postmark, the place, the island name and the date.

At first I wanted the postcards to be mailed back to the mailbox at Hayama's Room, but on second thought that's weird: why would a postcard you took while riding be sent to my house? So I changed it so postcards go into your own travel journal. The postcards live only in your own browser and are never uploaded. There's a 📔 button at the top right of the homepage and the riding page, and opening it shows the journal: one page per island, with question marks for photos not taken yet and even the names of unvisited islands shown as question marks. You can also open a card and send it to a friend.

The most time-consuming part was the camera angles. At first I placed the cameras for all ten spots with the same formula, and half the shots were unusable: for the Fifth Station, the camera sat right inside the hut; the torii in the lake was blocked by a cherry tree, and from the side only one pillar showed. In the end I had to adjust them one by one. The white cliffs were the hardest: you can't see the cliffs from the trail, and you can't see the bicycle from the sea. In the end I made the trail bend to the cliff edge in the middle as a viewpoint, then shot from the sea with a telephoto lens at the bike riding along the clifftop.

Then there are the stamps. The stamp's perforated edge is made by cutting out small round holes, and it cut through the photo underneath too, so after saving as JPEG the holes turned into black dots and the stamp looked moth-eaten. Now the stamp is first drawn on a separate small canvas, the holes are cut there, and then it's pasted on.

## Time trial

With forks, there are two ways to ride: take the long way for the scenery, or take shortcuts to chase a time. So I added a stopwatch.

It runs from the moment the bike starts moving until you park back at the dock. Beating your record shows "🏆 New record!", and each island's best time is saved in your own browser. Back at the dock you can also "send a challenge to a friend": the friend opens the link and heads straight to the same island, and the departure screen says "A friend sent a challenge: ride a loop faster than 2:16.0," and when they get back to the dock it tells them whether they won or by how many seconds they missed.

The timing uses the scene's own time, not the wall clock. On a laggy device the bike moves slowly and less time is counted, which is fairer to people with slower phones. This was easiest to see in testing: the cloud test machine has no graphics card and the frame rate was terrible, so it actually took 338 seconds to finish, while the stopwatch said 2:16.0.

The first record saved to the browser was 135.99999999999656 seconds. Very precise, but unnecessary. Now it's saved only to 0.1 seconds.

## Finally: the sailboat really sails away

At first, pressing "Sail out" just switched pages, which lacked the feeling of "boarding and departing." Now after you press it, the labels and buttons on screen fade first, the sailboat turns away from the dock, slowly speeds up toward open sea, and the camera follows, looking toward the sea. After about three seconds, once the boat is far away, it switches to the riding page, picking up the voyage opening. Press Back to the homepage and the boat is already parked at the dock like a good boy.

The riding page has music now too. The player moved out of the homepage and became one shared by the whole site, so if you sail out with the music on, the song doesn't cut off when the page changes, and keeps playing once you arrive on the island. A three-minute cruise no longer has to be in total silence.

This animation had a side story too: the first version had the homepage directly tell the 3D island to "start the boat," and that pulled the entire three.js bundle into the file the homepage downloads on first load, which went over the 1 MB limit and the build failed outright. I changed it to send only a "we're about to depart" signal, and the 3D part loads later when needed, as before.

## Wrap-up

This morning I was still fixing a signboard on the island, and by evening you can take a boat to three islands to ride, snap postcards and send challenges to friends. Today the island grew by several sizes, and the sea got wider. Next time you sail out, who knows which island you'll draw. ⛵🚲
