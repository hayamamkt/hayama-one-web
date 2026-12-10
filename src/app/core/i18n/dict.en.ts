import type { Dict } from './dicts';

export const en: Dict = {
  site: {
    name: 'Hayama Game Island',
    description:
      'The game island of indie developer Hayama: Breakout Fever Forever, Sigiroll Chronicles, and whatever is being built next.',
    copyright: '© 2026 Hayama',
    music: 'Island music: ',
  },
  nav: {
    label: 'Main menu',
    island: 'Back to the island',
    games: 'Games',
    news: 'News',
    blog: 'Blog',
    itch: 'itch.io',
    rss: 'RSS',
    skip: 'Skip to main content',
    language: 'Language',
    external: '(opens in a new tab)',
  },
  island: {
    mood: 'Time on the island',
    day: 'Day',
    night: 'Night',
    music: 'Music: jazz by day, city pop by night',
    allPlaces: 'Every place on the island',
    prev: 'Previous place',
    next: 'Next place',
    loading: 'The slime is hauling the island over…',
    welcome: {
      status: 'Welcome aboard',
      desc: 'Tap a building to see what is inside, or use the arrows to tour them one by one. Tap empty ground to deselect.',
    },
    buildings: {
      boat: {
        label: 'Sailboat',
        title: 'Sail out and ride',
        status: 'Borrow my bike',
        desc: 'You can borrow my bike, just bring it back. Take the sailboat across and ride a lap around the island over there.',
        cta: 'Set sail',
      },
      breakout: {
        label: 'Breakout Fever Forever',
        title: 'Breakout Fever Forever',
        status: 'Playable now',
        desc: 'Breakout, except the bricks never stop falling. Keep the Fever gauge up, or the world slowly turns cold and grey.',
        cta: 'Go play',
      },
      sigiroll: {
        label: 'Sigiroll Tower',
        title: 'Sigiroll Chronicles',
        status: 'In development',
        desc: 'A war fought with dice. Shape, sigil and material decide what a die can do — you decide where it goes.',
        cta: 'Climb the tower',
      },
      ninmei: {
        label: 'Hangar & Dungeon Gate',
        title: 'Not in the Job Description',
        status: 'Jam build playable',
        desc: "The hardest day in a space courier's life. Space on one side, a dungeon on the other — money earned here can only be spent over there. Now being rebuilt into a full game.",
        cta: 'Clock in',
      },
      blog: {
        label: "Hayama's Room",
        title: "Hayama's Room (blog)",
        status: 'Updated daily',
        desc: "Devlogs, bike rides and food, all written down here. That's my bicycle parked by the door.",
        cta: 'Knock on the door',
      },
      lot: {
        label: 'Under construction',
        title: '???',
        status: 'Under construction',
        desc: "Something new is going up on this plot. I'll tell you when it's done.",
        cta: '',
      },
      news: {
        label: 'Notice Board',
        title: 'News',
        status: 'Updated daily',
        desc: 'Whenever the blog gets a new post, a short summary gets pinned up here.',
        cta: 'Read the board',
      },
    },
  },
  game: {
    status: { released: 'Released', developing: 'In development', jam: 'Jam build playable' },
    playHere: 'Start game',
    openItch: 'Open on itch.io',
    embedSoon: 'The itch.io game will be embedded right here soon.',
    keyboardOnly: 'This game needs a keyboard — a computer works best.',
    controls: 'Controls',
    devlog: 'Devlog',
    allNews: 'All news',
  },
  breakout: {
    kicker: 'ARCADE ・ ROGUELITE',
    tagline: "You're stuck in the Fever. There's no way out.",
    intro:
      'Bricks fall endlessly from above. The Fever gauge is all that keeps you dreaming — let it hit zero and you wake up. Wake with your coins, unlock upgrades, then fall back asleep.',
    facts: ['Free', 'Plays in the browser', 'Touch, keyboard or gamepad'],
    feverTitle: 'The Fever gauge',
    feverIntro:
      'Keep breaking bricks and the gauge stays full. Slow down and it drains — and the world turns cold and grey with it.',
    fever: [
      { range: '0–25%', text: 'Ice blue. Frost creeps in at the edges and the music sinks low.' },
      { range: '25–50%', text: 'Amber. Still fine, but stay sharp.' },
      { range: '50–75%', text: 'Red-orange. The gauge starts to pulse.' },
      { range: '75–100%', text: 'White-hot. FEVER! The whole screen is on fire.' },
    ],
    elementsTitle: 'Pick an element — the whole run takes its colour',
    elements: [
      {
        name: 'Fire',
        kind: 'Spreading burn',
        text: 'Hit one brick and watch the fire creep. Plant it, then reap it.',
      },
      {
        name: 'Ice',
        kind: 'Freeze & control',
        text: 'Freeze first, then strike. Frozen bricks shatter at a touch.',
      },
      {
        name: 'Lightning',
        kind: 'Instant chain',
        text: 'The moment you hit, arcs jump sideways. Results right away.',
      },
    ],
    waves:
      'Every wave ends with a boss formation. Survive 12 waves to win — then endless mode begins.',
    controlHead: ['Action', 'Keyboard', 'Touch / mouse', 'Gamepad'],
    controlRows: [
      ['Move paddle', 'A / D, ← / →', 'Drag', 'Left stick, D-pad'],
      ['Launch ball', 'Space, Enter', 'Tap', 'A'],
      ['Bullets', 'Q', 'On-screen button', 'X'],
      ['Bomb', 'E', 'On-screen button', 'B'],
      ['Pause', 'Esc', '—', 'Start'],
    ],
  },
  sigiroll: {
    kicker: 'SIGIROLL CHRONICLES',
    title: 'Sigiroll Chronicles',
    intro:
      'A game where you fight with dice. Every die has a shape, a sigil and a material. Beat monsters for shards, then forge new dice. The roads on this island fork, and you choose the way.',
    facts: ['Low-poly 3D', 'Godot'],
    mapHint: 'Tap a dot on the map to see who lives there',
    mapLabel: 'Stage map of the Sigiroll island',
    seenHere: 'Seen around here',
    zones: {
      farm: {
        name: 'Scarecrow Field',
        desc: "Everyone's first fight happens here. Scarecrows don't fight back… probably. Win, and four roads open in front of you at once.",
        mobs: ['Scarecrow'],
      },
      forest: {
        name: 'Treant Forest',
        desc: 'The only place on the island that grows wood shards. Treants heal their friends, so pick your target carefully.',
        mobs: ['Treant'],
      },
      stone: {
        name: 'Golem Ridge',
        desc: 'Slow, tough, and they block. Stone shards come from here. Over the ridge there are things that explode and things pretending to be chests.',
        mobs: ['Golem', 'Bomber', 'Mimic'],
      },
      hedge: {
        name: 'Hedgehog Slope',
        desc: 'One is easy. A whole pack is another story.',
        mobs: ['Little Hedgehog', 'Big Hedgehog', 'Hedgehog King'],
      },
      goblin: {
        name: 'Goblin Camp',
        desc: 'Goblins run faster than you think, so you start caring about speed. One of them badly needs a deep clean.',
        mobs: ['Goblin', 'Grimy Goblin'],
      },
      slime: {
        name: 'Slime Marsh',
        desc: 'They summon, they split, and the sticky road leads deeper into the island.',
        mobs: ['Slime', 'Slime King'],
      },
      grave: {
        name: 'Bone Yard',
        desc: 'Skeletons in flytrap helmets, climbing the ranks from soldier up. Deeper in, a gargoyle stands guard.',
        mobs: ['Skeleton Soldier', 'Gargoyle'],
      },
      tower: {
        name: 'Tower of Sigils',
        desc: 'The highest point on the island. Those who made it say every sigil you have learned will be turned against you.',
        mobs: ['???'],
      },
    },
    diceTitle: 'One die, three dimensions',
    diceIntro:
      "In Sigiroll, dice aren't just for rolling. Shape, sigil and material decide what a die can do, and you decide where it goes.",
    dims: [
      { name: 'Shape', text: 'From D4 to D20. Fewer faces play it safe; more faces gamble.' },
      {
        name: 'Sigil',
        text: 'Sword, shield, fire, poison, lightning… one sigil per die, triggered when it hits the mark.',
      },
      {
        name: 'Material',
        text: 'Seven materials, seven tempers. Some are steady, some are lucky, some cost you your own blood.',
      },
    ],
    materials: ['Wood', 'Stone', 'Iron', 'Bone', 'Crystal', 'Gold', 'Obsidian'],
  },
  ninmei: {
    kicker: 'NOT IN THE JOB DESCRIPTION',
    title: 'Not in the Job Description',
    tagline: "The hardest day in a space courier's life.",
    meta: 'Pixel art ・ GMTK Game Jam 2026 entry',
    jamTitle: 'Play the jam build first',
    jamText:
      "This is the version made for GMTK Game Jam 2026. It's being rebuilt into a full game, so some of the design below will differ. Comments on itch.io are very welcome — every bit of feedback helps.",
    controlsTitle: 'Controls (keyboard only)',
    controls: [
      ['Move', 'WASD / arrow keys'],
      ['Attack / special', 'V / C'],
      ['Melee ↔ ranged', 'Tab'],
      ['Dodge / item', 'Space / Q'],
    ],
    loopTitle: 'Short on one side? Earn it on the other.',
    loopIntro:
      "You're a pilot. Before every run you decide at the home planet: space today, or the dungeon? The catch: what you earn in space only converts to dungeon money, and what you earn in the dungeon only converts to space money.",
    loop: [
      { name: 'Gear up at home', text: 'Change your loadout and pick a side for this run.' },
      {
        name: 'Run the job',
        text: 'Fight, search and pick up materials. Nobody pays you out there.',
      },
      {
        name: 'Cash in',
        text: 'Space salvage becomes dungeon points; dungeon relics become space points.',
      },
      {
        name: 'Shop the other side',
        text: "Can't afford that gear? Go earn it on the other side.",
      },
    ],
    space: {
      name: 'Space',
      loot: 'You bring back: salvage for scrapping',
      points: [
        'Combat zones: dodge bullets, blow up ships, collect what drops',
        'Exploration zones: 360° flight through the asteroids',
        'Reach the extraction point before time runs out and keep it all',
      ],
    },
    dungeon: {
      name: 'Dungeon',
      loot: 'You bring back: relics awaiting appraisal',
      points: [
        'A different map every run',
        'Monsters, keys, doors — and spikes that pop in and out',
        "Rumour has it there's a little train behind one of the walls",
      ],
    },
  },
  ride: {
    title: 'Sail out and ride',
    islands: { fuji: 'Mt. Fuji Island' },
    description:
      "Take Hayama's sailboat out to sea, borrow the bike, and ride a lap around Mt. Fuji.",
    loading: 'The sailboat is heading out…',
    sailing: 'Almost there once the fog lifts',
    skip: 'Dock now',
    back: "Back to Hayama's island",
    speed: 'Speed',
    pedal: 'Pedal',
    brake: 'Brake',
    hintKeys: 'Hold Space or ↑ to pedal · ↓ to brake · ← → to pick a road',
    hintTouch: 'Hold the screen to pedal · tap a sign to pick a road',
    fork: 'Fork ahead',
    roads: {
      harbor: 'Back to the pier',
      coast: 'Coast road',
      mountain: '5th Station trail',
      lake: 'Lakeside road',
    },
    docked: {
      title: 'Back at the pier',
      desc: "Sail home to Hayama's island, or ride another lap?",
      home: 'Sail home',
      again: 'Another lap',
    },
    failed: "This device can't run the 3D island, so the sailboat can't leave port…",
  },
  news: {
    title: 'News',
    description:
      "Summaries of new posts on Hayama's blog. The full posts live on the blog (in Chinese).",
    filterLabel: 'Category',
    filters: { all: 'All', devlog: 'Devlog', daily: 'Daily life' },
    readMore: 'Read summary',
    readOnBlog: 'Read the full post on the blog',
    rssTitle: 'Follow by RSS',
    rssText: 'Whenever a new post goes up, your RSS reader hears about it first.',
    empty: 'No news yet.',
    back: 'Back to news',
    machineNotice: 'This translation is an AI draft and may read a little awkwardly.',
    missingNotice: "This post hasn't been translated yet, so the original Chinese is shown.",
  },
  notFound: {
    title: "There's nothing here",
    text: "You've reached the edge of the island. Only sea from here on.",
    back: 'Back to the island',
  },
};
