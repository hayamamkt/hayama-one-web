---
title: "Devlog: Riding after dark, and the sea and sky finally part ways"
date: 2026-12-14T12:40:00.000Z
summary: "The home island's bike can now be ridden at night, with the headlight and moonlight that were ready all along but never switched on. The riding page's sky got a gradient and a visible horizon, and the five-story pagoda is no longer wrongly accused of being \"cut off.\""
translation: machine
---

After posting yesterday's devlog, I rode a few more loops and took a few more shots, and picked out some things that bugged me. Nothing I fixed today is a big deal, but each one is the kind of thing you notice as you ride.

## Slime outbreak: the time is set, but I won't tell you

The last post said the time of the "slime outbreak" would stay secret, as a surprise. Today the time was decided: one fixed window every day. Enter the riding page during that window and a whole crowd of slimes pops up on the island at once; if the window ends while you're riding, they won't suddenly vanish, so you can finish shooting in peace.

As for what time it is... still not telling. This post won't say either, so if you want to know, ride more and try your luck. And if you really want to know and you're the type to read the source code, then consider yourself to have dug up an Easter egg.

## Riding after dark

The bike and the little sailboat used to be locked at night, so you couldn't go out once it got dark. Now only the sailboat has to wait for daytime, and the home island's bike can be ridden at night as usual. When the homepage switches to night, the sailboat's button turns gray and reads "It's dark, sail out in the daytime"; the bike's button works as always.

Ride in and it's a night scene: the headlight is on, there's moonlight on the sea, and a night song plays. The funny part is that all of this was actually made a long time ago, it's just that the riding page had never turned night on. This time I basically turned on the lights... no wait, turned off the lights.

## The sea and sky finally part ways

When taking photos on Fuji Island, I noticed the sky was one flat blue, the sea was almost the same blue, and the horizon was blurred together, so the distant view had no depth at all, like standing inside a blue box.

Now the sky is a gradient, dark on top and lighter below: deep blue overhead, fading to pale blue, and nearly white near the horizon. Distant mountains and trees fade naturally into the sky; the sea is always one shade darker than the sky and, looking out at a slant, gets brighter toward the horizon. With that, the horizon is clear.

In the first version there was a gray band under the horizon. I assumed it was a texture seam, but after measuring pixels I found it was the fog itself: seen from the height of the rider's eyes, a big stretch of distant fog is squeezed by perspective into a dozen or so pixels below the horizon. After lightening the fog, the gray band became a faint line of sea mist. At night the far sea is darker and the near sea is lit by moonlight, so the horizon is even clearer.

I only changed the riding page. The homepage island is seen from above, so the sea stays as it was.

## The five-story pagoda was wrongly accused

Shooting the five-story pagoda on Fuji Island in portrait, the pagoda was in the frame from its top to its base with room on all four sides, but the score still deducted "subject cut off −21" while also giving "just the right size" and "dead center." The whole pagoda is there, so where is it cut?

It turns out that the home island's landmarks are all tagged with "which objects they are," and when photographing, they're measured by their true shape; the landmarks on the three outer islands were all untagged, so a guessed box stood in for them. And that box was centered on some point between the landmark and the road, not on the pagoda itself, so the pagoda's box was skewed to one side and only a bit over half the pagoda's height. So the more completely the pagoda was photographed, the more a big chunk of the box ended up outside the photo. I also found that the old box even measured where the pagoda was in the photo wrongly: the pagoda was clearly dead center, and it said 30% left of center.

Now the torii gate, five-story pagoda, torii in the lake, lighthouse, windmill and barn all have their true shapes. Shooting the same angle again: cut off 0, dead center, "full view" earned, 87 points. I also added a check, so that if a newly built island forgets its tags, the test goes red right away.

## Wrap-up

Today the island didn't get bigger or gain anything new, but you can go out riding at night, and you can finally tell which part of the distance is sea and which is sky. Next time it gets dark, remember to turn on the headlight, oh wait, it turns on by itself. 🌙🚲
