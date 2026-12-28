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
    title: 'Hearts, ropes and a helping hand',
    lines: [
      'The hearts at the top left are Slip\'s clay: each hit takes one or two.',
      'A clay heart on the bench gives two back (or points when you are full).',
      'From reel 3 some gaps are three wide with a rope at the edge: SPRING to',
      'grab it, then SPRING again on the way across to climb for points.',
      '',
      'The chalk tag over what\'s coming names the shapes that get you through',
      'and the matching pebble glows. Options: Difficulty (Beginner gives a',
      'longer shutter, a cooler kiln and catches your first hit each reel),',
      'Shape hints, Shutter speed, and Film (smooth or stop-motion).',
    ],
  },
  {
    title: "Director's cut, branches and bosses that learn",
    lines: [
      "DIRECTOR'S CUT (pause menu, or after a take): scrub the take frame by frame,",
      'then PLAY ON FROM HERE to try it again from that frame. A cut take is',
      'practice: it pays no coins and sets no records.',
      'THE NEXT BENCH: after each reel, take it as it comes, a STEADY bench',
      '(more room and water, score x0.8) or a WILD one (packed, score x1.5).',
      'Bosses watch your habits: lean on one shape and they notice, recut their',
      'cues and moulds away from it, and punish it. Mix it up.',
      'BEHIND THE SCENES (Options): hit boxes, the seed and live numbers. Press B',
      '(or the pause menu) to hand the take to the autopilot and watch it play.',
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
      'Five acts of three reels. Each reel sets a job and grades you S to C.',
      'After each reel, pick a studio tool: it bends one rule for the rest of the take.',
      'Wrap reel 15 and the campaign is done; Overtime (endless) opens up.',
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
  {
    title: 'Act IV and Act V',
    lines: [
      'Act IV is the glaze room. A dipping vat sits in the bench: roll in as a BALL',
      'and come out glazed, float across FLAT for points, or leap it. A COIL sinks.',
      'Its finale is the slip-caster: every fourth frame a plaster mould comes down',
      'with a shape cut in it, shown a frame early. Be that shape, or lose a pellet.',
      '',
      'Act V is opening night. Spotlights pay for a pose you have not struck lately.',
      'In the finale the shelves give way: a shadow marks where a pot will land.',
      'Go FLAT to catch it. A COIL slips aside. Anything else gets hit.',
    ],
  },
  {
    title: 'Dares, sets and the last stretch',
    lines: [
      'On the tool draft you can take a DARE for the next reel: no water, never go',
      'flat, end the reel hot, and so on. Keep it and it pays. Break it and you',
      'miss the tool pick after that reel. The job card shows how it stands.',
      '',
      'Every tool belongs to a family, shown at the foot of its card. Two of a',
      'family make a set with a bonus; three make a stronger one.',
      '',
      'For the last third of a finale reel the boss gets serious: LAST STRETCH.',
      'Moulds, blasts, cues and falling pots come faster. Keep your head.',
    ],
  },
  {
    title: 'Film cans, clay bodies and S streaks',
    lines: [
      'Earn a FILM CAN with each S grade or perfect pot (two at most). If a frame',
      'would end your take, spend one to RESHOOT it: the film goes back a frame',
      'and you choose again. Cans left at the wrap pay out.',
      '',
      'Each clay colour is its own clay body: porcelain scores more but starts a',
      'pellet light, stoneware heats slower but drinks less, raku fires pots for',
      'more but runs hot, celadon drinks through glaze but runs hot.',
      '',
      'S grades in a row pay more each time: half again, double, then triple.',
    ],
  },
  {
    title: 'More takes, and finishes for Slip',
    lines: [
      'MORE TAKES on the title holds the other ways to play:',
      'DAILY and WEEKLY benches are the same for everyone, with no upgrades.',
      'The ENDLESS KILN is one long reel that gets hotter and faster: how far?',
      'OVERTIME keeps the reels coming once the campaign is wrapped.',
      'The ENCORE replays all five acts remixed and harder, and every finale',
      'brings two bosses at once. SIDE QUESTS are four little studio games, just for fun.',
      'Tick off notebook goals to find FINISHES for Slip: speckled, crackle,',
      'high gloss, banded and gold lustre. Pick one on the title. Just for show.',
    ],
  },
  {
    title: 'Combos, puzzles and your masterpiece',
    lines: [
      'COMBOS: two shapes on two frames in a row. FLAT then SPRING is a SUPER',
      'LEAP: it clears a third square of gap. BALL then COIL cracks a ROPE WHIP at',
      'the next frame: it knocks a beetle away, lassoes a rope, or snatches an item.',
      'COIL (two frames or more) then BALL is a SPIN-OUT that throws off heat.',
      '',
      'The PUZZLE BOX has ten handmade benches: one pellet of clay and only so many',
      'changes of shape. Shapes picked in the air, and landings, are free.',
      '',
      'YOUR MASTERPIECE: each campaign reel adds a band to a pot of your own.',
    ],
  },
  {
    title: 'Back, and letting go',
    lines: [
      'BACK (the rewind pill at the top, Z, or the left shoulder) winds the film',
      'back one frame: Slip, the bench and the score go back to a shot ago.',
      'In mid-leap it goes back to before the take-off. Three a reel, 25 points',
      'each; free in the rehearsal and the puzzle box.',
      '',
      'LET GO: in mid-leap the SPRING pebble reads LET GO. Press it (or swipe up',
      'again) and Slip drops onto the next frame, in the shape you picked for',
      "landing. Only onto plain floor: over a gap or anything else the leap carries on.",
    ],
  },
  {
    title: 'Tap or hold (in Options)',
    lines: [
      'Turn on Tap or hold and a quick tap is the shape as usual, while holding it',
      'down for a moment makes the big version. A ring under Slip fills as you hold.',
      '',
      'SPRING held: a high leap, one frame longer in the air.',
      'FLAT held: spread wide, enough to bridge a gap two frames across.',
      'COIL held: a long rope that stretches over a gap three wide.',
      'BALL held: tucked tight. Bowls a beetle over, centres a wheel for double.',
      "Each costs a little heat. It's off to start, because a tap then waits for the lift.",
    ],
  },
  {
    title: 'Clay that remembers',
    lines: [
      'On a long take the first stamps, burns and cracks stay on Slip, three of each',
      'at most, and you can see them on the clay. Each one counts, for good and bad:',
      '',
      'STAMPED (a press): flat moves pay a fifth more, ball moves a fifth less.',
      'SCORCHED (a vent flare, a beetle, a blast): heat from vents, plates, blasts',
      'and beetles bites a fifth less, but water cools a sixth less.',
      'CRACKED (bone-dry clay cracking): water soaks in and cools a fifth more, but',
      'every reel starts 5 degrees hotter. The badges by the score show what you carry.',
    ],
  },
  {
    title: 'The high road',
    lines: [
      'Most reels have a fork: a narrow shelf runs above the bench for six frames,',
      'with a HIGH ROAD sign where it starts. SPRING over its first frame to get up.',
      '',
      'Up there every frame pays double and there are kiln coins to pick up (each',
      'one is two more kiln coins at the wrap). But the shelf has breaks to leap or',
      'bridge, a low line to duck, no water, and it runs hot under the lamps. Fall',
      'through a break and you land back on the bench a pellet down.',
      'The low road is the bench as it always was, with a drink on the way.',
    ],
  },
  {
    title: 'Kinder ways past the bosses',
    lines: [
      'On a campaign take every boss can be won over, if you pay attention.',
      'MUNGO: three oil cans lie on the bench. Roll over each one as a BALL.',
      "IVO: keep the applause at 3 or more, then go FLAT on his last cue, BOW.",
      "THE KILN: lift M.'s pot FLAT and fire it on a ware board without a knock.",
      'THE CASTER: three blank moulds. Be a different shape under each.',
      'THE SHELVES: go COIL on the three chalk marks to shim them.',
      'A boss won over helps for the rest of the take, and the potter hears',
      'about it in her last letter. Win over all five and see what happens.',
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
    id: 'act4',
    lines: [
      'The kiln did its work. So did you.',
      '',
      'The new owners came round. Before the walls come down,',
      'they want a show of everything ever fired in here.',
      'Glaze room first. Everything wants a coat before it hangs.',
    ],
  },
  {
    id: 'act5',
    lines: [
      'Opening night. The pots are on their plinths and the lights are up.',
      'Half the town is coming.',
      '',
      'The shelves went up in a hurry, so watch them.',
      'If anything falls, catch it. Flat, the way I showed you.',
    ],
  },
  // Ivo's notes: the director, who is filming the studio's last weeks (this film),
  // slates a scene before each finale and says who's in it
  {
    id: 'boss_pugmill',
    from: 'ivo',
    title: 'SCENE: THE PUGMILL',
    lines: [
      "That's Mungo. M. bought it second-hand in 1974,",
      "and nobody has oiled it since her hands went.",
      'It thinks anything soft is clay waiting to be pugged. It means nothing by it.',
      'Keep moving, show off now and then, and it falls back.',
    ],
  },
  {
    id: 'boss_director',
    from: 'ivo',
    title: 'SCENE: NIGHT CLASS',
    lines: [
      "We haven't met. I'm Ivo. I was fifteen when I first came to M.'s night class.",
      "I'm filming the studio's last weeks, one frame at a time. This film.",
      'I shout cues because she shouted them at me.',
      "Hit your marks and I'll clap. Miss enough and so will the crowd, the other way.",
    ],
  },
  {
    id: 'boss_kiln',
    from: 'ivo',
    title: 'SCENE: THE LAST FIRING',
    lines: [
      'M. and her sister Iris built the great kiln by hand in 1971. Every brick.',
      'Tonight it fires for the last time before the building is sold,',
      "and I swear it knows.",
      'Feed it pots. Stay low when it breathes out.',
    ],
  },
  {
    id: 'boss_caster',
    from: 'ivo',
    title: 'SCENE: THE CASTING ROOM',
    lines: [
      "The new owners brought in a slip-caster to copy M.'s pots for the show.",
      '"Copies sell," they said. Its moulds come down hard on whatever is underneath.',
      'Be the shape it asks for, and show it what the real thing looks like.',
    ],
  },
  {
    id: 'boss_gallery',
    from: 'ivo',
    title: 'SCENE: OPENING NIGHT',
    lines: [
      "The owners' men put the shelves up in an afternoon. I've seen them wobble.",
      'Every pot up there was made in this room, over fifty years.',
      'Half the town is downstairs. If anything falls, catch it. Flat.',
    ],
  },
  {
    id: 'end',
    lines: [
      "The doors are shut and the gallery's dark. Every pot went home with someone.",
      '',
      "I kept one back. You're the best thing I ever made,",
      'and I barely made you. You did the rest, a frame at a time.',
      "There's a shelf by my window now. Leave the light on for the cat.",
    ],
  },
];

// The last letter, as your masterpiece came out of the campaign: tall and wild,
// round and everyday, or somewhere in between. Cracks mended in gold get a line.
export function endLetter(look, friends = []) {
  const first = "The doors are shut and the gallery's dark. Every pot went home with someone.";
  const gold = look?.gold ? "Your cracks are mended in gold now. They're the best part." : null;
  let lines;
  if (look?.ending === 'gallery')
    lines = [first, '', 'Except yours. The gallery kept it for the front window: tall, a bit wild,', gold || 'reaching for the lamp. People stop in the street to look.', "I told them it isn't for sale. Leave the light on for the cat."];
  else if (look?.ending === 'table')
    lines = [first, '', 'Yours came home with me. Round and steady: a pot that gets used.', gold || "It's on the kitchen table now, full of tea every morning.", 'That is the best thing a pot can be. Leave the light on for the cat.'];
  else lines = [first, '', "I kept yours back. You're the best thing I ever made,", gold || 'and I barely made you. You did the rest, a frame at a time.', "There's a shelf by my window now. Leave the light on for the cat."];
  // the bosses you won over the kinder way get a line before the sign-off
  const fr = friendsLine(friends);
  if (fr) lines.splice(lines.length - 1, 0, fr);
  return lines;
}

// One line for the last letter about the bosses won over. All five changes the
// studio's fate: the owners see Ivo's film and keep it open.
const FRIEND_LINES = {
  mungo: 'Mungo purrs when anyone walks past now. You did that.',
  ivo: 'Ivo says the bow at the end of night class is the best shot in his film.',
  kiln: "My pot came out of the great kiln whole. It's by my bed.",
  caster: 'The slip-caster only casts originals now. Mostly you.',
  town: 'The shelves you steadied are still up. So is half the town.',
};
const FRIEND_SHORT = { mungo: 'Mungo', ivo: 'Ivo', kiln: 'the great kiln', caster: 'the slip-caster', town: 'the town' };
export function friendsLine(friends = []) {
  const fr = ['mungo', 'ivo', 'kiln', 'caster', 'town'].filter((f) => friends.includes(f));
  if (fr.length === 5) return "Ivo showed the new owners his film. They're keeping the studio open.";
  if (fr.length === 1) return FRIEND_LINES[fr[0]];
  if (!fr.length) return null;
  const names = fr.map((f) => FRIEND_SHORT[f]);
  const list = names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  return `${list[0].toUpperCase()}${list.slice(1)} all took to you. So did I.`;
}

// The potter's keepsakes, one left on the bench in each reel of the campaign.
// Found together, they tell who M. was and how the studio came to this.
export const KEEPSAKES = [
  { reel: 1, name: 'A thumbprinted pot foot', line: 'Pressed into the foot of the first pot fired here: M.A. 1971, and a thumbprint about the size of Slip.' },
  { reel: 2, name: 'A penny ticket', line: 'Opening day, the Ashby Studio, 1971. Admission: one penny. Tea: free.' },
  { reel: 3, name: 'A pugmill manual', line: 'Inside the cover, in pencil: MUNGO. Bought second-hand, 1974. Do not feed after midnight.' },
  { reel: 4, name: 'A night class register', line: "Night class, autumn 1990. First name on the list: Ivo, age 15. 'Talks too much. Good hands.'" },
  { reel: 5, name: 'A teapot spout', line: 'All that came back out of Mungo in 1987. She kept it on the windowsill for thirty years.' },
  { reel: 6, name: 'A film tin', line: "Ivo's first reel of film, 1993, labelled 'M. at the wheel'. He has been filming her ever since." },
  { reel: 7, name: 'A photo of two sisters', line: 'Maud and Iris Ashby on top of the half-built kiln, brick dust to the elbows, 1971.' },
  { reel: 8, name: 'A glaze recipe card', line: "Iris's tenmoku, in her hand. The last batch she mixed before she moved to the coast." },
  { reel: 9, name: 'A wrist brace', line: "Maud's, from the year her hands stopped doing wheel work. Something is folded up inside it." },
  { reel: 10, name: 'A drawing of a lump', line: "The paper from the brace: a lump of clay with two dots for eyes. Underneath: 'someone to carry on'." },
  { reel: 11, name: "A letter from the bank", line: 'It says the building must be sold. Across it, in blue glaze, Maud has painted one word: NO.' },
  { reel: 12, name: 'An invoice', line: "One casting machine, for copies to sell at the show. In the margin, in Maud's hand: 'Copies of what?'" },
  { reel: 13, name: 'A cat collar', line: 'The studio cat\'s first collar. The tag says MUNGO TOO. Nobody admits to naming it.' },
  { reel: 14, name: 'The guest book', line: "Page one of the gallery's guest book. Maud signed it 'the potter'. Ivo signed it 'the director, mostly'." },
  { reel: 15, name: 'A key on a string', line: "The studio key. The tag, in Maud's hand: 'For whoever keeps the light on.'" },
];
export const keepsakeFor = (reel) => KEEPSAKES.find((k) => k.reel === reel) || null;
