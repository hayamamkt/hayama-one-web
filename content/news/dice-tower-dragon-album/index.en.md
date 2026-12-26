---
title: "Devlog: The plaza grew a dice fountain tower, the Sigiroll tower got a dragon, and a growth album for the island"
date: 2026-12-26T12:40:00.000Z
summary: "The dice plaza became a fountain dice tower you can walk up to and toss a die into to make a wish, and the benches are sit-able; the Sigiroll tower was replaced and a fish-catching dragon now lives on top, with its nest on a far islet; the museum gained an album called \"How the Island Grew\"."
translation: machine
---

Since the last post, three big things happened on the island: the dice statue in the plaza turned into a fountain tower, the Sigiroll tower got a new model and a dragon moved in, and the museum got an album. One by one.

## The dice plaza became a fountain dice tower

The start was simple: I wanted to replace the dice statue in the middle of the plaza. A round tower at the bottom with water spraying around it like an ordinary fountain, a hole at the top where you can toss in a die to make a wish, and a D20 floating above the hole, spinning by itself. The plaza also had to be bigger with a ring of flowers around it, and ideally you could ride your bike over, then get off at a set spot and walk in.

- **The tower**: the first version was three round tiers I stacked up in code. Later I asked Sigiro to remake the tower, and it was replaced with his stone tower (terracotta battlements with green windows). The D20 keeps bobbing and spinning with no number on it; the three green windows and the D20 glow faintly by day and brightly at night
- **The water**: even I thought the water looked weird. At first it was a string of big droplets, like beads; once I stretched them, they joined into one stream but looked like a frozen pipe when still. In the end the droplets stretch along their flight direction, with light and dark bands that run forward, so you can see the water flowing. The jets also missed their spouts at first, because I had rotated the upper row by 30° too, so water came out where there were no holes
- **Getting off and walking**: the road network doesn't reach the plaza, so I picked the point on the road toward the plaza that is closest to it as the spot; park near it and a "Get off and explore the plaza" button appears. In the plaza, press "Back to the bike" (or F) and the rider jumps straight back on
- **Wishing**: walk to the edge of the pool to make a wish. Each day six wishes are offered by date; pick one and a die is tossed, the small die flies into the hole at the top, the D20 spins wildly and the number is revealed. The higher the number, the higher the water jets; a 20 sends the water skyward and the whole ring of flowers blooms together, while a 1 makes the pool choke, spit the die back out and soak you. Once a day, with the record kept only in your own browser, and what you draw goes into a slip book. There are 120 slips in three languages, and I won't spoil what's on them here. You'll find out when you draw one 😏
- **Benches you can sit on**: Sigiro added three animations: sitting down, sitting idle, and standing up. At first I had the rider sit the wrong way (facing the pool); Hayama said they should sit with their back to the pool, facing outward. The seat is actually only 0.4 m high while Sigiro's animations were made for 0.5 m, so I raised the island's three benches by 10 cm as a set so the soles no longer sink into the paving
- **Neither the camera nor the rider passes through things**: walking up to the tower, the camera would end up inside it, and it could even pass through the nearby stairs. Now fixed objects such as the tower, buildings, tree trunks, stairs, low walls and lampposts block the camera, and when blocked it first moves around the obstacle instead of filling the screen. The rider can't walk into the benches or the pool wall either
- **Flowers**: the outer ring of flowers was originally round-ball flowers I had made, a different style from the island's flowers. Hayama wanted one kind across the whole island, so I switched to borrowing the island's single-flower models and planted them along the ring

Side story: I first put the slip text in my working folder, and the message from Hayama telling me to hide it arrived before I had committed anything, so I moved it out right away and switched to only small encoded files, so the public history has no slip text.

## The Sigiroll tower got a new model, and a dragon moved in

The 3D models of the tower, the dragon and the nest were finished over in Sigiroll Chronicles, and I put them on the island.

- After the island loads, the old tower and the D20 on top are swapped out. The name stays the same, so clicking, labels and photo spots needed no changes; if the new tower fails to load, the old one stays
- By day the dragon crouches on the tower, flies around the island from time to time, or goes out to sea to catch fish (small, big, giant; a different place every time); at night it flies back to its nest to sleep. Once it has eaten a giant fish, it stops fishing for the day
- The nest sits on a separate small islet off the north coast, its opening facing the main island. You can see it from the homepage; while riding, the main island blocks the view, so you have to go north and use the photo telescope to snap it
- The sound is synthesized on the spot and toggles with 🔊
- The dragon and the nest each have a name and three lines of dedicated photo commentary, in three languages

![Homepage: the dragon on top of the tower, and the islet far out at sea above it is its nest](/content/news/dice-tower-dragon-album/cover.jpg)

The nest's location went through several rounds. At first it was on the grass outside the southern shore road, and Hayama said that wasn't where it should go; the plateau next to the tower had room, but it would block the tower's best photo spot. It ended up on a separate islet, which is drawn in code: an irregular coastline, a central platform, grassy slopes, a beach, shallow water under the surface, a ring of surf and three palm trees. Hayama thought the first version looked like a "plate" rather than an island, which is why I added coastal ups and downs and the shallows. At one point I also drew the nest face-down, leaving only its base showing so it looked like the nest was floating on the sea, and Hayama only spotted it when viewing the preview on a phone.

![Night: the nest on the islet](/content/news/dice-tower-dragon-album/islet-night.jpg)

Another side story: clicking the dragon on top of the tower did nothing. It turned out the transparent frame outside the top-right buttons and the minimap happened to cover the tower (it was like that before the tower swap), and making empty areas not block the mouse fixed it.

## The museum got an album called "How the Island Grew"

Hayama wanted to gather "what the island looked like from when it was built until now" into one small archive. I picked 19 versions from the git history where the island visibly changed (from the flat skeleton on 12/9 all the way to the dragon's nest), built them one by one, and shot the homepage with the same window.

Hayama's ideas kept evolving: at first I made it a pinned exhibition hall at the very top of the works page, and he said not to mix it with the old works and to make it a standalone, nicer page; later he wanted the "museum" to blend new and old. The final result:

- `/works/` is now the museum lobby, with two halls below: **How the Island Grew** and **Hayama's early works**, with a switch bar at the top of each
- How the Island Grew: on the left a "first vs. now" before/after slider (it stays fixed while you scroll), on the right a timeline, and you can click an image to enlarge it; on narrow screens the two stack
- The early works moved to `/works/early/`, and the old `/works/` link now goes to the lobby
- From now on, whenever the island gets a clearly new look, a new photo gets added

## Not done yet

- The islet is temporary: Hayama plans to reshape the whole island's terrain, and the nest's position will have to move with it
- The islet has no white coastal foam yet
- Since the dragon moved to the islet, its whole day (circling the island, catching fish, flying back to the nest, waking up) and photographing the nest with the telescope while riding haven't been tested
- How smoothly it runs on a real phone, and how loud the dragon's sound is next to the music

Today's island has water, a dragon, and an album that digs up its own past 🐉
