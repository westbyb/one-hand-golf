# Tuning One Hand Golf

Every feel number lives in a tuning file. Change one number, reload the page, play a hole. Run
`npm test` before you keep a change: the bot golfer must still finish every test hole in par + 2,
and some tests check the limits noted below.

Line numbers are as of 2026-11-24. If a line has moved, search the file for the name.
Paths are relative to `src/`.

## Swing and aim (the thumb)

| Knob | File:line | What it does | Now | Complaint: move it |
|---|---|---|---|---|
| `pullFullPx` | input/tuning.ts:29 | How far down you pull for 100% power, CSS px (capped on short phones, next row) | 120 | "Can't reach full power" / "pull is too long for my phone": lower (90-100). "Power is too twitchy": raise |
| `PULL_MAX_PAD_FRAC` | ui/tuning.ts:24 | A full pull is never longer than this fraction of the swing pad's height | 0.75 | "Can't reach full power on a small phone": lower (0.65) |
| `minPullPx` | input/tuning.ts:30 | Shorter pulls cannot fire; lifting cancels | 12 | "Tiny taps fire shots": raise. "Short chips won't fire": lower |
| `flickMinSpeed` | input/tuning.ts:36 | Upward thumb speed (px/s) that counts as a flick; tempo is worst here | 250 | "My flick doesn't fire": lower. "It fires when I'm just adjusting": raise |
| `flickFullSpeed` | input/tuning.ts:37 | Flick speed that gives perfect tempo (no distance lost) | 900 | "Always says soft flick": lower. "Tempo never matters": raise |
| `tempoCurve` | input/tuning.ts:40 | Below 1 a moderate flick already gets most of the tempo | 0.6 | "Lazy flicks are punished too much": lower (0.4). "Not enough": raise toward 1 |
| `TEMPO_DISTANCE_LOSS` | sim/tuning.ts:40 | Distance lost at the laziest flick (DESIGN: up to 20%) | 0.2 | "Soft flicks fall way short": lower (0.1) |
| `TEMPO_SPREAD_MUL` | sim/tuning.ts:41 | Extra random spread at the laziest flick | 2 | "Soft flicks spray too much": lower toward 1 |
| `puttFlickMinSpeed` | input/tuning.ts:38 | Upward speed that fires a putt (gentler). Putts have no tempo: any faster flick rolls the same, the pull alone sets the length | 150 | "Putt won't fire": lower. "Putts fire while I'm still adjusting": raise |
| `startDeadZoneDeg` | input/tuning.ts:50 | Drawn start line (after hand bias) that still flies dead on the aim line | 5 | "Straight flicks fly off line": raise (7-8). "Can't start it left on purpose": lower |
| `startFullDeg` | input/tuning.ts:51 | Drawn start line that gives the full start offset | 35 | "Small angle errors push too much": raise |
| `startPushMaxDeg` | input/tuning.ts:52 | How far off the aim line the ball can start, degrees | 2.5 | "Pushes and pulls are too wild": lower. "Start line barely shows": raise (4) |
| `curveDeadZoneDeg` | input/tuning.ts:53 | Bend of the drawn stroke (start to end direction) that still flies with no curve | 12 | "Every shot curves": raise (15-18). "My drawn curves don't curve": lower |
| `curveFullDeg` | input/tuning.ts:54 | Bend of the drawn stroke that gives full curve | 60 | "Hard to hit a big hook": lower (45). "A little bend curves too much": raise |
| `PRO_SWING` | input/tuning.ts:79 | Pro tier only: tighter start and curve windows and bigger misses for full swings | dead zones 2 and 6, full 25 and 45, push 4 | "Pro is impossible": widen the dead zones toward 5 and 12. "Pro feels like Hard": narrow them |
| `TIER_PROFILES.pro` | gen/tuning.ts | Pro holes (with the pro swing): calm wind, sand pinching landing zones, a bunker across the green front, tree-lined sides | windScale 0.6, lzBunkerPairBonus 0.6, lzBunkerInsetYd 2.5, frontBunkerChance 0.75, treeLineChance 0.7 | "Pro is too boxed in": lower treeLineChance (0.4) or lzBunkerInsetYd (1). "Pro feels like Hard": raise frontBunkerChance and lzBunkerPairBonus toward 1 |
| `curveMinTravelPx` | input/tuning.ts:55 | Up-strokes shorter than this cannot curve (too short to read a bend) | 30 | "Chips curve by accident": raise. "Short shots can't be shaped": lower |
| `handBiasDeg.right` | input/tuning.ts:60 | Natural leftward drift of a right thumb, taken off the start line first | -4 | "My straight flicks start left": make more negative (-6). "They start right": move toward 0 |
| `handBiasDeg.left` | input/tuning.ts:61 | Mirror for left-handed play | 4 | Mirror of the above |
| `curveBiasDeg.right` | input/tuning.ts:64 | Natural leftward bend of a right thumb's stroke, taken off the curve first | -4 | "My straight flicks draw (curve left)": make more negative (-8). "They fade (right)": move toward 0 |
| `curveBiasDeg.left` | input/tuning.ts:65 | Mirror for left-handed play | 4 | Mirror of the above |
| `SHAPE_ACCEL` | sim/tuning.ts:17 | How hard full shape bends the ball, yd/s^2 | 1.6 | "Curves are too wild": lower. "Shape barely shows": raise |
| `SHAPE_FADE_SEC` | sim/tuning.ts:18 | Seconds over which the curve push fades | 7 | "Curve keeps going too long": lower |
| `puttDeadZoneDeg` / `puttFullPushDeg` / `puttPushMaxDeg` | input/tuning.ts:70-72 | Putt push: flick angles (after hand bias) inside the dead zone start the putt dead on line; from there to the full angle the push grows to the max, degrees off the aim line | 10 / 40 / 0.6 | "Putts go offline too easily": raise the dead zone or lower the max. "Crooked flicks never matter": lower the dead zone or raise the max (1) |
| `degPerPx` | input/tuning.ts:92 | Course swipe aim: degrees per pixel at the start of a drag | 0.1 | "Aim is too twitchy": lower. "Aim is slow": raise |
| `accelDegPerPx2` | input/tuning.ts:93 | Extra turn on long drags | 0.001 | "Long drags spin too far": lower |
| `nudgeDeg` | input/tuning.ts:95 | Tap near a side edge of the course turns this much (full swings; the putter has its own, see Putting) | 1 | "Nudge too coarse": 0.5 |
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
| `GROUND[FirstCut]` / `GROUND[DeepRough]` | sim/tuning.ts (GROUND) | Bounce and friction of the first cut (5.5) and deep rough (16), beside ordinary rough (9) | as listed | "Ball plugs in deep rough": lower its rollDecel, raise keepHorizontal. "First cut plays like fairway": raise its rollDecel |
| `GROUND[Sand].rollDecel` | sim/tuning.ts:54 | Sand friction | 25 | Rarely needed |
| `GROUND[Green].rollDecel` | sim/tuning.ts:52 | Green speed. Putts keep their promised length (the putter uses this same number), so lowering it mainly makes slopes break more and approach shots run out more | 0.6 | "Approach shots roll too far on greens" or "breaks are too big": raise (0.8). "Greens feel dead": lower |
| `GROUND[Green].keepHorizontal` | sim/tuning.ts:52 | Speed kept when a shot lands on the green | 0.5 | "Approaches don't hold the green": lower |
| `STEEPNESS_LOSS` | sim/tuning.ts:58 | Steep landings (wedges) keep less speed | 0.3 | "Wedges skid on": raise |
| `MIN_BOUNCE_VZ` | sim/tuning.ts:60 | Below this the ball stops bouncing and rolls, yd/s | 1.2 | "Too many tiny bounces": raise |
| `SLOPE_GAIN` | sim/tuning.ts:64 | How hard green slopes pull the ball | 1.5 | "Putts break too much": lower (1.0). "Slopes don't matter": raise. Above about 1.4 a ball on the very steepest spots cannot rest and creeps on to flatter ground |
| `TREE_BRANCH_KEEP_PER_YD` | sim/tuning.ts:85 | Speed (and spin and shape) a flying ball keeps for each yard it flies through a canopy: 0.88 is 12% lost a yard, about half the speed through 5 y of branches | 0.88 | "Trees are too harsh": raise (0.93). "Branches barely matter": lower (0.8) |
| `TREE_TRUNK_FRAC` | sim/tuning.ts:86 | Trunk radius as a fraction of the canopy radius. Keep render `PLAYER_TRUNK_FRAC` at twice this so the trunk drawn is the trunk hit | 0.1 | "I keep hitting trunks I thought I missed": lower both |
| `TREE_TRUNK_BOUNCE` / `TREE_TRUNK_GLANCE_KEEP` | sim/tuning.ts:88-89 | A flying ball off a trunk: share of its speed into the trunk it comes back with, and share of its speed along the trunk's face it keeps | 0.3 / 0.7 | "Ball rebounds too far off a trunk": lower the first. "A glancing trunk hit kills the shot": raise the second |
| Lie spreads `powerSpread` / `angleSpread` | sim/tuning.ts:29-33 | Random spread per lie (fraction of power / radians) | 0.01 / 0.0087 fairway | "Too random": lower. "Too robotic": raise |
| `SPIN_SWIPE_FULL_PX` | input/tuning.ts:109 | Spin after the strike: CSS px of swiping for full spin on one axis | 480 | "Spin is too touchy": raise. "Takes too many swipes": lower |
| `SPIN_PER_SWIPE_MAX` | input/tuning.ts:110 | Most spin one swipe adds or takes off per axis | 0.25 | "Can't get full spin before it lands": raise. "Hard to add only a little": lower |
| `SPIN_SIDE_ACCEL` / `SPIN_SIDE_KICK` | sim/tuning.ts:115-116 | Full side spin: sideways push in flight (yd/s^2) and kick at the first bounce (yd/s) | 1.5 / 1.5 | "Side spin bends it too much": lower the push |
| `SPIN_BACK_KEEP_LOSS` / `SPIN_BACK_ROLL_SPEED` | sim/tuning.ts:118, 120 | Full backspin: share of speed lost at each bounce, then speed taken off as it starts to roll (past zero it spins back). A full PW onto a green spins back about 6 yd | 0.75 / 3 | "Backspin doesn't bite": raise. "Everything spins back off the green": lower the roll speed |
| `SPIN_TOP_KEEP_GAIN` / `SPIN_TOP_ROLL_SPEED` | sim/tuning.ts:117, 119 | Full topspin: extra share of speed kept at each bounce, then speed added as it starts to roll. A full PW onto a green runs about 9 yd further | 0.3 / 2 | "Topspin does nothing": raise |
| `SPIN_GRIP` | sim/tuning.ts:121-129 | How much of the spin bites per surface (green 1, fairway 0.8, first cut 0.6, rough 0.35, deep rough 0.2, sand 0.2) | as listed | "Spin works from the rough": lower Rough |
| Lie `distanceMul` | sim/tuning.ts (LIES) | Distance kept from the first cut (0.94), rough (0.85), deep rough (0.72) and sand (0.7, wedges 0.9); `powerSpread` / `angleSpread` beside it are each lie's accuracy | as listed | "Deep rough is too punishing": raise its distanceMul. Change `LIE_FACTOR` and `SAND_WEDGE_FACTOR` in game/tuning.ts to match, or the carry shown on the club label will be wrong |

## Wind

| Knob | File:line | What it does | Now | Complaint: move it |
|---|---|---|---|---|
| `WIND_GAIN` | sim/tuning.ts:14 | Multiplier on every hole's wind effect | 1 | "Wind pushes the ball too much": lower (0.6). "Wind never matters": raise |
| `WIND_MAX_MPH` | gen/tuning.ts:385 | Highest wind a hole can roll, [easy hole, hard hole] | [5, 15] | "Too windy": lower the second number. Changes which courses a seed makes |
| `WIND_FULL_HEIGHT` | sim/tuning.ts:15 | Height (yd) at which the ball feels full wind; low shots feel less | 14 | "Low punch shots get blown around": raise |

## Putting and the cup

| Knob | File:line | What it does | Now | Complaint: move it |
|---|---|---|---|---|
| `PUTT_RANGE_LADDER_FT` | sim/tuning.ts:92 | Putt range ladder: what a full pull rolls on a flat green, feet. Each putt picks one step when it is set up (never during a backswing); the ring labels and the club label ("20 ft max") show it | 10, 20, 40, 80, 165 | "Short putts still feel fiddly": add a smaller step or lower the first. "The range jumps too much between putts": add steps in between. The top step is `PUTT_MAX_YD` (line 93, 55 yd), the putter's club distance: keep it above the longest uphill putt (a test checks) |
| `PUTT_RANGE_EXP` | sim/tuning.ts:94 | Inside a range distance = range x pull ^ this (1 = linear) | 1.2 | "Short end of the pull is too touchy": raise (1.4). "Feet don't grow evenly with the pull": lower toward 1 |
| `PUTT_MARK_MAX_PULL` | sim/tuning.ts:96 | The range is the smallest step that puts the cup mark at or below this fraction of the pull | 0.75 | "Cup mark sits too far round the ring, no room to hit firm": lower (0.65). "Cup mark is too close to the start, the pull feels short": raise (0.85) |
| `PUTT_REACH_MAX_PULL` | sim/tuning.ts:97 | Steep uphill putts: the uphill-equivalent roll must also fit under this fraction of the pull, else the next step up | 0.9 | "Can't get an uphill putt to the hole even at full pull": lower (0.8) |
| `PUTT_MARK_PAST_YD` | sim/tuning.ts:95 | The ring's cup mark rolls this far past the cup (also the target of the plays-like search) | 0.5 yd (1.5 ft) | "Putts pulled to the mark die short": raise (0.7). "Putts to the mark run too far past": lower (0.3) |
| `PLAYS_LIKE_MIN_FRAC` / `PLAYS_LIKE_MIN_YD` | sim/tuning.ts:107-108 | A putt shows "18 ft, plays 21" and the cup mark moves to the sim's pull only when the slopes change the putt by more than this fraction and this many yards | 0.05 / 0.33 yd (1 ft) | "Plays-like shows on putts that look flat": raise. "Uphill putts come up short at the mark with no plays-like": lower |
| `PREDICT_MAX_STEPS` | sim/tuning.ts:102 | Longest predicted roll the putting line and plays-like search simulate (sim steps, 20 s). Generated greens stop well inside it (longest seen about 15 s) | 20 x 120 | "Putt line ends short of where the ball stops on a long downhill": raise (30 x 120). "Phone stutters while pulling a long putt": lower |
| `PUTT_PATH_FULL_FRAC` | render/tuning.ts:28 | Fraction of the predicted roll drawn at full strength before it fades out; the stop marker shows only at 1 | 1 | "The line reads the putt for me, no skill left": lower (0.5 keeps the first half). "Can't read the break": back to 1 |
| `PUTT_FRINGE_DECEL` | sim/tuning.ts:83 | Friction on the fringe for a putt that has not reached the green yet | same as green | "Putts from the fringe run too far": raise (the predicted line and cup mark follow, the ring's flat feet do not) |
| `puttNudgeCups` / `puttNudgeMinDeg` / `puttNudgeMaxDeg` | input/tuning.ts:99-101 | Putter tap nudge: this many cup widths at the cup's distance, kept between the two limits in degrees | 0.5 / 0.2 / 2 | "Takes too many taps to aim a putt": raise the cups (0.75). "One tap jumps over the cup": lower it (0.35) |
| `puttDragRefNudgeDeg` | input/tuning.ts:102 | Putter drag sensitivity = nudge / this, as a fraction of a full swing's `degPerPx` | 4 | "Dragging the putt aim is twitchy": raise (6). "Dragging the putt aim is slow": lower (3) |
| `PUTT_CUP_MARK_PX` / `PUTT_PLAYS_DY_PX` | ui/tuning.ts:41-42 | Size of the cup mark on the power ring; gap from the live feet figure down to the "18 ft, plays 21" line, CSS px | 6 / 17 | "Can't see the cup mark on the ring": raise the first. "Plays-like line collides with the feet figure": raise the second |
| `CUP_MIN_PX` | render/palette.ts | Smallest drawn cup radius outside the putting view, CSS px, before `CUP_APPROACH_MUL`; the true capture size takes over above it (about 56 px/yd). The putting view's locator ring also shows only while the true cup is under this | 5 | "Cup is a speck from far away": raise (6-7). "Far cup looks too big": lower |
| `CUP_PUTT_MIN_PX` / `PUTT_BALL_CUP_FRAC` | render/palette.ts | Putting view: cup and ball are sized as a pair. Smallest drawn cup radius, CSS px (true capture size above about 111 px/yd), and the ball's radius as a fraction of a cup at the same zoom (a real ball is 0.4 of a real cup, but the drawn cup is the 1.5x capture hole, so true proportion is 0.26) | 10 / 0.3 | "Ball looks too big for the hole": lower the fraction (0.27). "Ball is hard to see when putting": raise the cup (12; the ball follows). "Cup looks like a crater on long putts": lower the cup (8) |
| `CUP_LENS_REACH` | render/tuning.ts | Where the cup is drawn bigger than what catches the ball, the ball, its shadow and the putt line are drawn pushed out from it so only a ball that is in looks in; the push fades out this many extra cup radii beyond the rim | 5 | "The putt line bends oddly near the cup": raise (8). Never under 2 |
| `CUP_APPROACH_MUL` / `CUP_SQUASH_MIN` | render/palette.ts | Cup drawn this many times larger outside the putting view (eases to true size when putting); in the player view it never flattens below this height to width | 1.8 / 0.25 | "Hole too small on approach": raise the multiple (2.2). "Hole looks like a crater": lower it (1.4) |
| `POLE_MAX_VIEW_FRAC` / `POLE_WIDTH_FRAC` / `POLE_MIN_PX` | render/palette.ts | Player view: the pole stands at true height up to this share of the screen; its width as a fraction of its length; its shortest length far away | 0.4 / 0.014 / 20 px | "Flag too small up close": raise the share. "Pole too thick close up": lower the width fraction. "Can't see the flag from the tee": raise the min |
| `CUP_LOCATOR_ALPHA` / `CUP_LOCATOR_PERIOD_S` | render/palette.ts:108, 111 | The soft pale ring that breathes around a far cup in the putting view | 0.32 / 2.6 s | "Can't find the cup on long putts": raise the alpha (0.45). "The ring is distracting": lower it or slow the period |
| `PIN_TEND_NEAR_YD` / `PIN_TEND_FAR_YD` | render/palette.ts:116-117 | Putting view: the pin fades out (tended) as the ball comes inside the far distance and is gone inside the near one | 2 / 3.5 yd (6 / 10.5 ft) | "Pin hides the cup on short putts": raise both. "I lose the flag too early": lower both |
| `BALL_TRUE_FROM_ZOOM` / `BALL_TRUE_FULL_ZOOM` | render/palette.ts:85-86 | Outside the putting view (which sizes the ball against the cup, see `PUTT_BALL_CUP_FRAC`): close up the ball eases from its exaggerated size to true size (true proportion to the cup) between these zooms, px per yard; never under `BALL_MIN_PX` (line 72, 3) | 40 / 110 | "Ball is too small on tap-ins": raise both or raise `BALL_MIN_PX`. "Ball looks too big next to the cup": lower both |
| `CUP_DROP_GRAVITY` | render/tuning.ts:65 | How fast the holed ball tips over the lip and falls, yd/s2 (looks only; 10.7 is real gravity) | 7 | "The drop is too quick to see": lower (5). "The ball floats into the hole": raise (10) |
| `CUP_LIP_PULL` / `CUP_RIM_DAMP` | render/tuning.ts:67-68 | A ball that only catches the edge: how hard it is drawn toward the middle, and how fast it slows while it rides the rim | 1.5 / 1.5 | "Edge putts hang on the lip too long": raise both. "I want to see it curl round the rim": lower both |
| `CUP_TAP_IN_S` | render/tuning.ts:74 | Seconds a gimme takes to roll from where it stopped to the rim before it drops | 0.35 | "The tap-in is too slow": lower (0.25) |
| `HOLE_DROP_END_SCALE` / `HOLE_DROP_DARKEN` | render/palette.ts:115-116 | Seen from above, the ball lying on the bottom of the cup: its size against its size at the lip, and how dark the cup shade over it is | 0.85 / 0.6 | "Can't see the ball in the hole": lower the second (0.4) |
| `BALL_ROLL_GEAR` | render/tuning.ts:58 | Turns the ball is drawn making per true rolling turn | 0.6 | "The ball spins too fast to follow": lower (0.4). "It looks like it is sliding": raise (1) |
| `BALL_MARK_BLUR_FROM` / `BALL_MARK_BLUR_FULL` | render/tuning.ts:59-60 | The ball's line and dots blur away between these drawn turn rates, rad/s, so a quick putt is plain white and the markings come back as it slows | 22 / 60 | "Markings flicker on fast putts": lower both. "Markings vanish too soon": raise both |
| `BALL_MARK_ALPHA` / `BALL_MARK_MIN_PX` / `BALL_MARK_FULL_PX` | render/palette.ts:104, 111-112 | Strength of the printed line and dots on the ball; no markings at or under the first radius (CSS px), full from the second | 0.8 / 3 / 4.2 | "The line on the ball is too loud": lower the alpha (0.5). "I want a plain white ball": set it to 0 |
| `BALL_SHADE` | render/palette.ts:97 | Colour of the shaded side of the ball (it is lit as a sphere) | rgb(168,175,165) | "Ball looks grey": lighten it. "Ball looks flat": darken it |
| `PUTT_PATH_PX` / `PUTT_STOP_PX` | render/palette.ts:142, 147 | Width of the predicted roll line and radius of its stop marker, CSS px | 1.5 / 4 | "Putt line is hard to see": raise the width (2) |
| Capture radius | gen/tuning.ts:173 `CUP_RADIUS_YD` | Cup capture radius in yards. The sim uses the larger of this and `REAL_CUP_RADIUS_YD * CUP_RADIUS_MUL` (sim/tuning.ts:69, now 0.0885), so this is the one that counts | 0.09 | "Putts lip out too much": raise (0.11). "Too easy": lower, and lower `CUP_RADIUS_MUL` too |
| `CUP_CAPTURE_SPEED` | sim/tuning.ts | Fastest ball (through the middle) that still drops, yd/s (1.5 is a putt that would run about 5.5 ft past) | 1.5 | "Firm putts that hit the cup don't drop": raise (1.8). "Anything near the hole goes in": lower (1.2) |
| `CUP_EDGE_SPEED_FRAC` | sim/tuning.ts:71 | At the lip only this fraction of that speed drops | 0.55 | "Lip-outs feel unfair": raise |
| `CUP_LIP_SPEED_LOSS` / `CUP_LIP_TURN_RAD` | sim/tuning.ts | A ball that crosses the cup too fast to drop catches the far lip: the share of its speed one only just too fast loses, and how far (radians) it turns toward the hole on a half-cup miss. Both fade quickly for firmer putts | 0.6 / 0.6 | "Hard putts sail over the hole as if it was not there": raise the loss (0.75). "Lip-outs kill the ball too much": lower it (0.4). "Lip-outs kick sideways too much": lower the turn (0.3) |
| `CUP_LIP_HOP_VZ` / `PUTT_HOP_GROW_PER_YD` / `CUP_DIP_MAX_FRAC` | sim/tuning.ts, render/palette.ts, render/tuning.ts | Looks only: upward speed of the hop off the far lip (yd/s), how much the ball swells per yard of hop seen from above, and how far it is drawn sinking while it crosses the hole (fraction of its radius) | 1.2 / 4 / 0.8 | "Can't see the ball catch the lip": raise the hop (1.6). "The hop looks cartoonish": lower it (0.8) |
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
| `GREEN_ROLL_SLOPE_EASY` / `_HARD` | gen/tuning.ts:146-147 | How steep a green's rolls (its swells and hollows) get, as a share of the slope its tilt leaves. `GREEN_ROLLS_EASY` / `_HARD` (lines 135-136) set how many rolls | [0.15, 0.38] / [0.4, 0.72] | "Putts barely break": raise. "Greens too wild": lower |
| `GREEN_WARP_STRAIN` | gen/tuning.ts:153 | How far each green's rolls and tier banks are bent out of round (per wave; three waves must sum under 1) | [0.16, 0.28] | "Green features look like circles or ruled lines": raise (0.3 at most). "Banks wander too much": lower |
| `GREEN_BANK_WIDTH_YD` | gen/tuning.ts:186 | Width of a tier bank on medium and hard greens. Wider is gentler and leaves fewer greens room for a cup beside it (those lose the feature) | [3.4, 5.4] | "Tiers look like stripes": raise. "Tiers are too gentle to matter": lower |
| `WATER_CHANCE` | gen/tuning.ts:277 | Chance of water [easy, hard] | [0, 0.45] | "Too much water": lower the second |
| `LZ_BUNKER_CHANCE` | gen/tuning.ts:241 | Bunkers at landing zones [easy, hard] | [0.2, 0.75] | "Too many bunkers": lower |
| `TREE_CLUSTERS_HARD` | gen/tuning.ts:335 | Tree clusters per hard hole | [3, 6] | "Too many trees": lower |
| `TREE_BASE_FRAC` | gen/tuning.ts:379 | Bottom of a tree's canopy as a fraction of its height: the open air a ball can fly under | [0.28, 0.42] | "Can't get under the trees": raise (0.4 to 0.55). "Too easy to go under": lower |
| `WOODS_TREE_BONUS` / `WOODS_TREE_LINE_CHANCE` | gen/tuning.ts:383, 385 | Trees setting on Heavy: extra clusters per hole, and the chance each side of the hole is lined with a row | 5 / 0.9 | "Not enough trees": raise the first (8). "Too boxed in": lower the second (0.6) |
| `WOODS_ROW_GAP_YD` | gen/tuning.ts:387 | Heavy trees: gap from the fairway edge to the row's canopies; negative hangs branches over the fairway | [-5, 1] | "Fairways feel pinched": raise ([0, 4]). "Rows are easy to ignore": lower |
| `WOODS_RADIUS_SCALE` / `WOODS_HEIGHT_SCALE` | gen/tuning.ts:391, 393 | Heavy trees: how much wider and taller than normal trees | 1.2 / 1.35 | "I just fly over everything": raise the height (1.6) |
| `WOODS_FAIRWAY_TREES` | gen/tuning.ts:395 | Heavy trees: lone trees standing in the fairway per hole | [1, 3] | "Tree in my way too often": lower ([0, 1]) |
| `CORRIDOR_PAD_YD` | gen/tuning.ts:53 | Out of bounds this far from the centreline | [60, 80] | "Too many out-of-bounds": raise |
| `TERRAIN_CLIMB_EASY_YD` / `_HARD_YD` | gen/tuning.ts:594-596 | Height change of a hole's shape (climb, drop, valley, crest, terrace step) | [3,7] / [7,14] | "Courses feel flat": raise both. "Uphill holes too long": lower the hard range |
| `TERRAIN_KIND_WEIGHTS` | gen/tuning.ts:585 | How often each hole shape is picked | rolling 1.5, up 2, down 2, valley 1.5, crest 1, terrace 1.5 | "Too many uphill holes": lower `uphill` |
| `ROUGH_FIRST_CUT_YD` | gen/tuning.ts (Cuts of rough) | Width of the first cut beside mown grass [easy, hard] | [5.5, 3.5] | "First cut is too thin to see or land in": raise |
| `ROUGH_DEEP_YD` | gen/tuning.ts (Cuts of rough) | Deep rough starts this far from mown grass [easy, hard] | [24, 15] | "Every miss finds deep rough": raise. "Never in it": lower |
| `ROUGH_DEEP_WOBBLE_YD` | gen/tuning.ts (Cuts of rough) | How far the deep rough's edge wanders (`ROUGH_WOBBLE_BROAD_YD` / `_FINE_YD` set the size of the bends) | 8 | "Deep rough is a plain band round the fairway": raise. Keep it under ROUGH_DEEP_YD minus ROUGH_FIRST_CUT_YD |
| `ROUGH_APRON_YD` | gen/tuning.ts (Cuts of rough) | No deep rough this near the green or tee box | 30 | "A missed green is always deep rough": raise |
| `TERRAIN_MOUND_YD` | gen/tuning.ts:612 | Mounds in the rough [easy, hard] | [1.1, 2.4] | "Rough is too bumpy": lower |
| `TERRAIN_PLATEAU_CHANCE` | gen/tuning.ts:626 | Chance of a raised green [easy, hard] | [0.25, 0.5] | "Too many shots roll back off the green's bank": lower |
| `TERRAIN_PAD_MAX_GRADE` | gen/tuning.ts:638 | Steepest bank around raised greens and tees | 0.35 | "Banks too steep": lower (longer, gentler banks) |
| `TERRAIN_SLOPE_GAIN` | sim/tuning.ts:69 | How hard hills pull a rolling ball off the green | 1 | "Hills barely matter": raise (1.5). "Ball runs away on every slope": lower |
| `HILLSHADE_EXAGGERATION` | render/palette.ts:33 | How strongly hills are shaded from above | 2.4 | "Can't see the hills": raise. "Looks crumpled": lower |
| `HILLSHADE_BROAD_EXAGGERATION` / `HILLSHADE_BROAD_YD` | render/palette.ts:34-35 | From above: how strongly the hole's broad shape (climb, valley, crest, step) is shaded, and how many yards it is smoothed over | 6 / 14 | "Can't tell an uphill hole from a flat one": raise the first (8). "Whole hole looks half lit, half dark": lower it (4) |
| `HILLSHADE_CAST` / `HILLSHADE_CAST_ELEV_RAD` | render/palette.ts:36-39 | From above: how dark the cast shadows behind banks and mounds are, and how low the sun that throws them stands | 0.16 / 0.42 rad | "Hills still look flat from above": raise the first (0.22) or lower the sun (0.3). "Rough looks blotchy": lower the first, 0 turns them off |
| `TREE_SHADOW_LEN` / `TREE_SHADOW_STRETCH` | render/palette.ts:83-84 | Tree shadows: how far out the canopy's shadow lands per yard of height, and how stretched it is along the sun | 0.75 / 1.3 | "Trees look flat": raise the first (1). "Shadows cover the fairway": lower it (0.5) |
| `TREE_LEAN_YD` / `TREE_LEAN_MAX` | render/palette.ts:93, 95 | Top view: treetops lean away from the middle of the screen as if this tall, and the most they lean (fraction of the distance from the middle) | 11 / 0.055 | "Trees slide about too much": lower both. "Trees look painted on": raise them. 0 turns the lean off |

Changing anything in gen/tuning.ts changes which course a given seed makes (old share links and
the daily course change with it).

### Course themes

Each day's first 18 holes share a theme (DESIGN 7). The settings for each theme live in
`gen/themes.ts`, as changes on top of the tier's profile. `THEMED_HOLES` (game/tuning.ts) sets
how many opening holes a theme covers (18).

| Theme | Main knobs | Complaint: move it |
|---|---|---|
| Links | `windScale` ×1.5, `treeScale` 0.15, `potBunkerChance` +0.35, `climbScale` 0.5, `moundScale` 1.6 | "Links wind is brutal": lower the wind (×1.3). "Doesn't feel like links": raise `moundScale` |
| Lakeside | `waterBonus` +0.4, `lateralWaterChance` +0.35, `extraPondChance` 0.5 | "Wet every hole": lower `extraPondChance` (0.3) |
| Sandbelt | `lzBunkerBonus` +0.3, `greenBunkerBonus` +2, `frontBunkerChance` +0.3, `potBunkerChance` +0.35 | "Too much sand": lower `greenBunkerBonus` to +1 |
| Woodland | the Trees setting (`WOODS_*`) | see the woods rows above |
| Highlands | `climbScale` 1.6, `moundScale` 1.25, `doglegChanceBonus` +0.15 | "Too much uphill": lower `climbScale` (1.4) |
| Target golf | lengths ×0.86, `greenScale` ×0.85, `greenContourChance` +0.35 | "Greens too small": raise `greenScale` (×0.92) |

`src/gen/themes.test.ts` checks that each theme still looks like its style, and
`src/bot/themes.test.ts` checks that it stays fair.

## Camera and view

| Knob | File:line | What it does | Now | Complaint: move it |
|---|---|---|---|---|
| `BALL_ANCHOR_Y` | render/tuning.ts:14 | Ball height on screen when aiming (fraction from the top) | 0.5 | "Ball is too high, little to see ahead": raise, but keep it under 0.52 so it stays above the thumb zone (a test checks) |
| `AIM_TOP_MARGIN` | render/tuning.ts:15 | Where the club's full distance lands below the top | 0.12 | "Too zoomed out": raise. "Landing circle hidden under the info strip": raise |
| `AIM_MIN_FIT_YD` | render/tuning.ts:16 | Closest zoom when aiming short shots | 25 | "Chips are too zoomed in": raise |
| `FLIGHT_ANCHOR_Y` | render/tuning.ts:17 | Where the camera holds the ball's follow point in flight | 0.45 | "Ball disappears behind the controls in flight": lower |
| `FLIGHT_LOOKAHEAD_S` | render/tuning.ts:18 | How far the camera leads the ball | 0.45 | "Camera runs ahead of the ball": lower |
| `FLIGHT_ZOOM_OUT_PER_YD` | render/tuning.ts:19 | Zoom out as the ball climbs | 0.012 | "Flight is too zoomed out": lower |
| `PUTT_CUP_Y` | render/tuning.ts:21 | Putting zoom puts the cup this far down the screen (fraction of height) with the ball at `BALL_ANCHOR_Y` | 0.2 | "Cup sits under the info strip": raise (0.24). "Putting view is too zoomed in": lower (0.15) |
| `PUTT_MIN_FIT_YD` / `PUTT_MAX_FIT_YD` | render/tuning.ts:22-23 | Closest putting zoom (ball to cup spans this many yards, tap-ins) and furthest (very long putts) | 3 / 45 | "Tap-ins are zoomed in too far": raise the first (4). "Long putts: cup is a speck": lower the second (35), but the cup may then leave the frame |
| `PUTT_FRAME_AIM_RAD` / `PUTT_SIDE_MARGIN` | render/tuning.ts:24-25 | The cup stays in frame, this far in from the sides (fraction of width), for any aim within this angle of it | 30 deg / 0.1 | "Cup slides off the side when I aim away": raise the angle. "View is zoomed out more than it needs": lower the angle (20 deg) |
| `PUTT_BOTTOM_MARGIN` | render/tuning.ts:26 | While a putt rolls past, a cup behind the ball keeps this far above the bottom (fraction of height) | 0.1 | "Lose the cup when the putt runs past": raise |
| `PUTT_RESULT_HOLD_S` | render/tuning.ts:27 | Seconds the close view holds after a putt drops, lips out or stops. It counts from the stop, alongside `SETTLE_S` (0.7) and `HOLED_SETTLE_S` (0.4), so the next putt's view starts about 0.3 s after the next putt is ready | 1.0 | "Can't see how the putt finished": raise (1.5). "Waiting on the camera after a miss": lower (0.7) |
| `SMOOTH_RATE_PUTT_ROLL` | render/tuning.ts:29 | How tightly the camera follows a rolling putt, 1/s (the close-in zoom keeps `SMOOTH_RATE`) | 8 | "Camera lags behind the rolling putt": raise. "Rolling view feels jerky": lower |
| `HOLE_FADE_S` | render/tuning.ts:30 | A new hole fades in from the backdrop and its zoom eases from the last view, seconds | 0.5 | "Hole change is too abrupt": raise |
| `GREEN_BAKE_PX_PER_YD` / `GREEN_BAKE_MAX_PX` | render/tuning.ts:6-7 | Resolution of the sharp green image used in the putting view (drops to fit the max side) | 32 / 2048 | "Green looks soft or blocky close up": raise the first. "Pause when a new hole loads on an old phone": lower it (24) |
| `SMOOTH_RATE` / `SMOOTH_RATE_FLIGHT` | render/tuning.ts:33-34 | Camera easing speed | 4 / 6 | "Camera feels laggy": raise. "Jerky": lower |
| `PLAYER_HORIZON_Y` | render/tuning.ts:39 | Low view: horizon row (fraction of height); the ball keeps `BALL_ANCHOR_Y` | 0.15 | "Horizon hides under the info strip": raise |
| `PLAYER_AIM_BACK_PER_YD` / `_MIN_YD` / `_MAX_YD` | render/tuning.ts:40-42 | Low view: how far the eye stands behind the ball per yard of club distance, and its limits. Sets how far up the screen the landing ring sits | 0.12 / 6 / 26 | "Landing area is squashed at the horizon": raise the first (0.18) |
| `PLAYER_AIM_EYE_PER_BACK` | render/tuning.ts:43 | Low view: eye height per yard stood back. Lower is closer to the ground but a narrower view | 0.32 | "Not low enough": lower (0.25). "Can't see the trees beside the fairway": raise (0.4) |
| `PLAYER_PUTT_BACK_PER_YD` / `PLAYER_PUTT_EYE_PER_BACK` | render/tuning.ts:44, 47 | Low view putting: eye distance behind the ball per yard of putt, and its height per yard back | 0.5 / 0.35 | "Cup is too close to the horizon": raise the first |
| `PLAYER_STRIP_FRAC` | render/tuning.ts:50 | Low view: ground strip height as a fraction of its distance below the horizon | 0.015 | "Fairway edges look stepped": lower (0.01). "Low view stutters on an old phone": raise (0.025) |
| `PLAYER_HAZE_FRAC` | render/tuning.ts:53 | Low view: how far the distance haze reaches from the horizon toward the ball. It never starts nearer the eye than `PLAYER_HAZE_MIN_YD` (line 54, 60 yd) | 0.22 | "Far end of the hole is washed out": lower. "Hill behind the green is fogged on chips": raise the minimum |
| `PLAYER_NEAR_TREE_ALPHA` | render/tuning.ts:56 | Low view: alpha of trees between the eye and the ball | 0.35 | "Tree behind me blocks the shot": lower |
| `PLAYER_TERRAIN_EXAGGERATION` | render/tuning.ts:59 | Low view: hills are drawn this many times taller than they play (looks only) | 1.5 | "Hills still look flat": raise (2). "Uphill holes climb off the top of the screen" or "the green is always hidden": lower (1.2; 1 is true height) |
| `PLAYER_CUP_TOP_Y` / `PLAYER_LOOK_UP_MAX` | render/tuning.ts:60-61 | Low view, playing uphill: the eye looks up so the cup stays below this fraction of the screen height, moving the horizon down by at most the second | 0.125 / 0.09 | "Pin hides under the info strip on uphill holes": raise both (0.15 / 0.12). "View tips about when I aim uphill": lower the second (0 turns it off) |
| `PLAYER_TERRAIN_COLS` / `PLAYER_TERRAIN_TOL_PX` | render/tuning.ts:63, 65 | Low view: columns across the screen the ground's rise is followed at, and how straight the ground must be for neighbouring columns to be drawn as one piece | 6 / 1 px | "Low view stutters over hills": lower the columns (3) or raise the tolerance (2). "Hills beside the fairway look faceted": raise the columns (8) |
| `PLAYER_HIDDEN_PIN_ALPHA` | render/tuning.ts:69 | Low view: how strongly the pin shows through a hill that hides it | 0.55 | "Can't find the pin behind a hill": raise. "Pin looks like it floats in front of the hill": lower |
| `SKYLINE` | render/palette.ts:109 | Low view: the far hills and the line of woods on the horizon (colour, height as a fraction of the screen, bumpiness per layer) | far hills 0.075, nearer hills 0.042, woods 0.013 | "Horizon looks empty": raise the heights. "Mountains are distracting": lower them, or delete a layer |
| `SLOPE_MARK_ALPHA` / `SLOPE_MARK_SPEED_PX` | render/palette.ts:155, 165 | Green slope marks: peak strength and drift speed (CSS px per second per unit slope, 2% = 24 px/s) | 0.55 / 1200 | "Can't read the slope": raise the alpha. "Marks are busy": lower it, or raise `SLOPE_MARK_MIN_SLOPE` (line 158, 0.004) so gentle slopes show none |
| `SLOPE_MARK_SPACING_PX` / `SLOPE_MARK_CLEAR_PX` | render/palette.ts:160, 168 | Marks sit about this far apart on screen; none within the second distance of the ball to cup line | 46 / 28 | "Green looks cluttered": raise the spacing. "Marks get in the way of the putt line": raise the clear distance |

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
| `GREEN_BUMP_SHADE_SLOPE` | render/palette.ts:47 | Green shading: the slope that gets half the full light or shade. `GREEN_BUMP_SHADE_MAX` (line 30, 0.17) is the full amount | 0.014 | "Can't see the rolls on the green": lower (0.008). "Hard line between a roll's light and dark sides": raise (0.02) |
| `ROUGH_FIRST_CUT` / `ROUGH_DEEP` / `ROUGH_DEEP_TIP` | render/palette.ts (Cuts of rough) | Colours of the first cut, deep rough and its straw tips (ordinary rough is `ROUGH`) | `#557d3e` / `#53673a` / `#8a8c5c` | "Deep rough looks like dirt": move ROUGH_DEEP toward ROUGH. "Can't tell the cuts apart": move them away from it |
| `ROUGH_HEIGHTS` / `ROUGH_TUFT` | render/palette.ts (Cuts of rough) | How tall each cut stands for shading, and how tufty it is (first cut, rough, deep) | [0, 1, 2.6] / [0.1, 0.55, 1.2] | "Rough looks flat": raise the later numbers. "Rough looks noisy": lower ROUGH_TUFT |
| `ROUGH_RELIEF` / `ROUGH_SHADOW` / `ROUGH_SHADOW_YD` | render/palette.ts (Cuts of rough) | Strength of the light and dark sides of tufts and cut edges, the darkness of the shadow taller grass throws, and its length | 0.11 / 0.2 / 1 | "Can't see where the deep rough starts": raise ROUGH_SHADOW or its length. "Edges look outlined": lower |
| `ROUGH_BAKE_MAX_PX_PER_YD` | render/tuning.ts | Finest resolution the cuts of rough are drawn at (the sharp green bake scales them up) | 8 | "Rough looks soft when zoomed in on the green": raise (slower hole load) |
| Colours | render/palette.ts:5-50 | Rough, fairway, green, sand, water colours and textures | DESIGN 8.1 | "Too dark": lighten the hex values |
| HUD colours | ui/styles.css:2-10 | Panels, text, amber accent | | |
| `MASTER_GAIN` | audio/tuning.ts:3 | Overall volume | 0.6 | "Too loud": lower |
| `HAPTIC_FULL_MS` / `HAPTIC_IMPACT_MS` / `HAPTIC_HOLED_MS` | audio/tuning.ts:22-24 | Vibration lengths (Android only; iOS Safari has none) | 12 / 22 / [40,60,90] ms | "Can't feel the full-backswing tick": raise the first |
