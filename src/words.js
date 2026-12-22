// The words in the game: the how-to-play pages and the potter's letters.
// Kept apart from the game's logic so they're easy to read and edit.

export const HELP = [
  {
    title: 'Four shapes, one frame at a time',
    lines: [
      'Nothing on the bench moves until you pick a shape. Each pick is a shot:',
      'the world steps one frame and Slip enters the next square in that shape.',
      'Wait too long and the shutter fires anyway, with the shape you had.',
      '',
      '●  BALL     rolls on, drinks water, soaks up slip, centres on a spinning wheel',
      '▼  FLAT     slides under wires, bridges a gap, gets stamped, fires pots',
      '▲  SPRING   leaps: two frames in the air, lands on the third',
      '◆  COIL     a rope of clay: wraps drying posts, threads slots, stretches over gaps',
    ],
  },
  {
    title: 'The kiln is always on',
    lines: [
      'Heat hardens Slip, and harder clay scores more: x1 soft, x2 leather-hard,',
      'x3 bone-dry. But bone-dry clay cracks when it changes shape or leaps,',
      'and at 100 degrees Slip is fired solid and the take is over.',
      '',
      'Water drops and sponges cool you down. Near the end of every reel a ware',
      'board comes by: go flat on it while you are hot to fire a pot for big',
      'points, and shed heat with it. Glaze takes one hit for you.',
    ],
  },
  {
    title: 'Things that bite back',
    lines: [
      'Ember beetles walk up the bench toward you, two squares a shot. Leap',
      'them, or time it so you land right on top for a squish.',
      'Trimming arms sweep LOW then HIGH. Leap a low sweep, go flat under a high.',
      'Read the pips and the blue onion skin: they show the next pose.',
      '',
      'Every third reel is a finale. The pugmill chases you. It lunges when you',
      'get hurt or let the shutter fire, and backs off when you pull off a bonus.',
    ],
  },
  {
    title: 'A take, a campaign, a studio',
    lines: [
      'Three acts of three reels. Each reel sets a job and grades you S to C.',
      'After each reel, pick a studio tool: it bends one rule for the rest of the take.',
      'Wrap reel 9 and the campaign is done; Overtime (endless) opens up.',
      '',
      'Every take pays kiln coins. Spend them at the tool rack on upgrades',
      'that last. Reaching a new act lets you start there next time.',
      'New clay colours unlock as you go.',
    ],
  },
  {
    title: 'Reading the room',
    lines: [
      'Most reels roll a studio condition: a humid day, a cold draught, a rush job,',
      'a heatwave, a power cut or a visiting critic. Each has an upside and a catch.',
      'The Act II finale has the Director: cue cards over the bench call a pose',
      '(ball, flat, or in the air). Hit it for applause. Miss three and you are booed.',
      '',
      'Fire a pot at 88 degrees or more for a perfect pot. Three different bonuses',
      'inside six frames make a flourish. The notebook pays for goals; the daily take',
      'gives everyone the same bench for a day.',
    ],
  },
  {
    title: 'The great kiln, and your own benches',
    lines: [
      'The Act III finale is the great kiln. Every sixth frame it blasts heat down',
      'the bench: its door glows the frame before. Be FLAT to brace, or be in the air.',
      'Ware boards come by often. Fire 3 pots into it for the great firing.',
      '',
      'The rehearsal teaches every move with no cost: a mistake winds the film back.',
      'The bench editor builds your own bench. Share it as a code that starts KF1-,',
      'and load a friend\'s the same way.',
    ],
  },
  {
    title: 'The coil, ghosts and letters',
    lines: [
      'The coil (← or swipe left) is a long rope of clay. Only a coil gets past a',
      'drying post: it wraps round. It threads brick slots, slips under wires and',
      'high sweeps, and stretches over a gap up to two wide. Thin clay dries fast,',
      'so every frame you stay coiled adds heat.',
      '',
      'Ghost race: race a faint replay of your best take, today\'s best daily take,',
      'or a friend\'s take from a code that starts KG1-. The potter leaves letters',
      'between acts; read them again in the notebook.',
    ],
  },
];

// Letters from the potter who made Slip, left on the bench between acts.
export const LETTERS = [
  {
    id: 'act1',
    lines: [
      'To whoever finds the lump on the bench,',
      '',
      "My hands won't do wheel work any more, so I made you instead.",
      'The studio is yours until Firing Day. Mind the presses.',
      "They don't mind you.",
    ],
  },
  {
    id: 'act2',
    lines: [
      'You got past the pugmill. It ate my best teapot in 1987.',
      '',
      'Night class starts at seven. The Director runs it now.',
      'He shouts, but he means well. Bow at the end.',
    ],
  },
  {
    id: 'act3',
    lines: [
      'Tomorrow the great kiln opens for the last time.',
      "They're selling the building after.",
      '',
      "I'd like one thing of mine to come out of it whole.",
      'Bring pots. The kiln likes company.',
    ],
  },
  {
    id: 'end',
    lines: [
      "The kiln's cool. Everything is on the shelf, and so are you.",
      '',
      "I came in this morning to look. You're the best thing I ever made,",
      'and I barely made you. You did the rest, a frame at a time.',
      'Leave the light on for the cat. Thank you for the company.',
    ],
  },
];
