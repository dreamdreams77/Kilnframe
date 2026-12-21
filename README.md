# Kilnframe

### a stop-motion clay runner

![Kilnframe title slate](docs/title.jpg)

You are **Slip**, a lump of fresh clay on a potter's bench, and you are being animated one frame at a time.
Nothing in the studio moves until the camera takes a shot. Each time you pick a shape, the shutter clicks,
the world steps forward exactly one frame, and every press, vent and flame snaps to its next pose.
Wait too long and the shutter fires anyway.

Meanwhile the kiln at the back of the room is always on. Heat hardens you, and harder clay scores more,
right up until it cracks or gets fired solid.

It runs in any modern browser, on desktop or phone, with no install and no build step.

| | |
|---|---|
| ![Morning light: soggy after a slip puddle](docs/reel1.jpg) | ![Golden hour: a bone-dry pot fired on the ware board](docs/reel3.jpg) |
| ![Blue dusk: coiled for a leap](docs/jump.jpg) | ![Lamp-lit night: glazed, heading for a spinning wheel](docs/reel5.jpg) |
| ![Stamped by a press](docs/stamp.jpg) | ![The cut slate shows the pots you fired](docs/cut.jpg) |

## How to play

Every input is a shape **and** a shot. Pick the shape Slip should be in for the next frame.

| Shape | Keys | Touch | What it does |
|---|---|---|---|
| ● **Ball** | → D L Enter 1 | tap the picture or **BALL** | The default lump. Rolls on, grabs water drops, clay scraps and glaze, soaks up slip puddles, and is the only shape that centres on a spinning wheel. |
| ▼ **Flat** | ↓ S J 2 | swipe down or **FLAT** | A pancake. Slides under cutting wires, bridges a one-frame gap, survives a press (and gets stamped for +100), skims slip puddles, and is how you press a pot onto a ware board. Soaks up nearly twice the heat from a hot plate, and gets flung off a spinning wheel. |
| ▲ **Spring** | ↑ W K Space 3 | swipe up or **SPRING** | A coil pot that leaps. Two frames in the air, lands on the third. Clears gaps, plates and vent flames, but wires still catch you. While airborne, your next pick chooses the shape you land in. |

**P** or **Esc** pauses, **M** mutes.

### The shutter

The iris at the top of the screen closes while you think. When it shuts, the frame is shot with
whatever shape you had. The camera ticks three times as it's about to fire. Every reel (48 frames)
the shutter gets faster. Shooting early pays a small quick-take bonus.

### Heat, the cones, and why you might want it

The three **witness cones** in the top right are how potters read a kiln: each one slumps over when
the heat passes its mark.

| Heat | Clay | Score |
|---|---|---|
| 0 to 39 | **Soft**, wet and shiny | x1 |
| 40 to 74 | **Leather-hard**, matte | x2 |
| 75 to 99 | **Bone-dry**, pale and cracking | x3, but changing shape or jumping cracks off a piece of you |
| 100 | **Fired** | the take is over |

Heat rises a little every frame and a lot on hot plates and vent flares. **Water drops** cool you
(more if you're flat when you soak them up). A drop sitting on a hot plate is the classic Kilnframe
trade: cool down, but take the sizzle to get it.

### Firing pots: the ware board

Near the end of every reel a **ware board** crosses the bench, with a chalk card that tells you what a pot
would be worth right now. Go **flat** onto it to pinch off a pot and fire it:

* it costs one pellet of clay (and won't take your last one),
* it pays `120 × reel` from leather-hard clay or `300 × reel` from bone-dry clay, doubled if you're glazed,
  and then multiplied by your streak like any bonus,
* and the dry skin goes with the pot, so it sheds 20 heat (leather-hard) or 40 (bone-dry).

Soft clay is too wet to fire. So the board asks a real question each reel: ride the heat up to bone-dry
for the big pot (and risk cracking when you go flat to press it), or bank early and safe. The pot stays
on the board as you pass, joins the shelf in the corner of the screen, and is counted in your kiln log
across takes.

### Glaze

From reel 2, little teal **glaze jars** sit on the bench. Roll or slide over one and Slip gets a glassy
coat. The coat **takes the next hit for you** (a wire, a press, a fall, a crack, a fling): it shatters
and you keep your clay, though the streak still resets. But glaze seals the clay, so **water drops only
cool you half as much** while you wear it. A glazed pot at the ware board is worth double.

### Quenching

Drinking a water drop while **bone-dry** is a quench: +40, and a big drop in heat. The thermal shock
**cracks a ball** (one pellet) but not a pancake, which spreads the shock out. So if you're riding the
heat, be flat before the drop, not as you reach it.

### Slip puddles and banding wheels

* **Slip puddle** (spilt liquid clay). Every shape is cooled by 10. A **ball** soaks it up for +1 clay but
  is **soggy for two frames**: too heavy to spring. A **pancake** skims it for +20 and stays light.
  Nothing on the bench ever needs a leap in the two frames after a puddle.
* **Banding wheel**. Four poses: still, still, **spin**, **spin** (pips on its foot, a dashed onion skin
  before it starts). On a spinning wheel a **ball** is centred for +60 (and 4 heat of friction), while a
  **pancake** is flung off for one pellet. It's the one hazard where flat is wrong.

### Commissions

Every reel chalks up one **job** under your score: bridge two gaps, slide under three wires, skim two
puddles, fire a pot, shoot 16 clean frames, quench while bone-dry, get stamped twice, centre on a wheel
twice, or fire a bone-dry pot. Finish it before the reel ends for `200 + 100 × reel` points. The job for
the next reel is shown with the reel's title card.

### Mass

The pellets under your score are how much clay Slip has left. Wires slice off one, presses and gaps
take two, bone-dry cracks and spinning wheels take one, and firing a pot costs one. **Clay scraps** and
**slip puddles** (rolled through) give one back (or points if you're full).
At zero you crumble.

### Scoring

Each frame pays `10 × heat multiplier`, plus bonuses (bridge +50, under a wire +30, stamped +100,
close shave past a moving press +25, clearing a gap in the air +15, centred +60, skim +20, quench +40,
and fired pots). Everything is then multiplied by
your **streak**: one more step for every 8 clean frames in a row, up to x5. Any damage resets it.

### Reading the bench

* **Chalk ticks** on the bench edge mark one frame of travel each, with a number every four.
* The **chalk bracket** marks the frame you're about to enter.
* Presses, vents and wheels show a dashed blue **onion skin** of their next pose, like an animator's light table.
  Press posts have four pips (up, lowering, **down**, rising) and a red chalk X appears on the bench when it'll be down next frame.
* The first time each kind of hazard comes up in your first couple of takes, a **chalk note** on the bench
  front says what it wants from you.
* Slip's eyes look at whatever is coming next, and its face reacts: a grin on a bonus, squeezed eyes when
  it's hurt, heavy lids when soggy or baking, a sweat bead near the top of the heat.

### Reels

| Reel | Light | New on the bench |
|---|---|---|
| 1 | Morning light | gaps, hot plates, cutting wires, slip puddles |
| 2 | Afternoon | presses, banding wheels, glaze jars |
| 3 | Golden hour | kiln vents, two-frame gaps, paired presses |
| 4 | Blue dusk | gap-then-plate, wire runs, puddle-then-gap, wheel runs |
| 5+ | Lamp-lit night | everything, faster |

Every reel ends with a ware board and comes with its own commission.

## The look

Everything is drawn live on a canvas, with no image files:

* **Clay** shapes are lumpy outlines that re-sculpt slightly every stop frame, lit by a key light from the
  window, a warm rim from the kiln, a soft core shadow, warm light bouncing up off the bench with
  occlusion where the clay meets it, a warm glow through thin, soft edges, a wet glint that dries off as
  Slip heats up, and a tiling thumbprint texture. Slip's colour shifts from wet terracotta to chalky
  bone-dry, a fine crackle spreads over it as it dries, and cracks (with pale chalky lips) and stamp
  spirals stay on the body. A glaze coat turns it glassy teal with the window reflected in it.
* **Sculpted detail**: thumb dents and a fold seam that turn a quarter turn each frame Slip rolls,
  rolling-pin ridges on the pancake, fingertip joins on every coil of the spring, and slip dripping off
  a soggy lump.
* **Squash, stretch and smears**: shape changes step through overshooting keys, and the first in-between
  of every move is a claymation **smear frame** that drags two thinning ghosts of clay behind Slip.
* **Shadows**: everything casts a soft shadow across the bench away from the key light (long at golden
  hour, short at noon) as well as a contact shadow, and the kiln throws warm light along the bench as you
  heat up. Slip leaves smears, slip streaks, bone-dry dust and stamped spirals on the frames it crosses.
* **Particles** are stepped at 12 fps: shaded clay crumbs that settle on the bench, droplets that ripple
  where they land, rising steam, glowing embers, glinting glaze shards, and gold sparks for fired pots.
* **Motion is stepped**: the world slides on 24 fps poses after each shot, squash-and-stretch keys and
  particles run at 12 fps, and nothing glides.
* **Depth** comes from six layers moving at different speeds: the sky in the windows, a soft-focus back
  wall of shelves and the kiln, the studio floor with clay sacks, a wheel and ware boards, the bench,
  the action, and blurred out-of-focus clutter right against the lens.
* **Camera feel**: film strip borders with sprockets that advance one hole per shot, a one-frame shutter
  blink and flash, gate weave, exposure flicker between frames, grain, a vignette, a light leak that
  burns across the frame as each new reel loads, and the odd hair caught in the gate.
* **Light changes every reel** from morning to night, and the kiln's glow (and its controller readout)
  climbs with your heat.

## Run it

It's a static site. Any web server works; ES modules just won't load from `file://`.

```bash
npm start            # serves on http://localhost:8080 (Node 18+, no dependencies)
# or
python3 -m http.server 8080
```

Add `?seed=1234` to the URL to replay the same bench layout.

To play on a phone, host it with GitHub Pages: repository **Settings → Pages → Deploy from a branch →
`main` / root**. The game will be at `https://<your-user>.github.io/<repo>/`.

## Tests

```bash
npm test
```

The rules are pure and deterministic, so the tests check each shape against each hazard, the heat and
scoring rules, the puddle, wheel, ware board, glaze, quench and commission rules, that every reel gets a
ware board with floor around it, that nothing after a puddle needs a leap, and run a simple bot across
40 seeds to make sure the generator never builds an impossible stretch.

## Layout

```
index.html        page, touch buttons, styles
src/rules.js      the game: shapes, hazards, heat, pots, glaze, commissions, level generation (no DOM)
src/render.js     the camera: room, bench, Slip, effects, HUD, slates
src/textures.js   procedural fingerprints, crackle, grain, clay lighting, cast shadows, pots, and the
                  pre-drawn parallax layers
src/audio.js      synthesized shutter, squish, sizzle, drip, glug, whirr, chime and shatter sounds
src/main.js       input, the shutter clock, title / play / cut screens
test/             node:test suite for the rules
tools/serve.mjs   tiny static server for local play
```

Kilnframe is an original game: its character, studio, art and rules were made for this project.
