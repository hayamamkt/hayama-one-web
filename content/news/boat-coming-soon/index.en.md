---
title: "Devlog: The little sailboat takes a break, and announcements and devlogs get new homes"
date: 2026-12-16T02:18:00.000Z
summary: "The little sailboat now says \"coming soon\" so I can focus on getting the home island's bike right; the homepage got an announcements button at the top right with a tiny N that lights up for news; and devlogs were split into four categories, with this post being the first new one in \"Island Life.\""
translation: machine
---

Not much this time, only three things, and one of them is "closing something up for now."

## The little sailboat: coming soon!

Riding and photo taking changed a lot over the past few days, and I want to get the home island's bike right first before tidying up the three outer islands properly. So the little sailboat is paused: its button on the homepage is gray day and night, reading "⛵ The little sailboat is coming soon!", and the description changes to "Take the bike at the front door for a loop around the home island first." Even if you've completed both strolling and challenge on the home island, the boat won't sail for now; and riding back to the dock won't show a sail-out button either.

The thing to fear about closing a door is leaving a back door, so every path that reaches an outer island has to be blocked: typing the address directly, challenge links, and links shared from the photo book all redirect back to the homepage. Photos taken earlier on the outer islands stay in the photo book as usual; when you send one to a friend, it just carries the homepage address.

The side story: the first version blocked only the outer islands, and after the build even the home island's riding page turned into a "Redirecting" page. It turns out that when pages are pre-generated, the "block only outer islands" check never runs, so the whole path was treated as one to redirect. I changed it to write one redirect per closed island, and the home island came back. I also tried flipping the switch open for one build to make sure the outer island pages are all still there, so they can reopen once things are tidied up.

## The homepage got an announcements button

There's a new round megaphone button at the top right of the homepage; clicking it drops down a small card listing the five most recent announcements. This differs from the long devlog posts in "Latest news": announcements are just a sentence or two, such as "The little sailboat is coming soon" or "You can ride on the home island at night now."

When there are announcements you haven't read, a small purple "N" lights up at the button's top right; opening and reading them makes it disappear, and it won't light up again after a refresh. On phones the buttons were all tucked into the hamburger menu, but if the announcements button were tucked in too, the N would be invisible, so I put it outside the menu, next to the hamburger button.

While testing the small card on a phone, I found the bottom line "Devlogs are in Latest news" was missing. At first I thought the building card at the bottom left was covering it, but it turned out the whole card was too tall and had scrolled itself down. Now only the announcement list scrolls, and the title and the bottom line are fixed in place.

## Devlogs split up

Before, all devlogs were crammed into one category, with island matters and game matters mixed in one pot. Now the categories in "Latest news" are separated: Island Life, Sigiro Devlog, Job Description Devlog, BFF Devlog, plus the original Daily.

Old posts all got relabeled too: the 9 devlogs about Sigiroll Chronicles went under Sigiro, and the other 6 went under Island Life. Devlogs synced from the blog from now on will also be sorted automatically by which game they talk about.

The Job Description and BFF categories don't have a single post yet; opening them shows "No news yet," waiting for posts to fill them. The one you're reading now is the first new post in Island Life since the split.

## Wrap-up

The little sailboat rests at the dock for a few days, until the home island's riding feels smooth and it can sail out again. In the meantime, the little N at the top right will tell you first about any news on the island; for longer reads, pick a category on the notice board. ⛵📣
