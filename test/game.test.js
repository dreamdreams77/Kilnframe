import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, SKINS, skinUnlocked, GOALS, dailySeed } from '../src/game.js';
import { SHOTS_PER_REEL, T, CAMPAIGN_REELS } from '../src/rules.js';

// A Game with no page: a fake clock, a memory store, and silent stand-ins for
// the renderer and the speaker.
// the potter's letters are marked read, so takes start straight away
const READ = { act1: true, act2: true, act3: true };
function rig(saved = { save: { letters: READ } }, day = '2026-12-22') {
  const mem = { ...saved };
  const store = { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => (mem[k] = v) };
  const sounds = [];
  const sound = { wake() {}, play: (n) => sounds.push(n), shot() {}, setMuted() {} };
  const view = { reset() {}, onShot() {}, wipe() {}, nudge() {}, onPerk() {} };
  let now = 1;
  const game = new Game({ store, view, sound, seed: 5, clock: () => now, today: () => day });
  const wait = (sec) => {
    for (let i = 0; i < sec * 20; i++) {
      now += 0.05;
      game.tick(0.05);
    }
  };
  return { game, mem, sounds, wait, tick: (dt) => ((now += dt), game.tick(dt)) };
}

// fill the bench ahead with plain floor so a test can shoot without dying
function flatten(s, n = 200) {
  for (let i = s.pos + 1; i < s.pos + n; i++) s.cols[i] = { tile: T.FLOOR, item: null, phase0: 0 };
}

test('the title starts a take after the clapper', () => {
  const { game, wait } = rig();
  assert.equal(game.mode, 'title');
  game.press('ball'); // Act I is selected
  assert.equal(game.mode, 'clapping');
  wait(0.5);
  assert.equal(game.mode, 'play');
  assert.equal(game.run.startReel, 1);
});

test('locked acts and overtime refuse, and say so', () => {
  const { game, sounds } = rig();
  game.choose('act2');
  assert.equal(game.mode, 'title');
  game.choose('endless');
  assert.equal(game.mode, 'title');
  assert.equal(sounds.filter((s) => s === 'nope').length, 2);
});

test('the shutter fires on its own when you wait', () => {
  const { game, wait } = rig();
  game.choose('act1');
  wait(0.5);
  flatten(game.run);
  game.press('ball');
  const step = game.run.step;
  wait(1.8); // reel 1 gives 1.6 s, with its warm-up
  assert.ok(game.run.step > step, 'the camera kept shooting');
});

test('finishing a reel opens a tool draft, and taking a tool resumes the take', () => {
  const { game, wait } = rig();
  game.choose('act1');
  wait(0.5);
  const s = game.run;
  flatten(s, 300);
  while (s.step < SHOTS_PER_REEL) game.press('ball');
  assert.equal(game.mode, 'draft');
  const m = game.menu();
  assert.equal(m.items.filter((i) => i.perk).length, 3);
  game.press('ball'); // too soon: the draft is still sliding in
  assert.equal(game.mode, 'draft');
  wait(1);
  game.press('flat');
  game.press('ball');
  // then the choice of bench for the next reel
  assert.equal(game.mode, 'branch');
  wait(0.3);
  game.press('ball'); // as it comes
  assert.equal(game.mode, 'play');
  assert.equal(Object.keys(s.perks).length, 1);
  assert.equal(game.waiting, true, 'the shutter holds until your next pick');
});

test('branching reels: a wild bench is rebuilt tighter and pays half again', () => {
  const { game, wait } = rig();
  game.choose('act1');
  wait(0.5);
  const s = game.run;
  flatten(s, 300);
  while (s.step < SHOTS_PER_REEL) game.press('ball');
  wait(1);
  game.press('ball'); // a tool
  assert.equal(game.mode, 'branch');
  wait(0.3);
  const before = s.cols.length;
  game.choose('bench_wild');
  assert.equal(game.mode, 'play');
  assert.equal(s.branch, 'wild');
  assert.equal(s.branchReel, 2);
  assert.ok(s.cols.length > s.pos + 30, 'the bench ahead was rebuilt');
  assert.ok(before > 0);
  // the rebuilt bench is not the flattened one any more
  assert.ok(s.cols.slice(s.pos + 3, s.pos + 30).some((c) => c.tile !== T.FLOOR));
  assert.equal(game.rec, null, 'a branched take no longer fits the seed, so no ghost');
});

test('pausing stops the shutter, and quitting goes back to the title', () => {
  const { game, wait } = rig();
  game.choose('act1');
  wait(0.5);
  flatten(game.run);
  game.press('ball');
  game.back();
  assert.equal(game.mode, 'paused');
  const step = game.run.step;
  wait(3);
  assert.equal(game.run.step, step);
  game.choose('resume');
  assert.equal(game.mode, 'play');
  game.back();
  game.choose('quit');
  assert.equal(game.mode, 'title');
});

test('a finished take pays kiln coins into the save, and the shop spends them', () => {
  const { game, wait, mem } = rig();
  game.choose('act1');
  wait(0.5);
  const s = game.run;
  s.score = 20000;
  s.mass = 1;
  s.cols[s.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
  game.press('ball'); // sliced to nothing
  assert.equal(game.mode, 'over');
  assert.ok(game.earned >= 20);
  assert.equal(mem.save.coins, game.earned);
  assert.equal(mem.save.best, s.score);
  game.press('ball'); // too soon after the cut
  assert.equal(game.mode, 'over');
  wait(1.5);
  game.choose('shop');
  assert.equal(game.mode, 'shop');
  mem.save.coins = Math.max(mem.save.coins, 40);
  const before = mem.save.coins;
  game.choose('buy_clay');
  assert.equal(mem.save.upg.clay, 1);
  assert.equal(mem.save.coins, before - 30);
  game.choose('back');
  assert.equal(game.mode, 'over', 'back to the cut slate it came from');
  game.choose('again');
  wait(0.5);
  assert.equal(game.run.mass, 5, 'the upgrade is in the next take');
});

test('reaching reel 4 unlocks Act II for good, and a later act starts with tools to pick', () => {
  const { game, wait, mem } = rig();
  game.choose('act1');
  wait(0.5);
  const s = game.run;
  s.step = s.pos = 3 * SHOTS_PER_REEL - 1;
  s.boss = null;
  flatten(s, 60);
  game.press('ball');
  assert.equal(mem.save.act, 2);
  assert.ok(game.toasts.some((t) => /Act II/.test(t.text)));
  assert.ok(skinUnlocked(mem.save, 'porcelain'));
  game.back(); // in the draft, back does nothing harmful
  wait(1);
  // start over from Act II
  game.mode = 'title';
  game.choose('act2');
  wait(0.5);
  assert.equal(game.mode, 'draft');
  assert.equal(game.run.startReel, 4);
  wait(1);
  game.press('ball');
  game.press('ball'); // a double tap doesn't skip the second pick
  assert.equal(game.mode, 'draft');
  wait(0.3);
  game.press('ball');
  assert.equal(game.mode, 'play');
  assert.equal(Object.keys(game.run.perks).length, 2);
});

test('the clay colour cycles through what you have unlocked', () => {
  const { game, mem } = rig({ save: { act: 3, kiln: 30, won: false, cleanEscape: false, upg: {} } });
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    game.choose('skin');
    seen.add(mem.save.skin);
  }
  assert.deepEqual([...seen].sort(), ['porcelain', 'stoneware', 'terracotta']);
  assert.equal(SKINS.length, 5);
});

test('an old save from the second take carries over', () => {
  const { game } = rig({ best: 4321, kiln: 7, take: 9 });
  assert.equal(game.save.best, 4321);
  assert.equal(game.save.kiln, 7);
  assert.equal(game.save.take, 9);
  assert.equal(game.save.coins, 0);
});

test('help pages flip and close back to the title', () => {
  const { game } = rig();
  game.choose('help');
  assert.equal(game.mode, 'help');
  game.press('flat');
  assert.equal(game.page, 1);
  game.press('spring');
  assert.equal(game.page, 0);
  game.press('ball');
  assert.equal(game.mode, 'title');
});

test('notebook goals pay their coins once, with a toast', () => {
  const { game, wait, mem } = rig();
  game.choose('act1');
  wait(0.5);
  const s = game.run;
  flatten(s);
  s.cols[s.pos + 1] = { tile: T.BOARD, item: null, phase0: 0 };
  s.heat = 90;
  s.form = s.ground = 'flat';
  game.press('flat'); // a perfect, bone-dry pot
  assert.ok(mem.save.goals.pot && mem.save.goals.perfect);
  const coins = mem.save.coins;
  assert.equal(coins, GOALS.find((g) => g.id === 'pot').coins + GOALS.find((g) => g.id === 'perfect').coins);
  assert.ok(game.toasts.some((t) => /Notebook/.test(t.text)));
  game.press('ball');
  assert.equal(mem.save.coins, coins, 'no paying twice');
});

test('the daily take uses the date for its bench, skips upgrades, and keeps its own best', () => {
  const { game, wait, mem } = rig({ save: { upg: { clay: 2 }, coins: 0, act: 1 } });
  assert.equal(dailySeed('2026-12-22'), dailySeed('2026-12-22'));
  assert.notEqual(dailySeed('2026-12-22'), dailySeed('2026-12-23'));
  game.choose('daily');
  wait(0.5);
  assert.equal(game.run.seed, dailySeed('2026-12-22'));
  assert.equal(game.run.mass, 4, 'no shop upgrades in the daily take');
  game.run.score = 777;
  game.run.mass = 1;
  game.run.cols[game.run.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
  game.press('ball');
  assert.equal(mem.save.daily.best, game.run.score);
  assert.ok(game.run.score >= 777);
  assert.equal(mem.save.daily.date, '2026-12-22');
  assert.ok(mem.save.goals.daily);
  game.mode = 'takes';
  const row = game.menu().items.find((i) => i.id === 'daily');
  assert.match(row.label, /Dec 22/);
  assert.match(row.sub, /best/);
});

test('the notebook opens from the title, turns to the letters, and closes', () => {
  const { game } = rig();
  game.choose('notebook');
  assert.equal(game.mode, 'notebook');
  assert.equal(game.ui(false).goals.length, GOALS.length);
  game.press('flat');
  assert.equal(game.mode, 'notebook');
  assert.equal(game.page, 1);
  assert.equal(game.ui(false).letters.length, 3, 'the letters read so far');
  game.press('flat');
  assert.equal(game.page, 2, 'the bonus scene page');
  game.press('ball'); // still locked: this closes the notebook
  assert.equal(game.mode, 'title');
});

test('a new player starts on the rehearsal, which never fires the shutter on its own', () => {
  const { game, wait, mem } = rig();
  const row = game.menu().items[game.sel];
  assert.equal(row.id, 'rehearsal');
  game.press('ball');
  wait(0.5);
  assert.equal(game.run.mode, 'rehearsal');
  game.press('ball');
  const step = game.run.step;
  wait(5);
  assert.equal(game.run.step, step, 'it waits for you');
  // walk it to the end the lazy way: plain rolls, with rewinds, can't finish it,
  // so jump to the last lesson
  const s = game.run;
  s.step = s.pos = s.finish - 2;
  game.press('ball');
  game.press('ball');
  assert.equal(game.mode, 'over');
  assert.equal(mem.save.rehearsed, true);
  assert.equal(mem.save.won, false, 'a rehearsal is not the campaign');
  assert.ok(mem.save.goals.rehearsal);
  assert.equal(game.menu().items[0].id, 'act1');
});

test('the bench editor edits, shares and loads codes, and plays what you built', () => {
  const { game, wait, mem } = rig();
  game.choose('editor');
  assert.equal(game.mode, 'editor');
  const e = game.edit;
  const n = e.cols.length;
  game.choose('col_0');
  game.choose('tile_wire');
  assert.equal(e.cols[0].tile, T.WIRE);
  game.choose('item_drop'); // nothing sits on a wire
  assert.equal(e.cols[0].item, null);
  game.press('spring'); // cursor right
  assert.equal(game.edit.cur, 1);
  game.choose('tile_press');
  game.choose('phase');
  assert.equal(game.edit.cols[1].phase0, 1);
  game.choose('ins');
  assert.equal(game.edit.cols.length, n + 1);
  game.choose('del');
  assert.equal(game.edit.cols.length, n);
  assert.match(mem.save.bench, /^KF1-WR1/, 'the bench is saved as you go');
  game.choose('share');
  assert.equal(game.codeBox.mode, 'share');
  assert.equal(game.codeBox.code, mem.save.bench);
  game.back();
  assert.equal(game.codeBox, null);
  game.choose('load');
  assert.equal(game.loadCode('nonsense'), false);
  assert.equal(game.loadCode('KF1-FFGFF'), true);
  assert.equal(game.edit.cols.length, 5);
  game.choose('play');
  wait(0.5);
  assert.equal(game.mode, 'play');
  assert.equal(game.run.mode, 'custom');
  while (game.mode === 'play') game.press(game.run.pos === game.run.start + 7 + 1 ? 'flat' : 'ball');
  assert.equal(game.run.cause, 'cleared');
  wait(1.5);
  game.choose('editor');
  assert.equal(game.mode, 'editor');
});

test('wrapping the campaign plays the closing scene, then the wrap slate', () => {
  const { game, wait } = rig();
  game.choose('act1');
  wait(0.5);
  const s = game.run;
  s.step = s.pos = CAMPAIGN_REELS * SHOTS_PER_REEL - 1;
  s.kiln = s.gallery = null;
  flatten(s, 30);
  game.press('ball');
  assert.equal(game.mode, 'letter', "the potter's last letter comes first");
  assert.equal(game.ui(false).letter.id, 'end');
  wait(1);
  game.press('ball');
  assert.equal(game.mode, 'ending');
  game.press('ball'); // too early to skip
  assert.equal(game.mode, 'ending');
  wait(2);
  game.press('ball');
  assert.equal(game.mode, 'bonus', 'the first wrap plays the bonus scene after the credits');
  assert.equal(game.save.bonus, true);
  wait(2);
  game.press('ball');
  assert.equal(game.mode, 'over');
});

test('the bonus scene plays once after the credits, then from the notebook whenever you like', async () => {
  const { BONUS_SECS } = await import('../src/game.js');
  const { game, wait } = rig({ save: { letters: READ, bonus: true, bonusSeen: true, act: 5, won: true } });
  game.choose('notebook');
  game.press('flat');
  game.press('flat');
  assert.equal(game.page, 2);
  assert.equal(game.ui(false).bonus, true);
  game.press('ball');
  assert.equal(game.mode, 'bonus');
  wait(BONUS_SECS + 0.5);
  assert.equal(game.mode, 'notebook', 'it ends back on its page');
  assert.equal(game.page, 2);
  game.choose('bonus');
  assert.equal(game.mode, 'bonus');
  wait(2);
  game.back();
  assert.equal(game.mode, 'notebook');
});

test('five acts on the title, and a save from before Acts IV and V that wrapped the campaign opens Act IV', () => {
  const { game } = rig({ save: { v: 3, act: 3, won: true, letters: READ } });
  const ids = game.menu().items.map((i) => i.id);
  for (const a of ['act1', 'act2', 'act3', 'act4', 'act5']) assert.ok(ids.includes(a), a);
  assert.equal(game.menu().items.find((i) => i.id === 'act4').locked, false);
  assert.equal(game.menu().items.find((i) => i.id === 'act5').locked, true);
  game.choose('takes');
  assert.equal(game.menu().items.find((i) => i.id === 'endless').locked, false, 'Overtime stays open');
  assert.equal(game.save.bonus, false, 'the bonus scene waits for all five acts');
});

test('starting at Act V deals the tools of four acts, and the new acts have their own music and letters', async () => {
  const { themeFor, letterFor } = await import('../src/game.js');
  const { newRun } = await import('../src/rules.js');
  const { game, wait } = rig({ save: { act: 5, letters: { ...READ, act4: true, act5: true } } });
  game.choose('act5');
  wait(0.5);
  assert.equal(game.mode, 'draft');
  assert.equal(game.run.draftsOwed, 8);
  assert.equal(themeFor('play', newRun(1, { startReel: 10 })), 'act4');
  assert.equal(themeFor('play', newRun(1, { startReel: 13 })), 'act5');
  assert.equal(themeFor('play', newRun(1, { startReel: 12 })), 'caster');
  assert.equal(themeFor('play', newRun(1, { startReel: 15 })), 'gallery');
  assert.equal(letterFor(10), 'act4');
  assert.equal(letterFor(13), 'act5');
  assert.equal(letterFor(11), null);
});


test('the soundtrack follows the screen: acts, bosses, rehearsal, ending', async () => {
  const { themeFor } = await import('../src/game.js');
  const { newRun } = await import('../src/rules.js');
  const { THEMES, degree } = await import('../src/music.js');
  assert.equal(themeFor('title', null), 'title');
  assert.equal(themeFor('play', newRun(1)), 'act1');
  assert.equal(themeFor('play', newRun(1, { startReel: 4 })), 'act2');
  assert.equal(themeFor('play', newRun(1, { startReel: 7 })), 'act3');
  assert.equal(themeFor('play', newRun(1, { startReel: 3 })), 'pugmill');
  assert.equal(themeFor('play', newRun(1, { startReel: 6 })), 'director');
  assert.equal(themeFor('play', newRun(1, { startReel: 9 })), 'kiln');
  assert.equal(themeFor('play', newRun(1, { mode: 'rehearsal' })), 'rehearsal');
  assert.equal(themeFor('ending', null), 'ending');
  assert.equal(themeFor('over', null), null);
  for (const [id, th] of Object.entries(THEMES)) {
    assert.equal(th.melody.length, 32, id);
    assert.equal(th.chords.length, 4, id);
    assert.ok(typeof th.melody[0] === 'number', `${id} starts on a note`);
  }
  assert.equal(degree(THEMES.act1, 7), THEMES.act1.root + 12);
});

test('the intro plays at launch and any tap skips it', () => {
  const mem = {};
  const store = { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => (mem[k] = v) };
  const sounds = [];
  const sound = { wake() {}, play: (n) => sounds.push(n), shot() {}, setMuted() {}, setMusic() {} };
  const view = { reset() {}, onShot() {}, wipe() {}, nudge() {}, onPerk() {} };
  let now = 1;
  const game = new Game({ store, view, sound, seed: 5, clock: () => now, intro: true });
  assert.equal(game.mode, 'intro');
  for (let i = 0; i < 40; i++) {
    now += 0.05;
    game.tick(0.05);
  }
  assert.ok(sounds.includes('squish'), 'the pinch makes a sound');
  game.press('ball');
  assert.equal(game.mode, 'title');
  const g2 = new Game({ store, view, sound, seed: 5, clock: () => now, intro: true });
  for (let i = 0; i < 140; i++) {
    now += 0.05;
    g2.tick(0.05);
  }
  assert.equal(g2.mode, 'title', 'and it ends on its own');
});

test('the flipbook plays back the take and can be stepped through', async () => {
  const flip = { frames: [], count: 0, reset() { this.frames = []; this.count = 0; } };
  const mem = { save: { letters: READ } };
  const store = { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => (mem[k] = v) };
  const sound = { wake() {}, play() {}, shot() {}, setMuted() {}, setMusic() {} };
  const view = { reset() {}, onShot() {}, wipe() {}, nudge() {}, onPerk() {} };
  let now = 1;
  const game = new Game({ store, view, sound, seed: 5, clock: () => now, flip });
  const wait = (sec) => {
    for (let i = 0; i < sec * 20; i++) {
      now += 0.05;
      game.tick(0.05);
    }
  };
  game.choose('act1');
  wait(0.5);
  flip.frames = Array.from({ length: 10 }, (_, i) => i);
  flip.count = 10;
  game.run.mass = 1;
  game.run.cols[game.run.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
  game.press('ball');
  wait(1.5);
  const row = game.menu().items.find((i) => i.id === 'flipbook');
  assert.ok(row, 'the cut slate offers the flipbook');
  game.choose('flipbook');
  assert.equal(game.mode, 'flipbook');
  wait(0.5);
  assert.ok(game.flipIdx > 0, 'it plays at 12 frames a second');
  game.press('ball'); // pause
  const at = game.flipIdx;
  game.press('spring');
  assert.equal(game.flipIdx, (at + 1) % 10);
  game.press('flat');
  game.press('flat');
  assert.equal(game.flipIdx, (at + 9) % 10);
  game.choose('gif');
  assert.equal(game.gifWanted, true);
  game.back();
  assert.equal(game.mode, 'over');
});

// ------------------------------------------------------------------ seventh take

test('every take is written down as a ghost, and the best one is kept', () => {
  const { game, wait, mem } = rig();
  game.choose('act1');
  wait(0.5);
  flatten(game.run);
  for (let i = 0; i < 20; i++) game.press(i % 3 ? 'ball' : 'coil');
  game.run.mass = 1;
  game.run.cols[game.run.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
  game.press('ball');
  assert.equal(game.mode, 'over');
  const best = mem.save.ghosts.best;
  assert.match(best, /^KG1-c/);
  wait(1.5);
  assert.ok(game.menu().items.some((i) => i.id === 'ghostcode'));
  game.choose('ghostcode');
  assert.equal(game.codeBox.code, best);
});

test('racing your best take runs the same bench with the ghost alongside', () => {
  const { game, wait } = rig();
  game.choose('act1');
  wait(0.5);
  flatten(game.run);
  const seed = game.run.seed;
  for (let i = 0; i < 12; i++) game.press('ball');
  game.run.mass = 1;
  game.run.cols[game.run.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
  game.press('ball');
  wait(1.5);
  game.choose('quit');
  game.choose('ghosts');
  assert.equal(game.mode, 'ghosts');
  game.choose('race_best');
  wait(0.5);
  assert.equal(game.mode, 'play');
  assert.equal(game.run.seed, seed);
  const gh = game.ui(false).ghost;
  assert.equal(gh.who, 'your best');
  assert.equal(gh.form, 'ball');
  flatten(game.run);
  game.press('ball');
  assert.ok(Number.isFinite(game.ui(false).ghost.lead));
  game.run.mass = 1;
  game.run.cols[game.run.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
  game.press('ball');
  assert.ok(game.raced);
  assert.ok(game.toasts.some((t) => /your best/.test(t.text)));
});

test("a friend's ghost code is raced from the ghost menu; junk is refused", () => {
  const { game, wait, sounds } = rig();
  game.choose('ghosts');
  game.choose('race_code');
  assert.equal(game.codeBox.what, 'ghost');
  assert.equal(game.loadCode('nonsense'), false);
  assert.ok(sounds.includes('nope'));
  assert.equal(game.loadCode('KG1-x1.1.FFOFF.B4C.0'), true);
  wait(0.5);
  assert.equal(game.mode, 'play');
  assert.equal(game.run.mode, 'custom');
  assert.equal(game.ui(false).ghost.who, 'your friend');
});

test("the potter's letters: the first at the start, the next when Act II begins", () => {
  const { game, wait, mem } = rig({ save: {} });
  game.choose('act1');
  wait(0.5);
  assert.equal(game.mode, 'letter');
  assert.equal(game.ui(false).letter.id, 'act1');
  game.press('ball'); // a beat before it can close
  assert.equal(game.mode, 'letter');
  wait(1);
  game.press('ball');
  assert.equal(game.mode, 'play');
  assert.equal(mem.save.letters.act1, true);
  const s = game.run;
  flatten(s, 4 * SHOTS_PER_REEL);
  s.boss = null;
  s.step = s.pos = 3 * SHOTS_PER_REEL - 1;
  game.press('ball');
  assert.equal(game.mode, 'draft');
  wait(1);
  game.press('ball');
  assert.equal(game.mode, 'branch');
  wait(0.3);
  game.press('ball');
  assert.equal(game.mode, 'letter');
  assert.equal(game.ui(false).letter.id, 'act2');
  // read once: it doesn't come back next take
  wait(1);
  game.press('ball');
  game.back();
  game.choose('restart');
  wait(0.5);
  assert.equal(game.mode, 'play');
});

test('sound effects, music and vibration start off, and each switches on and off', () => {
  const { game, wait, mem } = rig();
  const buzz = [];
  game.onHaptic = (k) => buzz.push(k);
  // a new player hears and feels nothing until they turn it on
  assert.equal(game.muted, true);
  assert.equal(game.save.music, false);
  assert.equal(game.save.vibrate, false);
  game.choose('act1');
  wait(0.5);
  flatten(game.run);
  game.run.cols[game.run.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
  game.press('ball');
  assert.deepEqual(buzz, [], 'no buzz with vibration off');
  // switched on from the pause menu
  game.back();
  const ids = game.menu().items.map((i) => i.id);
  for (const id of ['sound', 'music', 'vibrate', 'options']) assert.ok(ids.includes(id), id);
  for (const id of ['sound', 'music', 'vibrate']) game.choose(id);
  assert.equal(game.muted, false);
  assert.equal(mem.muted, false);
  assert.equal(mem.save.music, true);
  assert.equal(mem.save.vibrate, true);
  game.choose('resume');
  game.run.cols[game.run.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
  game.press('ball');
  assert.ok(buzz.includes('hit'));
  // and off again from the options on the title
  game.back();
  game.choose('quit');
  game.choose('options');
  assert.equal(game.mode, 'options');
  for (const id of ['sound', 'music', 'vibrate']) game.choose(id);
  assert.equal(mem.muted, true);
  assert.equal(mem.save.music, false);
  assert.equal(mem.save.vibrate, false);
  game.choose('back');
  assert.equal(game.mode, 'title');
});

test("a player's saved sound choices win over the new defaults", () => {
  const { game } = rig({ muted: false, save: { music: true, vibrate: true, letters: READ } });
  assert.equal(game.muted, false);
  assert.equal(game.save.music, true);
  assert.equal(game.save.vibrate, true);
});

test('colours, motion and a slower shutter are saved, and the shutter setting reaches the take', () => {
  const { game, wait, mem } = rig();
  game.choose('options');
  game.choose('palette');
  assert.equal(mem.save.palette, 'deutan');
  game.choose('palette');
  assert.equal(game.ui(false).palette, 'tritan');
  assert.equal(game.ui(false).calm, false);
  game.choose('motion');
  assert.equal(game.ui(false).calm, true);
  game.choose('slow');
  assert.equal(mem.save.slow, 1.5);
  game.choose('back');
  game.choose('act1');
  wait(0.5);
  assert.equal(game.run.slow, 1.5);
});

test('the device setting for reduced motion is followed until the player picks', async () => {
  const mem = {};
  const store = { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => (mem[k] = v) };
  const sound = { wake() {}, play() {}, shot() {}, setMuted() {}, setMusic() {} };
  const view = { reset() {}, onShot() {}, wipe() {}, nudge() {}, onPerk() {} };
  const game = new Game({ store, view, sound, calm: true });
  assert.equal(game.calm, true);
  game.choose('options');
  game.choose('motion');
  assert.equal(game.calm, false);
});

test('the coil button: a shape in a take, the options on the title, a way back elsewhere', () => {
  const { game, wait } = rig();
  assert.equal(game.buttons().coil[0], '⚙ OPTIONS');
  game.press('coil');
  assert.equal(game.mode, 'options');
  game.press('coil');
  assert.equal(game.mode, 'title');
  game.choose('act1');
  wait(0.5);
  flatten(game.run);
  game.press('coil');
  assert.equal(game.run.form, 'coil');
});

// ------------------------------------------------------------------ eighth take: saves

test('a save from the sixth take loads, keeping its sound choice and gaining the new parts', () => {
  const sixth = { v: 3, coins: 40, upg: { clay: 1 }, act: 2, won: false, skin: 'porcelain', best: 9000, bestEndless: 0, kiln: 12, take: 7, goals: { pot: true }, daily: { date: '2026-12-21', best: 300 }, rehearsed: true, bench: 'KF1-FFWFF', music: true };
  const { game } = rig({ save: sixth, muted: false });
  assert.equal(game.save.music, true);
  assert.equal(game.muted, false);
  assert.equal(game.save.vibrate, false, 'vibration is new, so it starts off');
  assert.equal(game.save.coins, 40);
  assert.equal(game.save.skin, 'porcelain');
  assert.deepEqual(game.save.ghosts, { best: '', daily: { date: '', code: '' } });
  assert.deepEqual(game.save.letters, {});
  assert.equal(game.menu().items.find((i) => i.id === 'act2').locked, false);
});

test('a damaged save falls back to safe values instead of breaking the game', () => {
  const junk = { slow: 'fast', palette: 42, motion: 'wobbly', music: 'yes', coins: 'lots', letters: 'x', ghosts: null, bench: 5, daily: null, goals: null, upg: null };
  const { game, wait } = rig({ save: junk });
  assert.equal(game.save.slow, 1);
  assert.equal(game.save.palette, 'standard');
  assert.equal(game.save.motion, null);
  assert.equal(game.save.music, true);
  assert.equal(game.save.coins, 0);
  assert.equal(typeof game.save.bench, 'string');
  game.choose('act1');
  wait(0.5);
  wait(1);
  game.press('ball');
  assert.ok(game.mode === 'play' || game.mode === 'letter');
  assert.ok(Number.isFinite(game.run.score));
  game.choose('ghosts');
});

// ------------------------------------------------------------------ the opening film

function launch(saved = { save: { letters: READ } }, opts = {}) {
  const mem = { ...saved };
  const store = { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => (mem[k] = v) };
  const sounds = [];
  const sound = { wake() {}, play: (n) => sounds.push(n), shot() {}, setMuted() {}, setMusic() {} };
  const view = { reset() {}, onShot() {}, wipe() {}, nudge() {}, onPerk() {} };
  let now = 1;
  const game = new Game({ store, view, sound, seed: 5, clock: () => now, intro: true, leader: true, ...opts });
  const wait = (sec) => {
    for (let i = 0; i < sec * 20; i++) {
      now += 0.05;
      game.tick(0.05);
    }
  };
  return { game, mem, sounds, wait };
}

test('the game opens with a film leader, plays itself, then pinches Slip out of clay', async () => {
  const { SCENES, LEADER_SECS } = await import('../src/demo.js');
  const { game, mem, sounds, wait } = launch();
  assert.equal(game.mode, 'leader');
  wait(3.05);
  assert.equal(sounds.filter((x) => x === 'tick').length, 3, 'a tick on 3, 2 and 1');
  const seen = new Set();
  let shots = 0;
  let last = -1;
  for (let i = 0; i < LEADER_SECS * 20 && game.mode === 'leader'; i++) {
    wait(0.05);
    if (game.leader) seen.add(game.leader.scene);
    if (game.run.step !== last) shots++;
    last = game.run.step;
    if (game.leader && game.leader.scene >= 0) assert.ok(game.run.alive, `the demo survives scene ${game.leader.scene}`);
  }
  assert.equal(seen.size, SCENES.length, 'every scene plays');
  assert.ok(shots > 20, 'the demo really plays');
  assert.equal(game.mode, 'intro');
  // playing itself left no mark on the save
  const sv = mem.save || {};
  assert.ok(!sv.best && !sv.kiln, 'no score or pots saved from the demo');
});

test('a tap skips the opening film straight to the title', () => {
  const { game, wait } = launch();
  wait(0.5);
  game.press('ball');
  assert.equal(game.mode, 'title');
  assert.equal(game.run.mode, 'campaign');
});

test('reduced motion, or the switch in the options, leaves the film out', () => {
  assert.equal(launch(undefined, { calm: true }).game.mode, 'intro');
  assert.equal(launch({ save: { leader: false, letters: READ } }).game.mode, 'intro');
  const { game, mem, wait } = launch();
  wait(0.5);
  game.press('ball');
  game.choose('options');
  assert.ok(game.menu().items.some((i) => i.id === 'leader'));
  game.choose('leader');
  assert.equal(mem.save.leader, false);
});

test('the title left alone plays the film again, and a tap comes back', async () => {
  const { ATTRACT_SECS } = await import('../src/game.js');
  const { game, wait } = launch();
  wait(0.5);
  game.press('ball'); // skip at launch
  assert.equal(game.mode, 'title');
  wait(ATTRACT_SECS - 5);
  game.press('flat'); // moving through the menu keeps it awake
  wait(10);
  assert.equal(game.mode, 'title');
  wait(ATTRACT_SECS - 9);
  assert.equal(game.mode, 'leader');
  assert.equal(game.leader.attract, true);
  wait(2);
  game.press('ball');
  assert.equal(game.mode, 'title');
  // left to run, it ends back on the title rather than the clay pinch
  wait(ATTRACT_SECS + 1);
  assert.equal(game.mode, 'leader');
  wait(40);
  assert.equal(game.mode, 'title');
});

test('the idle replay keeps quiet: no shot sounds while nobody is playing', () => {
  const shotsHeard = [];
  const mem = { save: { letters: READ } };
  const store = { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => (mem[k] = v) };
  const sound = { wake() {}, play() {}, shot: (ev) => shotsHeard.push(ev), setMuted() {}, setMusic() {} };
  const view = { reset() {}, onShot() {}, wipe() {}, nudge() {}, onPerk() {} };
  let now = 1;
  const game = new Game({ store, view, sound, seed: 5, clock: () => now });
  for (let i = 0; i < 70 * 20; i++) {
    now += 0.05;
    game.tick(0.05);
  }
  assert.ok(game.leader?.attract || game.mode === 'title');
  assert.equal(shotsHeard.length, 0);
});

// shoot until the take reaches `step`, refusing to spin if the game leaves play
function shootTo(game, s, step, form = 'ball') {
  for (let guard = 0; s.step < step && s.alive; guard++) {
    assert.ok(guard < 400 && game.mode === 'play', `stuck in ${game.mode} at ${s.step}`);
    game.press(typeof form === 'function' ? form(s) : form);
  }
}

test('the draft offers a dare for the next reel: taking it keeps the draft open, a tool closes it', () => {
  const { game, wait } = rig();
  game.choose('act1');
  wait(0.5);
  const s = game.run;
  flatten(s, 300);
  shootTo(game, s, SHOTS_PER_REEL);
  wait(1);
  const items = game.menu().items;
  const dare = items.find((i) => i.id === 'dare');
  assert.ok(dare && !dare.on && /^Take a dare/.test(dare.label));
  game.sel = items.indexOf(dare);
  game.press('ball');
  assert.equal(game.mode, 'draft', 'the dare keeps the draft open');
  assert.equal(s.dare.reel, 2);
  assert.ok(game.menu().items.find((i) => i.id === 'dare').on);
  game.press('ball'); // and again drops it
  assert.equal(s.dare, null);
  game.press('ball');
  game.sel = 0;
  game.press('ball'); // take a tool
  assert.equal(game.mode, 'branch');
  wait(0.3);
  game.press('ball');
  assert.equal(game.mode, 'play');
  assert.equal(s.dare.reel, 2, 'the dare rides into the reel');
});

test('a kept dare pays and the draft follows; a broken one costs the tool pick', () => {
  // the kiln is kept from firing Slip so the reel can be played out with one shape
  const cool = (f) => (s) => ((s.heat = 10), typeof f === 'function' ? f(s) : f);
  for (const [id, form, kept] of [['round', cool('ball'), true], ['round', cool((s) => (s.step === SHOTS_PER_REEL + 3 ? 'flat' : 'ball')), false]]) {
    const { game, wait } = rig();
    game.choose('act1');
    wait(0.5);
    const s = game.run;
    flatten(s, 300);
    shootTo(game, s, SHOTS_PER_REEL);
    wait(1);
    game.sel = 0;
    game.press('ball');
    wait(0.3);
    game.press('ball'); // the bench as it comes
    assert.equal(game.mode, 'play');
    s.dare = { id, reel: 2, broken: false, pots: 0 };
    shootTo(game, s, 2 * SHOTS_PER_REEL, form);
    assert.ok(s.alive);
    assert.equal(s.daresWon, kept ? 1 : 0);
    // a broken dare costs the tool pick; the choice of bench still comes
    assert.equal(game.mode, kept ? 'draft' : 'branch');
  }
});

test('a film can reshoots the frame that would end the take; without one, or by choice, it stands', () => {
  // with a can: the game stops at the brink, and a reshoot goes back a frame
  {
    const { game, wait } = rig();
    game.choose('act1');
    wait(0.5);
    const s = game.run;
    flatten(s, 300);
    s.cans = 1;
    s.mass = 1;
    s.cols[s.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
    const pos = s.pos;
    game.press('ball');
    assert.equal(game.mode, 'brink');
    assert.equal(s.alive, false);
    game.press('ball'); // reshoot
    assert.equal(game.mode, 'play');
    assert.equal(s.alive, true);
    assert.equal(s.pos, pos);
    assert.equal(s.cans, 0);
    assert.equal(s.mass, 1);
    assert.equal(game.rec.forms.length, 0, 'the ghost forgets the reshot frame');
    game.press('flat');
    assert.equal(s.alive, true, 'flat under the wire this time');
    assert.equal(s.reshoots, 1);
  }
  // letting it stand, or waiting too long, ends the take
  for (const how of ['coil', 'wait']) {
    const { game, wait } = rig();
    game.choose('act1');
    wait(0.5);
    const s = game.run;
    flatten(s, 300);
    s.cans = 1;
    s.mass = 1;
    s.cols[s.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
    game.press('ball');
    assert.equal(game.mode, 'brink');
    if (how === 'coil') game.press('coil');
    else wait(11);
    assert.equal(game.mode, 'over');
  }
  // no can, no brink
  {
    const { game, wait } = rig();
    game.choose('act1');
    wait(0.5);
    const s = game.run;
    flatten(s, 300);
    s.mass = 1;
    s.cols[s.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
    game.press('ball');
    assert.equal(game.mode, 'over');
  }
});

test('the clay colour you pick is the clay body you play, except in the daily take', () => {
  const { game, wait } = rig({ save: { letters: READ, act: 2, skin: 'porcelain' } });
  assert.match(game.menu().items.find((i) => i.id === 'skin').sub, /15%/);
  game.choose('act1');
  wait(0.5);
  assert.equal(game.run.body, 'porcelain');
  game.choose('quit');
  game.back();
  game.choose('quit');
  game.choose('daily');
  wait(0.5);
  assert.equal(game.run.body, 'terracotta');
});

test('more takes: a slate of its own, and locked takes refuse from anywhere', async () => {
  const { weekKey } = await import('../src/rules.js');
  const { game, wait, sounds } = rig();
  const ids = game.menu().items.map((i) => i.id);
  assert.ok(ids.includes('takes') && !ids.includes('daily'));
  game.choose('takes');
  assert.equal(game.mode, 'takes');
  const take = (id) => game.menu().items.find((i) => i.id === id);
  assert.ok(take('encore').locked && take('endless').locked && take('marathon').locked);
  assert.match(take('weekly').label, new RegExp(`week ${Number(weekKey('2026-12-22').slice(6))}`));
  game.choose('encore');
  game.choose('marathon');
  assert.equal(game.mode, 'takes');
  assert.equal(sounds.filter((s) => s === 'nope').length, 2);
  game.back();
  assert.equal(game.mode, 'title');
  game.choose('encore'); // not on this slate, still locked
  assert.equal(game.mode, 'title');
  game.choose('weekly');
  wait(0.5);
  assert.equal(game.mode, 'play');
  assert.ok(game.run.weekly && game.run.mode === 'custom');
});

test('an encore take, an endless kiln take and a weekly bench each keep their own best', () => {
  const { game, wait, mem } = rig({ save: { letters: READ, act: 5, won: true } });
  for (const [id, key] of [['encore', 'bestEncore'], ['marathon', 'bestKiln']]) {
    game.choose(id);
    wait(0.5);
    while (game.mode === 'draft') {
      wait(1);
      game.sel = 0;
      game.press('ball');
    }
    assert.equal(game.run.mode, id);
    game.run.perks = {};
    game.run.glaze = false;
    game.run.score = 4321;
    game.run.mass = 1;
    game.run.cols[game.run.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
    game.press('ball');
    assert.equal(game.mode, 'over');
    assert.equal(mem.save[key], game.run.score);
    assert.equal(mem.save.best, 0, 'not the campaign best');
    wait(2);
    game.choose('quit');
  }
  game.choose('weekly');
  wait(0.5);
  game.run.score = 777;
  game.run.mass = 1;
  game.run.cols[game.run.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
  game.press('ball');
  assert.equal(mem.save.weekly.week, '2026-W52');
  assert.ok(mem.save.weekly.best >= 777);
});

test('finishes for Slip come from notebook goals, and cycle on the title', async () => {
  const { FINISHES } = await import('../src/game.js');
  const goals = {};
  for (let i = 0; i < 9; i++) goals['g' + i] = true;
  const { game } = rig({ save: { letters: READ, goals, finish: 'lustre' } });
  assert.equal(game.save.finish, 'none', 'a finish not yet found falls back to plain');
  const row = () => game.menu().items.find((i) => i.id === 'finish');
  assert.match(row().label, /Plain/);
  game.choose('finish');
  assert.match(row().label, /Speckled/);
  game.choose('finish');
  assert.match(row().label, /Crackle/);
  game.choose('finish');
  assert.match(row().label, /Plain/, 'only three found so far');
  assert.equal(FINISHES.length, 6);
  assert.equal(game.ui(true).finish, 'none');
});

test('wrapping the encore skips the closing film and says so', () => {
  const { game, wait, mem } = rig({ save: { letters: READ, act: 5, won: true } });
  game.choose('encore');
  wait(0.5);
  while (game.mode === 'draft') {
    wait(1);
    game.sel = 0;
    game.press('ball');
  }
  const s = game.run;
  s.step = s.pos = 15 * SHOTS_PER_REEL - 2;
  flatten(s, 10);
  s.boss = s.gallery = s.director = s.kiln = s.caster = null;
  s.heat = 10;
  game.press('ball');
  game.press('ball');
  assert.equal(s.won, true);
  assert.equal(game.mode, 'over');
  assert.equal(mem.save.encoreWon, true);
});

test('film starts smooth, and stop-motion film is an option', () => {
  const { game } = rig();
  assert.equal(game.ui(true).film, 'smooth');
  game.choose('options');
  game.choose('film');
  assert.equal(game.save.film, 'stop');
  assert.equal(game.ui(true).film, 'stop');
  game.choose('film');
  assert.equal(game.save.film, 'smooth');
});

test('a tap while the clapperboard closes is kept and shot when the take starts', () => {
  const { game, wait } = rig();
  game.choose('act1');
  assert.equal(game.mode, 'clapping');
  const step = game.run.step;
  wait(game.clapUntil - game.clock() - 0.1);
  game.press('flat');
  wait(0.3);
  assert.equal(game.mode, 'play');
  assert.ok(game.run.step > step, 'the buffered tap took the first shot');
  assert.equal(game.run.form, 'flat');
});

test('beginner difficulty, shape hints and the rehearsal timed lap', () => {
  const { game, wait } = rig();
  game.choose('options');
  game.choose('diff');
  assert.equal(game.save.diff, 'beginner');
  game.choose('back');
  game.choose('act1');
  wait(1.2);
  assert.equal(game.run.diff, 'beginner');
  const ui = game.ui(true);
  assert.ok('advice' in ui);
  assert.equal(ui.clocked, true);
});

test('a coil press while the clapperboard closes is kept too', () => {
  const { game, wait } = rig();
  game.choose('act1');
  wait(game.clapUntil - game.clock() - 0.1);
  game.press('coil');
  wait(0.3);
  assert.equal(game.mode, 'play');
  assert.equal(game.run.form, 'coil');
});

test("director's cut: play on from an earlier frame, as practice", () => {
  const { game, wait } = rig();
  game.choose('act1');
  wait(1.2);
  const s = game.run;
  flatten(s, 40);
  for (let i = 0; i < 8; i++) {
    game.press('ball');
    wait(0.3);
  }
  // pretend the flipbook caught a picture of every shot
  game.flip = { frames: game.cuts.map((_, k) => ({ cut: k })), get count() { return this.frames.length; }, trimTo(c) { this.frames = this.frames.filter((f) => f.cut <= c); }, reset() {} };
  const at3 = JSON.parse(game.cuts[3].state);
  game.back();
  assert.equal(game.mode, 'paused');
  game.choose('flipbook');
  assert.equal(game.mode, 'flipbook');
  game.seekFlip(3);
  assert.equal(game.canPlayOn(), true);
  game.press('ball');
  assert.equal(game.mode, 'play');
  assert.equal(game.run.pos, at3.pos);
  assert.equal(game.run.score, at3.score);
  assert.equal(game.run.cut, true);
  assert.equal(game.cuts.length, 4);
  // a cut take ends with no coins or records
  const coins = game.save.coins;
  const best = game.save.best;
  game.run.mass = 1;
  game.run.cols[game.run.pos + 1] = { tile: 'wire', item: null, phase0: 0 };
  game.run.cans = 0;
  game.press('ball');
  wait(0.5);
  assert.equal(game.mode, 'over');
  assert.equal(game.save.coins, coins);
  assert.equal(game.save.best, best);
});

test('behind the scenes: the autopilot plays a take, and its takes are practice', () => {
  const { game, wait } = rig();
  game.choose('options');
  game.choose('studio');
  assert.equal(game.save.studio, true);
  game.choose('back');
  game.choose('act1');
  wait(1);
  game.toggleAutopilot();
  assert.equal(game.autopilot, true);
  assert.equal(game.run.cut, true);
  const step = game.run.step;
  wait(5);
  assert.ok(game.run.step > step + 3, 'the bot took shots on its own');
  const ui = game.ui(true);
  assert.equal(ui.studio, true);
  assert.equal(ui.seed, game.run.seed);
});
