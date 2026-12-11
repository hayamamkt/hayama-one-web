---
title: "Devlog: The island grows fourfold, and the bike rides back to its own front door"
date: 2026-12-11T12:40:00.000Z
summary: "The bike is fixed, stars are scattered along the road, and everything now makes jingling sounds; the home island grew fourfold so you can get comfortable riding at your own doorstep before sailing out. I also nearly swapped in a VRoid rider, then backed out."
translation: machine
---

After posting last night's sail-out-and-ride devlog, I rode a few more loops myself, and problems popped up one by one. Fixing them, I ended up scaling the homepage island up fourfold too.

## First, fix the bike

On a test ride the rider looked off: from the front you couldn't see the handlebars, the hands were in a strange place, and the feet were a bit pigeon-toed. The road surface also had broken patches in some spots, and some roads simply weren't connected.

To see clearly, I first built a "bicycle photo studio": I put the site's real bicycle on a test page and shot it from the front, the side and a chase angle. One shot solved the case: the rider's hands were stopped in midair 24 cm in front of the handlebars, and the handlebars were thin, black and hiding under the arms. Our rider had been grabbing at air the whole time. The feet had an equally absurd problem: both foot positions were hard-coded to the center line of the frame, so the two feet fought over the same spot, which is why they were pigeon-toed, while the real pedals spun idly on both sides. Now the handlebars are silver and moved to where the hands are, and each foot steps on its own side.

For the road surface, I cast rays down from above and swept along every road to see where the first thing hit wasn't the road. That caught three kinds of problems: the planks at the root of the dock were buried by the beach; junctions were several roads' square ends just stacked on each other, leaving a corner missing; and on Fuji Island two spots on the Fifth Station trail were pushed up and poked through by the terrain from the side. I dug the sand down under the dock, laid a round patch of road at every junction and widened the flattened area at the road edges, and the roads finally connected.

## Costumes, framing, and stars on the road

**Costumes.** Since we're taking postcards, it should look good. There's a new costume button at the top right, and you can change the colors of the hat, top, pants, shoes and bike. While making the hat I found that the original rider had always worn a helmet and never had hair; when I tried a straw hat, there was a bald head underneath, so I hurriedly added hair. The first version of the straw hat floated above the head like a flying saucer.

**See the scenery before the shot.** Before, at the exact frame you rode up to a photo spot, the view secretly switched to the postcard camera and took the picture, so the rider only ever saw their own back and had no idea what was captured. Now as you near a photo spot the bike slows to a stop on its own, the camera flies to the postcard angle, and a viewfinder frame appears on screen, so you can look properly before pressing the shutter. The side story: after the first test shot, the bike kept charging forward by itself. The "release" of the space bar during framing had been swallowed by photo mode, so the scene thought the foot was still on the pedal.

**The time trial became star-eating.** Comparing loop times was a bit dull, so I changed it to stars scattered along the road: whoever eats all the stars in the shortest time wins. There's a star about every 55 meters, 26 on Fuji Island, and they're placed in the same spots every time, so racing a friend is fair. The signposts at forks show how many stars remain on each road, so which roads to take and in what order is up to your own planning. I worried some stars might be unreachable, since you can't U-turn at a junction, so I wrote a test that expands every rideable route from the dock and confirms every segment can be ridden.

Also, after pressing "Sail out" on the homepage, the little sailboat rammed into the dock while turning. It turned out the boat was turning in place, with only 30-odd centimeters between the hull and the planks, so turning swept into the dock. Now it first goes straight out, then curves toward open sea.

## Ding, ding, ding: sound!

The riding page has background music, but eating stars, taking photos and jumping ashore were all dead silent, which lacked a bit of game feel.

All the sound effects are synthesized in the browser on the spot, with not a single audio file to download. Eating a star goes "ding," each one higher than the last, climbing a pentatonic scale; eating them all plays a little trumpet fanfare of Do Mi Sol Do, and breaking a record scatters a handful of sparkles. Jumping ashore rings the bike bell, the shutter goes "click," and a postcard slipping into the journal goes "whoosh" like paper.

Browsers don't let sound play until the user has clicked the screen, and phones are stricter: a finger pressing down doesn't count, it has to be released. At first I listened for the wrong event and phones were completely silent. Another time, an automated test pressed the space bar to pedal, but focus was still on the sound button I'd just pressed, so the space bar was pressing that button and turned the sound off, and the bike didn't move at all.

## Home island fourfold: ride at your own doorstep first

After sail-out-and-ride went live, I wanted a starter village: ride on your own island first, and sail out once you're comfortable.

So the homepage island itself got bigger: the ground is 4 times larger, the houses, trees and street lamps 2 times, and the dock, little sailboat and bike stay their original size. The upper plateau is connected with stone steps and two ramps, with a coastal path, a plaza path and a forest path, plus a secret trail that goes around behind a cliff and ends at a treasure chest, the hidden spot. Until it's photographed in the journal, it just shows "??? still hidden somewhere on the island."

The bike was also pulled out from beside the house and became a place you can click. After landing, you first choose how to play:

- **Stroll**: as before, hold to pedal and stop at spots to take postcards.
- **Challenge**: a time trial plus star-eating, and now you alternate left and right feet (A / D or ← / →). Each correct step adds a bit of speed, a steady rhythm builds a combo and raises top speed, stepping the same foot repeatedly makes you slip, and waiting too long breaks the combo. On phones there are three big buttons: left foot, brake, right foot.

Once you've completed both ways, the little sailboat opens up for sailing out; at night the bike and the sailboat are both locked, so you can't go out riding.

The scaling process was, as usual, lively. In the first version the secret trail ran right off outside the coastline. Trees came out at only 120, so the whole island looked like a park lawn (the spacing was miscalculated, putting at least 7.6 meters between any two trees). A big patch of square sand appeared at the four corners of the island, because the island used to be small and the terrain's corners were hidden under the sea, and now they were all exposed. The bike was parked by the wall in its original spot, which happened to be on the sunflower fence, so you couldn't see it from the homepage at all; moving it outside the fence at an angle made it visible as a purple bicycle.

## The island got big, and the computer started panting

After scaling up, the computer got noticeably laggy. Looking into it, one culprit was the street lamps: they went from 8 to 31, each with a real light, plus the neon lights make 32. In a 3D scene every light has to be applied to every pixel on screen, including a whole expanse of sea, and it counts even in daytime when the brightness is 0.

Now only 6 real lights are used, following the camera to the nearest 6 street lamps; distant lamps rely on the bulb's own glow, and in daytime the whole set is switched off. I dropped the shadow map resolution one step and redraw it only every 3 frames; when the camera isn't moving, the homepage draws at most 30 frames per second. I compared screenshots by day and night and couldn't see anything missing.

## Mobile and dark mode

I went through it on a phone and tidied up a pile of small problems:

- The buttons at the top right collapse into one "hamburger" menu on phones, and stay in a row on computers. The round buttons inside later went from stacking one under another to a horizontal row at the top.
- The 📔 ♪ ◐ on the round buttons were replaced with my own black-and-white line icons, which turn white automatically in dark mode. I also found that ☰ looked off-center, and it was actually different fonts having different baselines; after switching to a vector icon the difference is 0px.
- Tapping the sailboat on a phone sent the boat to the bottom left, covered by the card underneath. Now the camera puts the selected building in the exact middle of the area between the title bar and the card.
- The help card at the bottom left changes height when you switch buildings, and the previous/next arrows jumped up and down with it. I moved the arrows to the bottom row of the card, so they stay at the same point however you switch.
- The rhythm chart in challenge mode was covered by the hint text, and in English it wrapped onto two lines on narrow phones, so I just left one more line of height.

The site also got a **light / dark theme**. The homepage's existing "day / night" only changes the island's 3D scene and doesn't count as a theme, so this time I added a separate ◐: the first visit follows the system setting, and once you press it, it remembers; it's set before the screen even appears, so dark mode doesn't flash white first. The hard-coded colors scattered across more than a dozen files were replaced one by one with settings that follow the theme, and the 3D scene itself stays as it was.

## A postcard blocked by a tree

In the home island's "Hayama's Room" postcard, the trunk of a tree on the left happened to squeeze into the frame. I moved the camera 1.5 meters to the right and the tree left the frame.

Having found one, I went through all 16 photo spot cameras on the four islands. Only the hangar one also had a big tree eating a corner of the frame, so I moved the camera to directly behind the bike, and while at it got the Sigiroll Tower in the background too.

## A new rider, and a near switch to VRoid

Last is the most draining part of today: the rider's look.

I found a reference picture: a girl in a wide white T-shirt, rolled-cuff black pants, white sneakers and a high ponytail. I rebuilt the whole rider in Blender, with a choice of male or female. The first version came out as a big-headed, big-eyed anime chibi, and I took one look: absolutely not. The head was too big, the eyes too bright and the hair like individual thin noodles. I shrank the head, made the eyes smaller, and wrote a little tool that flattens hair strands against the head, and the thin noodles became big sections of bangs. The helmet initially went over the whole face, turning the rider into a masked hero, with the bangs poking out of the helmet.

No matter how much I tweaked the hand-made rider, it stayed some way from the reference picture, so I simply made a girl myself in VRoid Studio. A VRM file can be loaded directly into Blender, so I sat her on the saddle and reached her hands to the handlebars. Her arms turned out to be too short, and she had to lean forward about 40 degrees to touch the handlebars. After switching to a toon material she became an all-black silhouette: the compression tool saw the material as "unlit" and deleted the data needed to compute lighting as scrap. After I finally got her gripping the handlebars, I looked at the result and decided to go back to the version made in Blender for both male and female.

The VRoid route wasn't wasted: at least I know a VRM can go straight into Blender, and that VRoid's arms are so short you'd have to hunch your shoulders to ride this bike. If I want to try again someday, I can dig it up from the records.

I also changed the costumes along the way: no more whole outfits, but a style for the hat, top and pants chosen separately and then a color, and a color for the shoes. The baseball cap's brim once split away from the cap, and I glued it back by computing the position from the edge of the crown. In dark mode the black color swatch blended into the panel background, so the swatch borders now change color with the theme, and both black and white swatches show a ring.

## Two of us lose our memory

There was also a small side story today. I asked Claude: "I gave you four ideas before, do you remember them?" It had just cleared the conversation and didn't remember; I'd forgotten myself too. In the end I went through the conversation history left in the cloud and found the original text in yesterday's conversation: riding a bicycle, letting people visit the island, a mailbox at the room, and a crossover with the Sigiroll Chronicles monsters.

Now these four ideas are written up as an idea list in the repo, marked with how far along each is. The bicycle item got a checkmark today. ✅🚲
