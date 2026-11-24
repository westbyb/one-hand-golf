# Crew run sheet: One Hand Golf, first playable

Builds the game described in `DESIGN.md` in 6 phases, 13 workers. Start it from this folder with
`/crew crew.md`, or once crew mode is on, `master: run the sheet in crew.md`.

## For the master

- This file is a queue of tasks. Treat each task as if the user had typed it: use the given
  worker name, model and effort, and pass the text in its code block word for word as the task.
- **Phases are gates.** Start every task in a phase together. Start the next phase only when
  every worker of the current phase is merged. Do not ask the user between phases; just go on.
- If a worker ends blocked or stopped, hold the next phase, tell the user, and carry on once it
  is resolved. Workers still running in the same phase keep going.
- Where a task lists "Overlap", add that as the overlap line in the worker prompt.
- Setup is already done: git repo, `.claude/crew/config.json` and `playbook.md` are committed.
  Commands run in WSL (git and Node are only there). Until phase 1 merges there is no
  `package.json`, so check and test pass trivially: that is expected.
- After phase 6 merges, give the summary and **stay in crew mode**: the user will play the game
  and send tweaks. Use the playbook's Model guide for those. End only when the user types `end`.

| Phase | Workers | Runs |
|---|---|---|
| 1 | scaffold | alone |
| 2 | hole-gen, ball-physics, swing-input | together |
| 3 | renderer, round-rules | together |
| 4 | playable-loop, bot-playtest | together |
| 5 | putting-feel, menus-modes, audio-haptics, pwa-ship | together |
| 6 | first-pass-sweep | alone |

---

## Phase 1: skeleton and contracts

### scaffold — sonnet medium

```
Create the project skeleton for One Hand Golf. Read DESIGN.md section 10 (all of it) first.

Build:
- package.json with scripts: dev (vite), build (tsc --noEmit && vite build), preview, check
  (tsc --noEmit), test (tsc --noEmit && vitest run). Dev dependencies only: typescript, vite,
  vitest. No runtime dependencies. Run npm install and commit package-lock.json.
- tsconfig.json (strict, noUnusedLocals off for now, ES2022, bundler resolution) and
  vite.config.ts with base './' so dist works from any path.
- index.html: portrait mobile shell. Viewport meta with viewport-fit=cover and no user scaling, a
  full-screen canvas, an empty #hud root over it, and base CSS that stops scrolling, zooming,
  text selection and pull-to-refresh (touch-action: none, overscroll-behavior: none).
- src/core/types.ts: the full shared contracts. Start from the sketch in DESIGN.md 10.3 and
  flesh it out so later workers do not have to invent shared types: Vec2, Surface, Hole, Club,
  SwingResult, BallState, BallEvent (landed, bounced, hitTree, enteredWater with the crossing
  point, outOfBounds, holed, stopped), Rng, plus the function signatures as exported types.
  Comment each field with its unit.
- src/core/rng.ts: seeded PRNG (mulberry32 or similar) with hash(seed, n), float, int, range,
  pick, and fork(label) for independent streams. src/core/vec.ts: the usual 2D helpers.
  Unit tests for both (determinism, range bounds, fork independence).
- One folder per module from DESIGN.md 10.2 (gen, sim, input, game, bot, render, ui, audio), each
  with a one-line README.md saying what belongs there, so the layout exists from the start.
- src/main.ts: size the canvas to the screen with device pixel ratio capped at 2, handle resize,
  and draw a plain placeholder so the dev server shows something.

Done when: npm test and npm run build both pass in the worktree.
```

---

## Phase 2: the three pure cores (parallel, no shared files)

### hole-gen — opus high

```
Implement the procedural hole generator in src/gen. Read DESIGN.md section 6 (all) and 10.3.

Build generateHole(courseSeed, index), surfaceAt(hole, p) and greenSlopeAt(hole, p) exactly as
typed in src/core/types.ts, following the recipe in 6.2: par and length, centerline routing with
doglegs, corridor bounds, fairway ribbon, green shape with a smooth height field and a sensible
cup position, bunkers, water, trees, tee box, wind, then rasterise every shape into the surface
grid. Add the difficulty curve from 6.4 and the fairness checks from 6.3 with deterministic
retry (attempt number mixed into the seed) and the plain fallback template after 20 failures.
Every tunable number goes in src/gen/tuning.ts with a comment. Use only the seeded Rng: never
Math.random. Shapes should look natural (smoothed, slightly irregular outlines), not geometric.

Tests (keep the whole file under about 10 seconds):
- Same seed and index gives a deeply equal hole; different index gives a different one.
- Over 300 holes: par mix and length ranges match 6.2, never three equal pars in a row.
- Over 300 holes: every fairness check in 6.3 holds, the tee point is on Tee, the cup is on
  Green at least 4 yards from the green edge, and nothing is NaN.
- Average generation time is reasonable (log it; fail only if far over 50 ms per hole).

Stay inside src/gen. If a shared type needs a new field, add it to src/core/types.ts without
renaming or removing anything.
```

### ball-physics — sonnet high

```
Implement the shot and ball simulation in src/sim. Read DESIGN.md section 5 (all) and 10.3.

Build the club table (5.1), launchBall and stepBall as typed in src/core/types.ts, and a helper
simulateShot(...) that steps a ball at 120 Hz until it rests or is holed and returns the final
state, the events and a sampled path (the bot, the game rules and the renderer will use it).
Cover: flight with gravity, drag, wind scaled by height, and shape as a fading sideways
acceleration; bounce and roll per surface; green slope acting on a rolling ball; cup capture
with a capture speed and the slightly generous radius; lie modifiers from 5.3 including the
seeded random spread; tree canopies from 5.4; events for water entry (with the point where the
ball crossed in), out of bounds, tree hits, landing, stopping and holing. Every tunable number
goes in src/sim/tuning.ts with a comment. Deterministic: seeded Rng only.

Do not import from src/gen (it is being written in parallel). For tests, write a small fixture
builder in src/sim/testing.ts that makes simple Hole objects by hand: all fairway, a strip of
rough, a pond, a flat green, a tilted green, one tree.

Tests:
- Each club at full power, no wind, fairway lie: carry within 3% of the table in 5.1. Tune drag
  and launch values until this holds.
- More power goes further (monotonic). Headwind shortens, tailwind lengthens, crosswind drifts.
- Positive shape curves right, negative left, zero is straight.
- Rough and sand lies lose the stated distance. The ball rolls further on fairway than rough.
- Putting: on a flat green the distance is a smooth function of power; a slow ball at the cup
  drops, a fast one runs over; a tilted green bends the putt downhill.
- Water, out of bounds and tree events fire with sensible data. Same inputs give same outputs.

Stay inside src/sim. Additive changes to src/core/types.ts only.
```

### swing-input — opus medium

```
Implement the one-thumb swing recogniser in src/input. Read DESIGN.md sections 2, 4.1, 4.3, 4.4.
This gesture is the heart of the game, so favour forgiveness and predictability.

Build a pure SwingRecognizer state machine (idle, backswing, fired, cancelled) fed pointerDown,
pointerMove and pointerUp with x, y in CSS pixels, a timestamp and a pointer id. It exposes live
state for the UI every move (backswing percent, current flick angle, whether it is armed) and
produces a SwingResult (power, tempo, shape) when the swing fires, following 4.3: power from
pull distance, tempo multiplier from flick speed, shape from flick angle after subtracting the
hand bias and applying the dead zone. Cancel when the thumb lifts during the backswing without
an upward flick. Ignore every pointer id except the one that started the gesture. Add a putt
mode where shape is replaced by a small push or pull.

Also build a pure AimControl for the aim strip (4.4): horizontal drag distance to radians with
fine control, and a tap on either end nudging 1 degree. Put DOM wiring in one thin adapter file
(attach pointer listeners to an element, call the pure classes) and nothing else.

Every tunable number goes in src/input/tuning.ts with a comment: pull distance for 100%, minimum
flick speed, tempo curve, dead zone, angle for full shape, hand bias per hand, aim sensitivity.

Tests with synthetic traces: full straight swing; half swing; slow flick loses power; flick
angled left and right gives the right sign and size; angles inside the dead zone are straight;
hand bias shifts the result; lift during backswing cancels; lift before reaching the anchor
while moving up still fires; a jittery trace does not fire early; a second finger is ignored;
putt mode output; aim drag and nudge.

Stay inside src/input. Additive changes to src/core/types.ts only.
```

---

## Phase 3: picture and rules (parallel)

### renderer — opus medium

```
Implement the canvas renderer in src/render. Read DESIGN.md section 8 (all), 4.2 and 10.3.

Build:
- palette.ts with every colour and style number from 8.1 in one place.
- A bake step (8.3): draw a Hole's static ground into an offscreen canvas at about 4 px per
  yard (rough with fine noise, fairway with mow stripes, green with fringe, sand with a soft lip
  shadow, water gradient, tree ground shadows from one sun direction), plus a sharper bake of
  the green area for putting. Texture noise must be seeded from the hole so it never flickers.
- A Camera (8.2): world to screen and back with rotation so the aim direction is up, the ball
  anchored at about 58% of screen height, and smoothed modes for aiming (zoom fits the club
  distance), flight (follow with look-ahead), putting (zoomed) and overview (whole hole).
- A scene draw: baked ground, then pin and flag leaning with the wind, ball with a shadow that
  separates with height, tree canopies on top, the aim line and landing circle, and the drifting
  slope marks on the green. Water gets slow drifting highlights.
- A small API for the game to call: createRenderer(canvas), setHole(hole), draw(view) where view
  carries ball state, aim angle, club distance, camera mode and time.

The look must follow pillar 4: natural, slightly desaturated, soft shadows, no outlines, nothing
cartoonish. Device pixel ratio capped at 2. Keep per-frame work light: no per-frame allocation
of canvases, no re-baking.

For now make src/main.ts a viewer so the look can be checked in a browser: generate a hole from
?seed= and ?hole= in the URL, show it, and let a tap cycle camera modes and a swipe change hole.
A later worker replaces this with the real game, so keep it small.

Tests: camera world/screen round trip, rotation, and the fit-distance zoom. No pixel tests.
Stay inside src/render and src/main.ts.
```

### round-rules — sonnet medium

```
Implement the round logic in src/game as pure code (no DOM, no canvas). Read DESIGN.md sections
3, 5.4, 7 and 10.4.

Build:
- A round state machine with the states in 10.4 (intro, aiming, swinging, ball moving, penalty,
  holed, score card): start a round from a seed and mode, hold the current hole (generated on
  demand with generateHole), ball position, lie, strokes, and move on to the next hole forever.
- Applying a finished shot from the simulation's events (5.4): water is +1 and a drop at the
  crossing point on dry ground no nearer the hole; out of bounds is +1 and replay from the
  previous spot; the stroke cap at par + 5 picks the ball up; holing out ends the hole.
- suggestShot(hole, ballPos, lie): the smart default aim (next centerline waypoint, or the pin
  when it is in range) and the club whose full carry best fits the distance, putter on the green.
- Scoring: strokes per hole, running score to par, a summary every 9 holes, bests.
- Modes (7): endless, seeded from a ?seed= value, daily from the date. Small pure helpers to
  parse and build the seed link.
- Save and load through an injected storage interface (so tests use a fake): settings, current
  round including mid-hole ball position, score card. Version the saved data and ignore unknown
  versions safely.

Tests for every rule above, including resume mid-hole giving back the identical state.
Stay inside src/game. Additive changes to src/core/types.ts only.
```

---

## Phase 4: make it playable (parallel)

### playable-loop — opus high

Overlap: bot-playtest may adjust numbers in src/gen/tuning.ts and src/sim/tuning.ts; leave those files alone.

```
Wire everything into a playable one-thumb game. Read DESIGN.md sections 2, 3, 4 (all), 8.2 and
10.4 first. Pillar 1 (one hand, always) decides every layout choice.

Replace the viewer in src/main.ts with the real game and build the UI in src/ui:
- The loop from 10.4: fixed 120 Hz simulation from an accumulator, render on
  requestAnimationFrame with interpolation, driven by the round state machine in src/game.
- Screen layout from 4.2 as DOM over the canvas: display-only info strip at the top (hole, par,
  yards, strokes, score to par, wind with an arrow relative to the aim), and in the bottom 45%
  the aim strip, club stepper with carry distance, map toggle, menu button and the swing pad.
- The swing pad uses src/input: show the power ring with ticks filling during the backswing, a
  trace of the flick, and a brief readout after the shot (power percent, straight / left / right).
  Cancelling must feel obvious and safe.
- The full hole flow: skippable intro fly-over, aim defaults and auto club from suggestShot,
  swing, flight with the follow camera, penalties with a short message, putting with the putter
  auto-selected on the green, holed, a score flash, then the next hole. Resume from the save on
  reload.
- Handedness setting mirrors the secondary buttons (keep it reachable from a simple menu sheet
  that for now holds handedness and New round; a later worker builds the full menu).
- Mouse must work too, for testing on a desktop.
- Put control positions and sizes in one layout table (src/ui/layout.ts, as fractions of the
  screen and CSS px) and add a unit test that fails if any interactive control sits above the
  thumb zone line or is smaller than 48 px. This protects pillar 1 from future changes.

Done when: npm run build passes and, reading the code path end to end, a player can tee off,
hole out and reach the next hole using only the thumb zone. Fix any seam between modules you hit
(mismatched types, missing events), changing other modules as little as possible.
```

### bot-playtest — sonnet high

Overlap: playable-loop is rewriting src/main.ts and src/ui; do not touch them.

```
Build the bot golfer and the fairness test suite in src/bot. Read DESIGN.md sections 5 and 6.3.

Build a headless bot that plays a hole using the real generator (src/gen), simulation (src/sim)
and round rules (src/game): it takes suggestShot's aim and club, adjusts power for the distance
(and uses a simple search over aim and power when a hazard is in the way or on the green),
swings with perfect tempo and no shape, and repeats until holed or capped.

Tests:
- The bot plays at least 300 generated holes across several course seeds and difficulty levels.
  Every hole must be finished in par + 2 or better, with no penalty forced by the layout. Print
  a short table: average score to par by par type, worst holes with their seed and index.
- No shot leaves the ball in an impossible place (NaN, outside bounds without an out-of-bounds
  event, resting on water).
- Keep the suite under about 30 seconds; make the sample size a constant.

When the bot finds unfair or broken holes, fix the cause: tighten the generator's fairness
checks or tuning in src/gen, or correct simulation tuning in src/sim. Do not weaken the test to
make it pass. Report in your notes any hole seeds that needed a fix and what the fix was.

Stay inside src/bot, src/gen and src/sim.
```

---

## Phase 5: feel and finish (parallel)

### putting-feel — opus medium

Overlap: menus-modes is adding sheets in src/ui and audio-haptics adds one-line hooks in src/main.ts; keep your changes to the putting view and put new code in its own files.

```
Make putting good. Read DESIGN.md sections 4.3 (putting), 5.2, 8.2 and pillar 1 and 2.

- On the green: camera in putt mode using the sharp green bake, putter selected, the swing
  pad's power ring relabelled in feet, and the aim aid showing the straight line for the power
  being pulled (it should lengthen live with the backswing so distance is readable).
- Slope reading: the drifting marks from the renderer must make the break visible at a glance.
  Tune their density, speed and contrast so a 2% slope reads clearly without clutter.
- Putt power mapping: short putts need fine control. Shape the curve in tuning so a quarter
  pull is a short tap-in range and a full pull covers the longest putt a green allows.
- Gimme: a ball resting within about 1.5 feet of the cup is tapped in automatically (+1 stroke)
  to keep the pace up. Make it a tuning flag.
- Fringe and just-off-the-green lies: let the stepper choose putter or wedge; default sensibly.
- Check the capture speed and radius feel fair: a putt that dies at the hole drops.

Add or extend tests for the power mapping, the gimme rule and capture. Tuning numbers stay in
the tuning files with comments.
```

### menus-modes — sonnet medium

Overlap: putting-feel is changing the putting view in src/ui and src/render; audio-haptics adds one-line hooks in src/main.ts. Put new code in new files.

```
Build the menu and modes UI as bottom sheets. Read DESIGN.md sections 4.1, 4.4 and 7.

- Menu sheet opened from the menu button, every control inside the thumb zone and at least
  48 px: Score card, Settings, New round, Course seed.
- Score card: strokes and par per hole for the current round, running total to par, scrolls
  inside the sheet by thumb. The 9-hole summary card from 7 appears automatically after every
  ninth hole and is dismissed with one tap.
- Settings: handedness, sound, haptics. Saved through src/game storage and applied at once.
- Modes: Endless (new random seed), Daily (today's seed), and enter or share a seed. Share uses
  the Web Share API when present, otherwise copies the ?seed= link. Opening a ?seed= link starts
  that course. New round asks for confirmation when a round is in progress.
- Register the new controls in the layout table so the thumb-zone test covers them.

Keep the visual style from DESIGN.md 8.1 (dark translucent panels, off-white text, one amber
accent, system font). Add tests for any new pure logic.
```

### audio-haptics — sonnet medium

Overlap: putting-feel and menus-modes are working in src/ui; touch src/main.ts only to add hook lines.

```
Add sound and haptics in src/audio. Read DESIGN.md section 9.

- Synthesised sounds with the Web Audio API, no audio files: club strike scaled by power and
  club type, landing thud that differs by surface, sand, splash, tree knock, putt tap, ball
  dropping in the cup, a soft UI tick. Keep them short and natural, not arcade bleeps.
- Haptics with navigator.vibrate where it exists: tick at full backswing, tap on impact, longer
  buzz on hole-out. Fail silently where it does not exist.
- Audio context is created on the first touch and stays silent before it. Both sound and
  haptics obey the saved settings.
- Expose one small interface (for example play(eventName, detail)) and connect it to the
  existing ball events and swing state with as few lines in src/main.ts as possible.

Add a test that the event mapping covers every BallEvent type. Stay inside src/audio apart from
the hook lines.
```

### pwa-ship — sonnet medium

Overlap: other workers add hook lines in src/main.ts; keep your change there to one registration line.

```
Make the game installable, robust on phones, and documented. Read DESIGN.md sections 4.1, 10.1
and 12.

- Web manifest (standalone, portrait, theme colours from the palette) and icons, including an
  apple-touch-icon. Generate the icon files with a small Node script kept in tools/ (a simple
  flag-on-green mark), so they can be regenerated.
- A small service worker that caches the built files for offline play and updates cleanly when
  a new build is deployed (no stale-forever cache). Register it only in production builds.
- iOS and Android hardening: standalone meta tags, safe-area insets, no double-tap zoom, no
  long-press callout or selection, no rubber-band scroll, canvas resizes correctly when the
  address bar shows or hides and on rotation. In landscape show a calm "rotate your phone"
  overlay rather than a broken layout.
- Pause the loop and audio when the page is hidden; resume cleanly.
- README.md: what the game is, how to run, test and build it (commands run in WSL on this
  machine), how the code is laid out (point to DESIGN.md), and two ways to get it on a phone:
  deploying dist/ to a static host, and the dev server over the local network with the extra
  step WSL2 needs. Keep it short.

Done when npm run build produces a dist/ that works when opened from a sub-path.
```

---

## Phase 6: sweep

### first-pass-sweep — opus high

```
You are the last pass before the owner plays the first build on a phone. Read DESIGN.md fully,
then walk the real code path of a complete hole: load, intro, aim, club change, swing, flight,
landing, a water ball, an out-of-bounds ball, putting, hole-out, score card, next hole, reload
mid-hole, menu, settings, new round, daily and seeded modes.

- Fix anything on that path that is broken, missing against DESIGN.md sections 3 to 9, or that
  would crash or strand the player (a state with no way forward, a control that does nothing).
- Check pillar 1 on every screen and sheet: every interactive control in the bottom 45%, at
  least 48 px, single touch only, nothing time-critical. Fix violations and make sure the
  thumb-zone layout test covers every control.
- Check the first ten seconds: the page should reach a playable tee quickly with no dead ends.
- Make sure npm test and npm run build pass.
- Write TUNING.md: a table of every tuning knob the owner is likely to want after playing
  (the list in DESIGN.md section 11 and any others that matter), each with file and line, what
  it does in plain words, its current value, and which way to move it for which complaint
  ("ball rolls too far on greens": lower X). This file is how future tweaks will be made, so
  make it accurate.
- Update DESIGN.md where the build knowingly differs from it, in a short "As built" section.

Do not add features beyond DESIGN.md. Prefer small, safe fixes; list anything bigger you chose
not to do under Unsure in your report.
```

---

## After the build: tweak prompts

Once it is playable, tweaks are ordinary crew prompts. Useful prefixes:

- `haiku low:` one number in a tuning file ("make the backswing pull distance 20% shorter").
- `sonnet medium:` a contained change ("add a wind-drift hint to the aim aid, with a setting").
- `opus medium:` anything about feel or look ("the flick feels twitchy on short shots").
- `opus high:` a new system ("add terrain elevation off the green").
