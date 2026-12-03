# One Hand Golf — Design Document

Working title. Version 0.1 (first playable). Last updated 2026-11-23.

## 1. Pitch

A portrait, mobile-web golf game you can play with one thumb while holding the phone in the same
hand. Every hole is generated on the fly (par 3, 4 or 5), so the course never ends. The swing is
a Golden Tee style pull-back-and-flick, adapted from a trackball to a thumb.

Session shape: open the page, you are on a tee within two seconds, and a hole takes about a
minute. Stop any time; it resumes where you left off.

## 2. Pillars

1. **One hand, always.** If a feature needs a second hand, a second finger, or a reach to the top
   of the screen, it is redesigned or cut. This outranks every other pillar.
2. **The swing is the game.** Skill lives in the thumb gesture: how far back, how clean the
   flick, what angle. Luck plays a small part.
3. **Endless but fair.** Any generated hole can be finished at par by a competent player. No
   impossible carries, no greens in a lake.
4. **Calm, natural look.** Reads like a softened aerial photo of a real course. Not cartoon.
5. **Instant.** No accounts, no loading screens, no assets to download. Works offline once loaded.

## 3. Core loop

1. Hole intro: a quick fly-over from green back to tee (tap anywhere in the thumb zone to skip).
2. Aim, pick a club (auto-picked for you), swing.
3. Watch the ball fly, bounce and roll. Camera follows.
4. Repeat until holed. On the green the same gesture putts.
5. Score card flashes for the hole, then the next hole generates. Forever.

There is no timer and nothing happens until you swing: the game always waits for you.

## 4. Controls

### 4.1 One-hand rules (apply to every screen)

- Portrait only. Every interactive element sits in the **thumb zone**: the bottom 45% of the screen.
  The top 55% is display only (course view, hole info, wind).
- Single touch only. No pinch, no two-finger anything, no long-press that hides a required action.
- Touch targets are at least 48 CSS px, 56 preferred, with 8 px gaps.
- Secondary buttons hug the side of the holding hand. A **handedness** setting (right by default)
  mirrors the layout.
- Menus, score cards and dialogs are bottom sheets. Their buttons obey the same zone.
- No time pressure anywhere. A half-finished gesture can always be cancelled.
- The page never scrolls, zooms, or pull-to-refreshes. Respect safe-area insets.

### 4.2 Screen layout (right-handed; mirrored for left)

```
+--------------------------+
| Hole 7    PIN 152y ^6  -2|  info strip (display only): three columns, a strong line
| Par 4 412y  -> 8 mph  S 1|  over a dim one: the hole, this shot (pin, wind), the score
|                          |
|       course view        |  display only; world is rotated
|     (aim points up)      |  so the aim direction is "up"
|                          |
|            o  <- ball at ~58% of screen height
|..........................|  thumb zone starts (45%)
|  <- swipe the course ->  |  drag sideways to aim; tap a side edge = 1 deg
| [green][/ 7 Iron 160y][map]  club icon (tap to choose), green and overview toggles
|                          |
|        SWING PAD         |  pull down, flick up
| [low]              [menu]|  camera toggle and menu nest in the pad's corners
+--------------------------+
```

The toggles and the menu button are a line icon over a small label, lit in the accent while their
view is on. While a bottom sheet is open the controls under it fade out.

### 4.3 The swing (Golden Tee, for a thumb)

1. **Touch** anywhere on the swing pad. That point is the anchor.
2. **Pull down** for the backswing. A power ring fills from 0 to 100% over a fixed pull distance
   (about 120 CSS px), with ticks at 25/50/75. A light haptic tick at 100%. It clamps at 100.
3. **Flick up** to hit. The swing fires when the thumb, moving up, crosses the anchor or lifts
   off, whichever is first.
4. **Cancel** by lifting during the backswing without flicking up. No stroke is counted.

What the gesture produces:

| Output | From | Notes |
|---|---|---|
| Power 0..1 | Backswing distance | Predictable and readable: this is the main dial. |
| Tempo 0.8..1.0 multiplier on power | Flick speed | A lazy flick loses up to 20%. A committed flick gets all of it. |
| Shape (curve) -1..1 and start line | The drawn shape of the up-stroke | Draw the flight you want, seen from behind. See below. |

**Shot shape from the drawn stroke.** The up-stroke, from the bottom of the backswing to the
release, is read as a ball flight seen from behind: a start line plus one smooth bend. A parabola
is fitted through the stroke (`src/input/stroke.ts`), so wiggles, S-bends and jitter fall away and
only the general idea survives. The turn from the fitted start direction to the end direction is
the curve: inside a 12 degree dead zone there is none, at 60 degrees it is full. The start line is
the stroke's chord less half the curve used, so the ball finishes roughly where the stroke points:
inside 5 degrees it flies on the aim line, at 35 degrees it starts 2.5 degrees off it. So a straight
flick up and to the right is a push, a stroke that starts straight and bends right is a fade from
the aim line, and one that starts left and bends back is a left-to-right shot that comes back to
the target. Strokes too short (under 30 px) or too sparse to show a bend read as straight lines.
The readout names it: Straight, Slight right, Pulled left, Left to right, and so on.

Thumbs naturally move in an arc, so a per-hand bias (one for the start line, one for the bend) is
subtracted before the dead zones. A calibration screen is future work.

**Putting** uses the same gesture. Power maps to putt distance, there is no curve, and the flick
angle gives only a small push or pull.

**Spin after the strike** (Golden Tee's "english"): while the ball is in the air, before it first
touches the ground, a swipe on the pad adds spin in the swipe's direction. Up is topspin (more
run), down is backspin (the ball checks, and full backspin on a green spins it back), sideways is
side spin (the rest of the flight curves that way and the first bounce kicks that way). The more
you swipe the more spin, and swiping back takes it off; one swipe adds at most a quarter of full spin, so
a touch is easy and more takes several swipes; each axis tops out at full. A ball with a
dot in the middle of the pad shows the spin. How much bites depends on the surface it lands on
(green most, sand least). Code: `sim/spin.ts`, `input/spin.ts`, `ui/spinpad.ts`.

### 4.4 Everything else

- **Aim by swiping the course**: drag sideways anywhere on the course to rotate the aim (the world
  turns; the ball stays put). Tap near the left or right edge to nudge 1 degree. There is no aim
  box. Aim starts pointed at the smart target (next fairway waypoint, or the pin when in range).
- **Club icon**: a picture of the club in hand (wood, iron, wedge or putter head) with its name
  and full carry, on the thumb's side next to the map button. Tap it to open a sheet of every club
  (5 x 3 grid, each with its carry from this lie, the club in hand lit); tap one to take it, or
  Close or the dimmed course to keep the current one. Auto-selected each shot from the distance
  to target and the lie. Code: `ui/clubpicker.ts`.
- **Map**: tap to toggle a whole-hole overview. Tap again to return.
- **Green**: tap to toggle a green view from anywhere on the course: top-down over the whole
  green, turned so the line from the ball to the cup points up, slope marks showing. Tap again to
  return. Code: `render/camera.ts` (green mode), `ui/app.ts`.
- **Menu**: bottom sheet with score card, settings (hole tier, handedness, sound, haptics, trees), new round, seed.
  A sheet is only as tall as the page it shows (title, a line or two of text, its rows of
  buttons); the score card fills the thumb zone. Code: `ui/menu.ts`, panels in `ui/layout.ts`.

## 5. Shot model

World units are yards (1 unit = 1 yard), height included. Putts display in feet.

### 5.1 Clubs (full carry in yards, no wind, fairway lie)

Driver 250, 3W 225, 5W 205, 4i 190, 5i 180, 6i 170, 7i 160, 8i 148, 9i 136, PW 122, GW 105,
SW 88, LW 70, Putter. Lower-lofted clubs launch lower and roll further; wedges land soft.

### 5.2 Ball physics (2.5D)

The ball has a ground position, a height, and velocity for each. Fixed 120 Hz step, deterministic.

- **Flight**: gravity plus drag, tuned so each club at 100% lands within 3% of its table carry.
  Wind pushes the ball while it is airborne, more the higher it is. Shape adds a sideways
  acceleration that fades through the flight.
- **Landing**: bounce with restitution and energy loss per surface, then roll.
- **Roll**: friction per surface. On the green the local slope accelerates the ball downhill;
  off it the course terrain (6.2.9) does the same.
- **Terrain**: the ball's height is measured above the ground under it, so an uphill shot comes
  down sooner and a downhill one carries on. Bounces push off the ground's normal: a ball kicks
  forward off a downslope and checks up on an upslope. The aim ring sits where a full straight
  shot comes down on the hills, the club pick counts the target's rise, and the HUD shows the
  pin's height above or below the ball (Pin 152 y ↑6).
- **Cup**: the ball drops if it reaches the cup slower than a capture speed (firmer through the
  middle than on the edge). Capture radius is a little generous (about 1.5x real) because a thumb
  is not a putter. A ball too fast to drop still meets the hole: it catches the far lip, loses
  speed, turns toward the hole and hops, the more so the nearer it was to dropping.

### 5.3 Lies

| Surface | Distance | Accuracy | Roll |
|---|---|---|---|
| Tee, fairway | 100% | best | medium |
| First cut | 94% | a little wider | fairly short |
| Rough | 85% | wider | short |
| Deep rough | 72% | wider still | almost none |
| Sand | 70% (wedges 90%) | wider | very short |
| Green | putter only by default | — | long, slope matters |

A small random spread is applied per shot (about 1% power, half a degree on the fairway, more
from rough and sand). It is drawn from a seeded stream so a round can be replayed.

The rough comes in three cuts (6.2 step 10). The first cut is a mild miss, deep rough costs about
as much distance as sand and the ball drops and stops in it; spin bites less the longer the grass.
The carry on the club button already counts the cut the ball lies in.

### 5.4 Hazards and rules

- **Water**: +1 stroke. Drop where the ball last crossed into the water, on dry ground, no nearer
  the hole.
- **Out of bounds** (outside the hole's corridor): +1 stroke, replay from the previous spot.
- **Trees**: a tree is a trunk under a canopy. The canopy is an egg of leaves from its base
  height (about a third of the way up the tree) to its top, as wide as the tree. Every yard the
  ball flies through one takes 12% of its speed (and its spin and shape), so clipping a branch
  costs a little and the middle of a big tree most of the shot. Under the canopy the air is open:
  a low shot goes under the branches, and only the trunk is in the way (a flying ball bounces
  back off it, a rolling ball stops against it). A ball above the tree flies over. No penalty
  stroke.
- **Stroke cap**: par + 5, then the ball is picked up and the hole is scored at the cap.

## 6. Hole generation

### 6.1 Seeds

A round has a course seed. Hole `n` is generated from `hash(courseSeed, n)`, so the same seed
always gives the same course, any hole can be regenerated alone, and nothing has to be stored.
All randomness in generation and simulation comes from a small seeded PRNG. `Math.random` is
never used there.

### 6.2 Recipe

1. **Par and length**: par 3 (25%), par 4 (50%), par 5 (25%), never three of the same in a row.
   Lengths: par 3 110-220 y, par 4 290-440 y, par 5 470-570 y.
2. **Routing**: a centerline from tee to green. Par 3s are straight or nearly so. Par 4s get zero
   or one dogleg, par 5s one or two. Bends sit at landing distances (around 220-260 y from the
   tee, then every 200-230 y).
3. **Corridor**: hole bounds are the centerline padded by 60-80 y. Outside is out of bounds.
4. **Fairway**: a ribbon around the centerline with slowly varying width (25-45 y), starting
   60-100 y off the tee. Par 3s have little or none.
5. **Green**: a blobby rounded shape 22-38 y across with a fringe of fairway. Its surface is a
   smooth height field (a tilted plane plus a few broad, stretched rolls that overlap and run off
   the edges: one or two on easy holes, up to four on hard), max slope about 4%. Medium and hard
   greens often add one contour feature built from tiers (a raised arc or oval joined by a soft
   bank up to 18%, steeper than any ball can rest on): a two-tier shelf, a raised corner
   plateau, a false front, a crowned turtleback, a swale or a spine (Augusta, Pinehurst No. 2,
   Biarritz greens; `gen/contours.ts`). Easy greens never get one. A warp of a few long waves bends
   every roll and bank, so nothing on a green is a plain circle or a ruled line. The cup sits at
   least 4 y from the edge on a flatter spot, clear of every bank.
6. **Hazards**: bunkers beside landing zones and around the green; water (a pond beside the line,
   or sometimes a creek across it) on some holes; trees clustered in the rough and at dogleg
   corners. Tee box is a small rectangle. With the Trees setting on Heavy (6.4) the same hole is
   grown over as woods: five more clusters, a row down both sides whose branches hang up to 5 y
   over the fairway, one to three lone trees standing in the fairway between the landing zones,
   and every tree bigger (1.2x wide, 1.35x tall).
7. **Wind**: direction and 0-15 mph per hole.
8. **Rasterise**: stamp all shapes into a surface grid (1 y cells) for O(1) "what am I on"
   lookups. The renderer and the physics both read this grid, so they can never disagree.
9. **Terrain** (gen/terrain.ts): a height field over the whole hole, 4 y samples read bilinearly.
   Each hole gets one shape tee to green (rolling, uphill, downhill, a valley to carry, a crest,
   or a terrace step), 3-14 y of change growing with difficulty, plus broad swells, mounds in the
   rough, banks beside the fairway (rising to frame it, or falling away from a ridge) and a cross
   tilt. The tee sits on a slightly raised flat pad; the green on a flat pad that is flush, raised
   on a plateau or sunk in a bowl, with banks kept under 35%. The green's own tilt and bumps ride
   on its pad, so putting is unchanged. Sand and water sit in shallow hollows. Built only for the
   attempt that passes the fairness checks, from its own stream, so the layout never shifts.
10. **Cuts of rough** (gen/rough.ts): the rough is mown to three lengths by its distance from the
   nearest mown grass (fairway, fringe, green, tee). A **first cut** 3.5-5.5 y wide runs beside
   all of it, then ordinary **rough**, then **deep rough** from 15-24 y out (nearer and with a
   narrower first cut on harder holes). The deep rough's edge wanders up to 8 y either way on
   seeded noise, and none grows within 30 y of the green or the tee box. Stored as one depth
   value per grid cell (`Hole.rough`); the grid keeps all three as Rough, and the sim's
   `surfaceAt` returns `FirstCut`, `Rough` or `DeepRough`. Built after the fairness checks with
   hashed noise (no draws from the hole's streams), so the layout never shifts.

### 6.3 Fairness checks

After generating, validate. If any check fails, regenerate with the next attempt number (same
seed, deterministic). After 20 failed attempts fall back to a plain, hazard-light template.

- Tee, landing zones and green are on dry, in-bounds ground.
- Each landing zone has fairway at least 22 y wide.
- No forced carry over water or sand longer than 170 y.
- The green is reachable along the ground from at least one side.
- No tree canopy within 12 y of the tee line of flight for the first 40 y.

A headless **bot golfer** (aims at the next waypoint, picks the right club, swings perfectly)
plays hundreds of seeds in the test suite. Every hole must be finished by the bot in par + 2 or
better. This is the guard that keeps "infinite" from meaning "sometimes broken".

### 6.4 Difficulty

A difficulty value rises from 0 to 1 over the first 18 holes, then wobbles between 0.6 and 1.
It narrows fairways, adds hazards, strengthens wind and steepens greens. Hole 1 is always gentle.

On top of that curve the player picks a tier in Settings (Easy, Medium, Hard, Pro; each has a one-line explanation on the settings page; Pro is the default), kept with the round
and applied from the next round. Easy is the curve above, unchanged. Medium and Hard lift the
curve's floor (Hard starts at full difficulty on hole 1) and borrow from championship set-ups:
longer tees (Hard: par 3 150-240 y, par 4 370-480 y, par 5 520-610 y), narrower fairways and
tighter out of bounds, smaller greens with sand pinching the front, more water (front ponds on par
3s, creeks just short of greens), pot bunkers in the fairway past the landing zone and short of the
green (Hell Bunker, Church Pews), water hugging one side of the hole (Sawgrass 18), more trees,
up to 1.5x the wind, and contoured greens (shelves, false fronts, crowns; more often and taller
on Hard). The same fairness checks and bot playtest apply to every tier.

Pro makes the player more precise and plays course-management holes (below). Full swings (driver to wedges) read
the drawn stroke with less forgiveness: the straight start window shrinks from 5 to 2 degrees and
the no-curve window from 12 to 6, and a crooked stroke pushes the ball further offline (up to 4
degrees, about 17 y at 250 y) and bends it more. Putting keeps its normal stroke but loses the
predicted putt line: only the straight aim line shows, so the player reads the break alone.

The Pro holes move the test from the weather to course management (the old Pro+ set-up, now merged
into Pro; saved or linked "proplus" reads as Pro). They have Hard lengths and greens with only 0.6x the wind (calmer than Easy), and are set
up to punish the wrong target: sand at every landing zone, often on both sides and biting into
the fairway edge, a wide bunker straight across the front of most greens so the run-up is shut,
front ponds on most watery par 3s and creeks close to greens, more pot bunkers, and rows of
trees lining one or both sides of the fairway. The landing zones stay 22 y wide and every green
stays open from a side, so the safe line is always there for a player who picks it.

Beside the tier, Settings has a Trees tile (Normal, Heavy), kept with the round and in shared
links (`woods=1`) the same way. Heavy plays the same course as woods holes (6.2.6) on any tier:
nothing else about the hole moves, so the two can be compared shot for shot. The tee line stays
clear and the landing zones stay open, and the bot playtest runs on woods holes too.

## 7. Modes, scoring, saving

- **Endless** (default): hole after hole, running score against par. A summary card every 9 holes.
- **Seeded**: the course seed is shown in the menu and can be set from the URL (`?seed=`), so two
  people can play the same course.
- **Daily**: seed taken from today's date. Same course for everyone that day.
- **Course of the day**: the first 18 holes of an endless or daily round share one theme, picked
  by the date and the same for everyone that day, so the opening 18 play as one course. From hole
  19 on, holes are mixed again. The themes take turns in a fixed rotation, so each one comes back
  every six days. It shows in the menu title and in the hole 1 intro. A theme changes
  the player's tier settings rather than replacing them, so easy stays easy (`gen/themes.ts`):
  - **Links**: wide open and windy, pot bunkers, hardly a tree, low rolling ground.
  - **Lakeside**: water in play on most holes, often two ponds, ponds in front of par 3 greens.
  - **Sandbelt**: sand at every landing zone and around every green, no water, few trees.
  - **Woodland**: the tree-heavy holes of the Trees setting.
  - **Highlands**: big climbs and drops, rumpled ground, more doglegs, more wind.
  - **Target golf**: holes about 14% shorter, small contoured greens, a guarded front.

  Shared links carry the theme (`?theme=`) so a friend gets the same holes; a typed seed plays
  without one.
- **Saving**: `localStorage` holds settings, the current round (seed, theme, hole number, strokes, ball
  position), the score card and bests. A reload resumes mid-hole. Each save notes the date: an
  endless or daily round left from an earlier day is not resumed, and the player starts a fresh
  course on hole 1 (a new endless course, or today's daily), so every day is a new course to play
  9, 18 or as many holes as they like. Bests carry over; a shared-seed round always resumes.

## 8. Look and camera

### 8.1 Style

Top-down view, drawn on a 2D canvas. The target is "aerial photograph, simplified": natural,
slightly desaturated colours, soft shadows from one sun direction, subtle texture. No outlines,
no thick strokes, no bouncy animation, no faces on anything.

| Element | Treatment |
|---|---|
| Rough | Three cuts, each drawn as grass of its own length: a lighter first cut `#557d3e` beside the mown grass, ordinary rough in deep green `#4c7038`, and deep rough in a drier olive `#53673a` with straw-tipped clumps. Longer cuts are tuftier; the tufts and the edge of each taller cut catch the sun on one side and throw a soft shadow on the other, so the rough has depth from above. Fine noise speckle over all of it |
| Fairway | `#6a9a4a`, alternating mow stripes at about 4% lightness difference |
| Green | `#7db35c`, smoother, thin lighter fringe |
| Sand | `#d8c79a`, soft inner shadow at the lip, light grain |
| Water | `#3d6c88` to `#2f566f` gradient, slow drifting highlights |
| Trees | Layered canopy blobs `#2f5730` / `#3b6a39` in two layers, a darker body and sunlit crowns. From above the crowns lean out from the middle of the screen a little further than the body, so trees stand up as the view moves. In the player view a tree is a tapered trunk with a limb each side going up into a canopy drawn from its base to its top, the same egg the ball meets, with open air under it so the way under the branches can be seen. A long soft shadow thrown by the sun, led from the foot by a thin trunk shadow, shorter up a rise and longer down a fall |
| Ball | White, lit as a sphere, hairline dark rim, a printed line and two dots that turn as it rolls, shadow that separates from the ball with height |
| Pin | Thin pole, small red flag that leans with the wind; in the player view it stands at true height, so it grows as you close in. The cup is drawn larger while playing to the green and eases to true size when putting |
| UI | Dark translucent panels, off-white text, one amber accent, system font |

### 8.2 Camera

- **Aiming**: the world is rotated so the aim direction is up. The ball sits at about 58% of
  screen height, just above the thumb zone. Zoom is set so the current club's full distance lands
  near the top of the view.
- **Aim aid**: a thin line to the club's 100% landing point with a small landing circle, plus
  distance to the pin. It shows the straight shot only: wind and shape are for the player to judge.
- **Flight**: follows the ball with a little look-ahead, easing out as the ball climbs.
- **Putting**: zooms in on the green. Slope is shown by small drifting marks that flow downhill.
- **Overview** (the Map button): from the tee it fits the whole hole. After a shot it turns the
  ball-to-cup line up and fits only the course ahead of the ball (plus a few yards around it), so
  the ground already played drops away and the way to the green shows larger. Always top-down.
- **Green**: fits the whole green above the thumb zone, always top-down.
- **Low view** (as built): play always uses the player-level view; the bird's eye toggle was
  folded into the Map button (above). The player view stands behind the ball near eye height and looks
  along the aim in perspective: ball at the same 50% row, horizon at 15% under a soft sky, distance
  haze, trees standing up (see-through when between the eye and the ball). Aiming stands back in
  proportion to the club so the landing ring sits at the same height for every club; putting
  crouches closer and lower; in flight the eye rises with the ball. The map is always top-down.
  Canvas 2D has no perspective transform, so the baked ground is drawn in thin horizontal strips,
  each under the affine map that is exact along its middle row (render/player.ts).
- **Hills in the player view**: the ground rises and falls over the whole view. The camera keeps
  a grid of the ground's height (relative to the ball) by depth and by screen column
  (render/camera.ts); each strip is cut at the columns and every piece tilted and stretched to
  its four corners, so banks and hollows beside the line stand up as well as the climb ahead.
  Straight runs stay one piece. Strips are drawn far to near and ground facing away from the eye
  is skipped, so a crest hides what is beyond it: trees and the cup behind a crest are cut off at
  the crest line, and the pin shows solid above it and faintly through the hill, so the target is
  never lost. Trees, pin, ball, shadows and the aim line all sit on the lifted ground (the aim
  line rides over the hills). Hills are drawn 1.5 times taller than they play (looks only: the
  ball still lands where the ground is drawn). Playing up a steep hill the eye drops a little and
  looks up (the horizon moves down the screen, the ball keeps its row), so the cup never climbs
  under the info strip. The distance haze follows how far the ground is,
  not its screen row, so a far hill above the horizon is as hazy as the ground at its foot (and
  never starts nearer than 60 yards, so a bank just past the green is not fogged on a chip). Past
  the hole bounds the land carries on at the smoothed level of the nearest edge
  (render/ground.ts), and a skyline of far hills and a line of woods stands on the horizon
  (render/horizon.ts), one per course, turning with the aim.
- **Hills from above**: the ground bake is hill-shaded from the sun's side (sunlit faces warm,
  far faces cool) with high ground a touch lighter than low ground (render/hillshade.ts). The
  hole's broad shape (its climb, valley, crest or step) is shaded more steeply than the mounds
  riding on it, so the big form reads first, and ground in the lee of banks and mounds lies in a
  soft cast shadow from a lower sun.

### 8.3 Drawing cost

The static hole (ground, sand, water, tree shadows) is baked once per hole into an offscreen
canvas at about 4 px per yard, plus a sharper bake of the green for putting and two canopy layers
(tree bodies and crowns). Each frame draws the baked image under the camera transform, then the
moving things (ball, shadow, flag, canopies, aim aid). Device pixel ratio is capped at 2. The
player view over hills draws about three times as many ground pieces as over flat ground (a few
hundred clipped draws a frame); `PLAYER_TERRAIN_COLS` and `PLAYER_STRIP_FRAC` trade that for
smoothness.

## 9. Sound and haptics

Short synthesised sounds (Web Audio, no files): club strike scaled by power, landing thud by
surface, splash, cup rattle. Haptics through `navigator.vibrate` where it exists (not iOS Safari):
a tick at full backswing, a tap on impact, a longer buzz on hole-out. Both can be turned off.
Audio stays silent until the first touch.

## 10. Technical design

### 10.1 Stack

- TypeScript (strict), Vite, Canvas 2D, Pointer Events. **No runtime dependencies.**
- Vitest for tests. `npm run check` is the type check; `npm test` is type check plus tests.
- HUD and menus are plain DOM and CSS over the canvas.
- Output is a static site (`dist/`) with relative paths, so it can be hosted anywhere. A web
  manifest and a small service worker make it installable and offline-capable.

### 10.2 Module map

Logic that can be tested without a browser stays free of DOM and canvas.

```
src/
  core/    types.ts (shared contracts)  rng.ts  vec.ts
  gen/     hole generator, shapes, rasteriser, fairness checks, tuning.ts      (pure)
  sim/     clubs, launch, ball step, lies, tuning.ts                            (pure)
  input/   swing recogniser (state machine fed x, y, time), tuning.ts           (pure)
  game/    round state machine, rules and penalties, scoring, save/load         (pure, storage injected)
  bot/     bot golfer used by tests                                             (pure)
  render/  bake, camera, scene, palette.ts                                      (canvas)
  ui/      hud, controls, bottom sheets, styles                                 (DOM)
  audio/   sounds, haptics
  main.ts  wiring only
```

Each area owns its own tuning file, so tuning one thing does not collide with another. Tests sit
next to the code as `*.test.ts`.

### 10.3 Shared contracts (sketch; `src/core/types.ts` is the real thing)

```ts
type Vec2 = { x: number; y: number };
enum Surface { Rough, Fairway, Green, Tee, Sand, Water, OutOfBounds, FirstCut, DeepRough }

interface Hole {
  courseSeed: number; index: number; par: 3 | 4 | 5; lengthYd: number;
  width: number; height: number;                 // bounds in yards; origin top-left
  tee: Vec2; cup: Vec2; centerline: Vec2[];      // waypoints: tee, landing zones, green centre
  shapes: { tee: Vec2[]; fairway: Vec2[][]; green: Vec2[]; bunkers: Vec2[][]; water: Vec2[][] };
  trees: { pos: Vec2; radius: number; height: number }[];
  grid: { cell: number; cols: number; rows: number; data: Uint8Array };   // Surface per cell
  green: { tilt: Vec2; bumps: { pos: Vec2; radius: number; height: number }[] };
  wind: { dir: number; speedMph: number };
  rough?: { data: Uint8Array; unit: number; firstCutYd: number; deepYd: number };  // cuts of rough: depth per cell
}

interface SwingResult { power: number; tempo: number; shape: number }     // 0..1, 0.8..1, -1..1
interface BallState { pos: Vec2; z: number; vel: Vec2; vz: number; spin: number;
                      phase: 'flight' | 'roll' | 'rest' | 'holed' }

generateHole(courseSeed: number, index: number): Hole
surfaceAt(hole: Hole, p: Vec2): Surface
greenSlopeAt(hole: Hole, p: Vec2): Vec2
launchBall(from: Vec2, aimRad: number, club: Club, swing: SwingResult, lie: Surface, rng: Rng): BallState
stepBall(ball: BallState, hole: Hole, dt: number): BallEvent[]            // mutates ball
```

### 10.4 Loop

Simulation runs at a fixed 120 Hz from an accumulator; rendering runs on `requestAnimationFrame`
and interpolates. The round state machine has the states intro, aiming, swinging, ball moving,
penalty, holed, score card. Only "aiming" accepts input other than skip.

## 11. First-pass scope

**In**: everything above, one parkland look, endless/seeded/daily modes, save and resume,
sound and haptics, installable PWA.

**Out for now**: shot types (chip, flop, punch),
multiple course themes, thumb-arc calibration screen, multiplayer, leaderboards, accounts,
replays, landscape orientation, desktop mouse polish beyond "it works for testing".

**Expected to need tuning after first play** (all are single numbers in a tuning file): backswing
pull distance, tempo curve, shape dead zone and hand bias, capture radius, green speed, wind
strength, roll distances, difficulty ramp, camera zoom and ball height on screen, palette.

## 12. As built (first playable, where the build knowingly differs)

- **Ball height on screen**: the ball sits at 50% of screen height when aiming, not 58%. At 58% it
  sat in the thumb zone, under the controls. In flight the camera's follow point sits at 45%.
- **Power ring**: drawn about 60 px above the touch point, over the club row, so the pulling thumb
  does not cover it. The swing hint sits at the top of the pad to invite a high start, because a
  full 120 px pull needs room below the anchor. On short phones the full pull shrinks to 75% of
  the pad's height so 100% stays reachable.
- **Timed messages**: the penalty message, holed banner and score flash advance on short timers
  (and any tap skips them). Nothing that needs input is timed. The nine-hole summary waits for a tap.
- **During flight** the thumb zone takes no input at all, menu included (10.4: only aiming accepts input).
- **Reload mid-flight**: a shot in flight is not saved. Reloading returns to aiming from where that
  shot was played, with the stroke not counted.
- **Gimme**: a ball that stops within 1.5 ft of the cup is tapped in for one stroke (a setting in
  `game/tuning.ts`, on by default).
- **Fringe**: the fringe is fairway on the surface grid. A putt from the fringe rolls over it at
  green speed until it reaches the green, so the aim line and the feet on the ring stay true; the
  putter is picked by default when only a short strip of fringe lies between ball and green.
- **Cup capture radius** comes from the generator (`CUP_RADIUS_YD`, 0.09 y, about 1.5x a real cup).
- **Putting power (4.3)**: a full pull is not a fixed length. Each putt picks a range from a ladder
  (10, 20, 40, 80, 165 ft) so the cup mark on the ring sits at about 40-75% of the pull; the ring
  labels and club label show that range in feet. Flick speed never changes a putt (no tempo), and
  the flick angle pushes a putt at most 0.6 degrees past a 10 degree dead zone. The putter's aim
  nudge and drag scale with the distance to the cup.
- **Putt read (5.2, 8.2)**: in the putting view the aim line is the roll the sim predicts at
  perfect execution (the cup mark's pace before the pull, the pull so far during it), ending at a
  stop marker. When the slopes change a putt by more than 5%, a readout under the feet figure says
  what it plays like ("18 ft, plays 21") and the cup mark moves to the pull the sim says gets there.
- **Putting camera (8.2)**: frames the putt instead of the green: ball at 50% of the height, cup
  about 20% down, from 3 to 45 yards of putt, steady while the aim turns. It closes in as the ball
  rolls and holds the finish for a second. The cup is drawn at its capture size (never under 10 px)
  with a faint breathing ring when far, the pin is tended inside about 10 ft, and the ball drops in.
- **Ball and cup as a pair (8.1)**: in the putting view the ball is always 0.44 of the cup's drawn
  radius (a real ball is 0.4 of a real cup), so it always looks like it fits the hole. Wherever the
  cup is drawn bigger than the circle that catches the ball, the ball, its shadow and the putt line
  are drawn pushed out from it to match (`render/cupView.ts`): the ball looks over the hole only
  when the sim has it over the hole. A ball crossing too fast is drawn dipping into the hole and
  hopping off the far lip.
- **Rolling ball and the drop (8.1)**: the ball is drawn as a lit sphere with a printed line and
  two dots that turn with its roll (no slipping at the size it is drawn, geared down a little and
  blurred away at speed so it never strobes). Once the sim holes a putt the renderer plays the
  drop itself (`render/roll.ts`, looks only): the ball tips over the lip where it met the rim, so
  an edge putt curls in from that side, a firm one reaches the back of the cup and a dying one
  topples in at the front; in the player view the near edge hides it as it sinks, from above it
  ends up lying on the bottom. A gimme rolls in from where it stopped.
- **Haptics** do nothing on iOS Safari (no `navigator.vibrate`), as expected.
- Tuning knobs and where they live: see `TUNING.md`.

## 13. Open questions

- How should it reach the phone for play-testing: a static host (GitHub Pages, Netlify,
  Cloudflare Pages) or the dev server over the local network? The build supports both.
- Should the aim aid hint at wind drift for beginners, with a setting to turn it off?
