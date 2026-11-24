# Tuning One Hand Golf

Every feel number lives in a tuning file. Change one number, reload the page, play a hole. Run
`npm test` before you keep a change: the bot golfer must still finish every test hole in par + 2,
and some tests check the limits noted below.

Line numbers are as of 2026-11-24. If a line has moved, search the file for the name.
Paths are relative to `src/`.

## Swing and aim (the thumb)

| Knob | File:line | What it does | Now | Complaint: move it |
|---|---|---|---|---|
| `pullFullPx` | input/tuning.ts:28 | How far down you pull for 100% power, CSS px (capped on short phones, next row) | 120 | "Can't reach full power" / "pull is too long for my phone": lower (90-100). "Power is too twitchy": raise |
| `PULL_MAX_PAD_FRAC` | ui/tuning.ts:24 | A full pull is never longer than this fraction of the swing pad's height | 0.75 | "Can't reach full power on a small phone": lower (0.65) |
| `minPullPx` | input/tuning.ts:29 | Shorter pulls cannot fire; lifting cancels | 12 | "Tiny taps fire shots": raise. "Short chips won't fire": lower |
| `flickMinSpeed` | input/tuning.ts:35 | Upward thumb speed (px/s) that counts as a flick; tempo is worst here | 250 | "My flick doesn't fire": lower. "It fires when I'm just adjusting": raise |
| `flickFullSpeed` | input/tuning.ts:36 | Flick speed that gives perfect tempo (no distance lost) | 900 | "Always says soft flick": lower. "Tempo never matters": raise |
| `tempoCurve` | input/tuning.ts:40 | Below 1 a moderate flick already gets most of the tempo | 0.6 | "Lazy flicks are punished too much": lower (0.4). "Not enough": raise toward 1 |
| `TEMPO_DISTANCE_LOSS` | sim/tuning.ts:40 | Distance lost at the laziest flick (DESIGN: up to 20%) | 0.2 | "Soft flicks fall way short": lower (0.1) |
| `TEMPO_SPREAD_MUL` | sim/tuning.ts:41 | Extra random spread at the laziest flick | 2 | "Soft flicks spray too much": lower toward 1 |
| `puttFlickMinSpeed` / `puttFlickFullSpeed` | input/tuning.ts:37-38 | Same two speeds when putting (gentler) | 150 / 450 | "Putt won't fire": lower the first. "Putts say soft flick": lower the second |
| `deadZoneDeg` | input/tuning.ts:41 | Flick angle (after hand bias) that still counts as dead straight | 5 | "Every shot curves": raise (7-8). "Can't shape on purpose": lower |
| `fullShapeDeg` | input/tuning.ts:42 | Flick angle that gives full curve | 35 | "Small angle errors curve too much": raise. "Hard to hit a big hook": lower |
| `handBiasDeg.right` | input/tuning.ts:45 | Natural leftward arc of a right thumb, subtracted first | -4 | "My straight flicks draw (curve left)": make more negative (-6). "They fade (right)": move toward 0 |
| `handBiasDeg.left` | input/tuning.ts:46 | Mirror for left-handed play | 4 | Mirror of the above |
| `SHAPE_ACCEL` | sim/tuning.ts:17 | How hard full shape bends the ball, yd/s^2 | 1.6 | "Curves are too wild": lower. "Shape barely shows": raise |
| `SHAPE_FADE_SEC` | sim/tuning.ts:18 | Seconds over which the curve push fades | 7 | "Curve keeps going too long": lower |
| `puttPushMaxDeg` | input/tuning.ts:48 | Putt push or pull at a full angled flick, degrees | 2 | "Putts go offline too easily": lower (1) |
| `degPerPx` | input/tuning.ts:61 | Aim strip: degrees per pixel at the start of a drag | 0.1 | "Aim is too twitchy": lower. "Aim is slow": raise |
| `accelDegPerPx2` | input/tuning.ts:62 | Extra turn on long drags | 0.001 | "Long drags spin too far": lower |
| `nudgeDeg` | input/tuning.ts:64 | Tap on a strip end turns this much | 1 | "Nudge too coarse": 0.5 |
| `RING_LIFT_PX` | ui/tuning.ts:25 | Power ring centre sits this far above the touch point | 62 | "Ring is hidden by my thumb": raise. "Ring is too far from my thumb": lower |
| `RING_RADIUS_PX` | ui/tuning.ts:23 | Power ring size | 42 | "Ring too small to read": raise |

## Ball flight, bounce and roll

| Knob | File:line | What it does | Now | Complaint: move it |
|---|---|---|---|---|
| Club carries | sim/clubs.ts:14-26 | Full carry per club (3rd number), launch angle, roll factor (last number) | Driver 250 ... LW 70 | "Driver too short": raise its carry. Flight is solved to land on the carry, so this is safe |
| Club `rollFactor` | sim/clubs.ts:14-26 | Last number: how much horizontal speed a club keeps on landing | 1.25 driver ... 0.4 LW | "Wedges run out too much": lower theirs. "Driver stops dead": raise |
| `GROUND[Fairway].rollDecel` | sim/tuning.ts:51 | Fairway friction, yd/s^2 (Tee is line 50, keep them equal) | 3 | "Ball rolls too far on the fairway": raise. "Drives stop dead": lower |
| `GROUND[Fairway].keepHorizontal` | sim/tuning.ts:51 | Speed kept on the first bounce | 0.45 | "Too much release after landing": lower |
| `GROUND[Rough].rollDecel` | sim/tuning.ts:53 | Rough friction | 9 | "Rough is too sticky": lower |
| `GROUND[Sand].rollDecel` | sim/tuning.ts:54 | Sand friction | 25 | Rarely needed |
| `GROUND[Green].rollDecel` | sim/tuning.ts:52 | Green speed. Putts keep their promised length (the putter uses this same number), so lowering it mainly makes slopes break more and approach shots run out more | 0.6 | "Approach shots roll too far on greens" or "breaks are too big": raise (0.8). "Greens feel dead": lower |
| `GROUND[Green].keepHorizontal` | sim/tuning.ts:52 | Speed kept when a shot lands on the green | 0.5 | "Approaches don't hold the green": lower |
| `STEEPNESS_LOSS` | sim/tuning.ts:58 | Steep landings (wedges) keep less speed | 0.3 | "Wedges skid on": raise |
| `MIN_BOUNCE_VZ` | sim/tuning.ts:60 | Below this the ball stops bouncing and rolls, yd/s | 1.2 | "Too many tiny bounces": raise |
| `SLOPE_GAIN` | sim/tuning.ts:64 | How hard green slopes pull the ball | 1.5 | "Putts break too much": lower (1.0). "Slopes don't matter": raise. Above about 1.4 a ball on the very steepest spots cannot rest and creeps on to flatter ground |
| `TREE_SPEED_KEEP` | sim/tuning.ts:74 | Speed kept after hitting a canopy in flight | 0.15 | "Trees are too harsh": raise |
| Lie spreads `powerSpread` / `angleSpread` | sim/tuning.ts:29-33 | Random spread per lie (fraction of power / radians) | 0.01 / 0.0087 fairway | "Too random": lower. "Too robotic": raise |
| Lie `distanceMul` | sim/tuning.ts:32-33 | Distance kept from rough (0.85) and sand (0.7, wedges 0.9) | as listed | Change `LIE_FACTOR` and `SAND_WEDGE_FACTOR` in game/tuning.ts:24-28 to match, or the carry shown on the club label will be wrong |

## Wind

| Knob | File:line | What it does | Now | Complaint: move it |
|---|---|---|---|---|
| `WIND_GAIN` | sim/tuning.ts:14 | Multiplier on every hole's wind effect | 1 | "Wind pushes the ball too much": lower (0.6). "Wind never matters": raise |
| `WIND_MAX_MPH` | gen/tuning.ts:301 | Highest wind a hole can roll, [easy hole, hard hole] | [5, 15] | "Too windy": lower the second number. Changes which courses a seed makes |
| `WIND_FULL_HEIGHT` | sim/tuning.ts:15 | Height (yd) at which the ball feels full wind; low shots feel less | 14 | "Low punch shots get blown around": raise |

## Putting and the cup

| Knob | File:line | What it does | Now | Complaint: move it |
|---|---|---|---|---|
| `PUTT_QUARTER_YD` | sim/tuning.ts:87 | Putt length at a quarter pull (the tap-in range sits below it) | 2 yd (6 ft) | "Short putts are fiddly": raise a little (2.5). "Short putts are too strong": lower |
| `PUTT_MAX_YD` | sim/tuning.ts:86 | Putt length at a full pull, flat green | 55 yd | "Long putts run too far per pull": lower. Keep it above the longest uphill putt (a test checks) |
| `PUTT_FRINGE_DECEL` | sim/tuning.ts:83 | Friction on the fringe for a putt that has not reached the green yet | same as green | "Putts from the fringe run too far": raise (but then the aim line overstates them) |
| Capture radius | gen/tuning.ts:153 `CUP_RADIUS_YD` | Cup capture radius in yards. The sim uses the larger of this and `REAL_CUP_RADIUS_YD * CUP_RADIUS_MUL` (sim/tuning.ts:69, now 0.0885), so this is the one that counts | 0.09 | "Putts lip out too much": raise (0.11). "Too easy": lower, and lower `CUP_RADIUS_MUL` too |
| `CUP_CAPTURE_SPEED` | sim/tuning.ts:70 | Fastest ball (through the middle) that still drops, yd/s | 1.1 | "Firm putts that hit the cup don't drop": raise (1.4) |
| `CUP_EDGE_SPEED_FRAC` | sim/tuning.ts:71 | At the lip only this fraction of that speed drops | 0.55 | "Lip-outs feel unfair": raise |
| `GIMME_ENABLED` / `GIMME_RADIUS_YD` | game/tuning.ts:14-15 | Ball stopping this close is tapped in for one stroke | on / 0.5 yd | "I want to hole every putt": false. "Too many tap-ins": lower the radius |
| `FRINGE_PUTT_MAX_YD` | game/tuning.ts:17 | Yards of fringe on the line that still pick the putter | 3 | "Putter picked when I wanted a chip": lower |
| `STROKE_CAP_OVER_PAR` | game/tuning.ts:4 | Ball is picked up at par + this | 5 | "Bad holes drag on": lower |

## Holes and difficulty

| Knob | File:line | What it does | Now | Complaint: move it |
|---|---|---|---|---|
| `DIFFICULTY_RAMP_HOLES` | gen/tuning.ts:21 | Holes over which difficulty climbs from 0 to 1 | 18 | "Gets hard too fast": raise (27-36) |
| `DIFFICULTY_WOBBLE` | gen/tuning.ts:23 | Band difficulty wobbles in after the ramp | [0.6, 1] | "Late holes too hard": lower both (e.g. [0.4, 0.8]) |
| `FAIRWAY_BASE_WIDTH_YD` | gen/tuning.ts:89 | Fairway width [easy, hard] | [41, 30] | "Fairways too narrow": raise the second. Fairness needs 22 y at landing zones |
| `GREEN_DIAMETER_EASY_YD` / `_HARD_YD` | gen/tuning.ts:113-115 | Green size ranges | [31,38] / [22,30] | "Greens too small to hit": raise the hard range |
| `GREEN_TILT_HARD_PCT` | gen/tuning.ts:131 | Green tilt on hard holes, % | [1.2, 2.6] | "Greens too steep": lower. `GREEN_MAX_SLOPE` (line 125, 4%) caps everything |
| `WATER_CHANCE` | gen/tuning.ts:193 | Chance of water [easy, hard] | [0, 0.45] | "Too much water": lower the second |
| `LZ_BUNKER_CHANCE` | gen/tuning.ts:157 | Bunkers at landing zones [easy, hard] | [0.2, 0.75] | "Too many bunkers": lower |
| `TREE_CLUSTERS_HARD` | gen/tuning.ts:251 | Tree clusters per hard hole | [3, 6] | "Too many trees": lower |
| `CORRIDOR_PAD_YD` | gen/tuning.ts:53 | Out of bounds this far from the centreline | [60, 80] | "Too many out-of-bounds": raise |

Changing anything in gen/tuning.ts changes which course a given seed makes (old share links and
the daily course change with it).

## Camera and view

| Knob | File:line | What it does | Now | Complaint: move it |
|---|---|---|---|---|
| `BALL_ANCHOR_Y` | render/tuning.ts:14 | Ball height on screen when aiming (fraction from the top) | 0.5 | "Ball is too high, little to see ahead": raise, but keep it under 0.52 or the aim strip covers it (a test checks) |
| `AIM_TOP_MARGIN` | render/tuning.ts:15 | Where the club's full distance lands below the top | 0.12 | "Too zoomed out": raise. "Landing circle hidden under the info strip": raise |
| `AIM_MIN_FIT_YD` | render/tuning.ts:16 | Closest zoom when aiming short shots | 25 | "Chips are too zoomed in": raise |
| `FLIGHT_ANCHOR_Y` | render/tuning.ts:17 | Where the camera holds the ball's follow point in flight | 0.45 | "Ball disappears behind the controls in flight": lower |
| `FLIGHT_LOOKAHEAD_S` | render/tuning.ts:18 | How far the camera leads the ball | 0.45 | "Camera runs ahead of the ball": lower |
| `FLIGHT_ZOOM_OUT_PER_YD` | render/tuning.ts:19 | Zoom out as the ball climbs | 0.012 | "Flight is too zoomed out": lower |
| `PUTT_FIT_SCALE` / `PUTT_MIN_FIT_YD` / `PUTT_MAX_FIT_YD` | render/tuning.ts:21-23 | Putting zoom | 1.6 / 14 / 45 | "Can't see the break": raise the scale |
| `SMOOTH_RATE` / `SMOOTH_RATE_FLIGHT` | render/tuning.ts:26-27 | Camera easing speed | 4 / 6 | "Camera feels laggy": raise. "Jerky": lower |
| `SLOPE_MARK_ALPHA` / `SLOPE_MARK_SPEED` | render/palette.ts:109, 120 | Green slope marks: strength and drift | 0.5 / 30 | "Can't read the slope": raise alpha |

## Pace of play

| Knob | File:line | What it does | Now | Complaint: move it |
|---|---|---|---|---|
| `INTRO_HOLD_START_S`, `INTRO_MAX_FLY_S`, `INTRO_HOLD_END_S` | ui/tuning.ts:8-11 | Hole fly-over timing (tap skips it) | 0.9 / 3.2 / 0.3 s | "Intro too long": lower |
| `SETTLE_S` | ui/tuning.ts:16 | Pause after the ball stops | 0.7 s | "Waiting after every shot": lower |
| `PENALTY_MSG_S` | ui/tuning.ts:18 | Penalty message time (tap skips) | 2.4 s | |
| `HOLED_BANNER_S` / `CARD_S` | ui/tuning.ts:19-20 | Holed banner, then score flash (tap skips) | 1.6 / 3.5 s | "Next hole comes too slowly": lower |
| `READOUT_S` | ui/tuning.ts:31 | Power and shape readout after a shot | 1.8 s | |

## Layout, look, sound

| Knob | File:line | What it does | Now | Complaint: move it |
|---|---|---|---|---|
| `THUMB_ZONE_TOP` | ui/layout.ts:8 | Where the thumb zone starts (all controls below) | 0.55 | "Controls too low/high": move a little; the layout test checks every control |
| `BTN` / `G` | ui/layout.ts:35, 33 | Button size and side gutter, CSS px | 56 / 16 | Keep BTN at 48 or more (tested) |
| Colours | render/palette.ts:5-49 | Rough, fairway, green, sand, water colours and textures | DESIGN 8.1 | "Too dark": lighten the hex values |
| HUD colours | ui/styles.css:2-10 | Panels, text, amber accent | | |
| `MASTER_GAIN` | audio/tuning.ts:3 | Overall volume | 0.6 | "Too loud": lower |
| `HAPTIC_FULL_MS` / `HAPTIC_IMPACT_MS` / `HAPTIC_HOLED_MS` | audio/tuning.ts:22-24 | Vibration lengths (Android only; iOS Safari has none) | 12 / 22 / [40,60,90] ms | "Can't feel the full-backswing tick": raise the first |
