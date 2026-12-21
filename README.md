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
| ![Morning light](docs/reel1.jpg) | ![Golden hour](docs/reel3.jpg) |
| ![Coiled for a leap](docs/jump.jpg) | ![Lamp-lit night](docs/reel5.jpg) |

## How to play

Every input is a shape **and** a shot. Pick the shape Slip should be in for the next frame.

| Shape | Keys | Touch | What it does |
|---|---|---|---|
| ● **Ball** | → D L Enter 1 | tap the picture or **BALL** | The default lump. Rolls on and grabs water drops and clay scraps. |
| ▼ **Flat** | ↓ S J 2 | swipe down or **FLAT** | A pancake. Slides under cutting wires, bridges a one-frame gap, survives a press (and gets stamped for +100). Soaks up nearly twice the heat from a hot plate. |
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

### Mass

The pellets under your score are how much clay Slip has left. Wires slice off one, presses and gaps
take two, and bone-dry cracks take one. **Clay scraps** on the bench give one back (or points if you're full).
At zero you crumble.

### Scoring

Each frame pays `10 × heat multiplier`, plus bonuses (bridge +50, under a wire +30, stamped +100,
close shave past a moving press +25, clearing a gap in the air +15). Everything is then multiplied by
your **streak**: one more step for every 8 clean frames in a row, up to x5. Any damage resets it.

### Reading the bench

* **Chalk ticks** on the bench edge mark one frame of travel each, with a number every four.
* The **chalk bracket** marks the frame you're about to enter.
* Presses and vents show a dashed blue **onion skin** of their next pose, like an animator's light table.
  Press posts have four pips (up, lowering, **down**, rising) and a red chalk X appears on the bench when it'll be down next frame.

### Reels

| Reel | Light | New on the bench |
|---|---|---|
| 1 | Morning light | gaps, hot plates, cutting wires |
| 2 | Afternoon | presses |
| 3 | Golden hour | kiln vents, two-frame gaps, paired presses |
| 4 | Blue dusk | gap-then-plate, wire runs |
| 5+ | Lamp-lit night | everything, faster |

## The look

Everything is drawn live on a canvas, with no image files:

* **Clay** shapes are lumpy outlines that re-sculpt slightly every stop frame, lit by a key light from the
  window, a warm rim from the kiln, a soft core shadow, a wet glint that dries off as Slip heats up,
  and a tiling thumbprint texture. Slip's colour shifts from wet terracotta to chalky bone-dry, and
  cracks and stamp spirals stay on the body.
* **Motion is stepped**: the world slides on 24 fps poses after each shot, squash-and-stretch keys and
  particles run at 12 fps, and nothing glides.
* **Depth** comes from six layers moving at different speeds: the sky in the windows, a soft-focus back
  wall of shelves and the kiln, the studio floor with clay sacks, a wheel and ware boards, the bench,
  the action, and blurred out-of-focus clutter right against the lens.
* **Camera feel**: film strip borders with sprockets that advance one hole per shot, a one-frame shutter
  blink and flash, gate weave, exposure flicker between frames, grain, and a vignette.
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
scoring rules, and run a simple bot across 40 seeds to make sure the generator never builds an
impossible stretch.

## Layout

```
index.html        page, touch buttons, styles
src/rules.js      the game: shapes, hazards, heat, scoring, level generation (no DOM)
src/render.js     the camera: room, bench, Slip, effects, HUD, slates
src/textures.js   procedural fingerprints, grain, and the pre-drawn parallax layers
src/audio.js      synthesized shutter, squish, sizzle and drip sounds
src/main.js       input, the shutter clock, title / play / cut screens
test/             node:test suite for the rules
tools/serve.mjs   tiny static server for local play
```

Kilnframe is an original game: its character, studio, art and rules were made for this project.
