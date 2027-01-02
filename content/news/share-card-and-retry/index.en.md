---
title: "Devlog: Link previews now show today's island, and a boat stuck in the fog gets a Try again button"
date: 2027-01-02T12:36:11.000Z
summary: "Share the site and the preview finally shows the island as it is now. And if the cycling page stalls while loading, you're no longer left waiting."
translation: machine
---

Today's two fixes are about what happens before you get in: what people see when they receive a link, and whether they can actually get through the door.

## A preview from ancient times

Sending the site to someone still showed the very first island, a flat one with five buildings. No mountain, no river, no pier. It now shows the whole island photographed in daylight (that's the cover above). It's a fixed picture and won't grow along with the island, so it'll need retaking after the next big makeover.

After the swap LINE still seemed to show the old one. Adding `?v=2` to the end of the link brought up the new island, so LINE just has a very good memory. While checking, though, I found that the few lines telling apps what the page looks like sat 834 KB into the home page, behind a big bundle of font styles. They've moved to the very front and can now be read within the first 1.5 KB.

## The sailboat stuck in the fog

On one visitor's Android phone, choosing the bike left the screen on the sailing message forever. Looking into it, I found that the percentage had never appeared on the live site at all: files are compressed before they're sent, so the browser didn't know the total size and couldn't work it out. It looked fine whenever I tested it, so I never caught it.

On a simulated phone I also reproduced two ways to get stuck for good: a file stops halfway through downloading, or the graphics chip never reports that the scene is ready, and the code just waits very patiently. Now the page works out the percentage itself; after 18 seconds without progress a "Try again" button appears; it waits at most 15 seconds for the graphics chip; and if it really can't load, a line shows the reason so it's easy to report.

![Left: "Try again" appears after a long stall; right: when loading fails, it says why (Chinese interface)](/content/news/share-card-and-retry/ride-stuck.jpg)

I don't know yet which kind that phone ran into, since there's no real Android phone in the cloud. The big font bundle hasn't been slimmed down either; that's for later.

If you got stuck in the fog before, hop on and try again. ⛵
