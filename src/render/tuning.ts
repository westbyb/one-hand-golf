// Render tuning: bake resolution and camera behaviour (DESIGN 8.2, 8.3). Colours live in palette.ts.

// ---- Bake ----
export const BAKE_PX_PER_YD = 4; // ground bake resolution
export const BAKE_MAX_PX = 4096; // largest bake side; resolution drops to fit
export const GREEN_BAKE_PX_PER_YD = 32; // sharper green bake for putting (drops to fit GREEN_BAKE_MAX_PX)
export const GREEN_BAKE_MAX_PX = 2048; // largest green bake side
export const GREEN_BAKE_MARGIN_YD = 6; // green bake reaches this far past the green
export const NOISE_COARSE_YD = 7; // cell size of the slow mottling noise
export const ROUGH_BAKE_MAX_PX_PER_YD = 8; // the cuts of rough are drawn no finer than this and scaled up (the sharp green bake would cost 16 times the work for tufts nobody can tell apart)
export const GREEN_BAKE_MIN_ZOOM = 5; // CSS px per yard above which the green bake is drawn
export const MAX_DPR = 2; // device pixel ratio cap

// ---- Camera ----
export const BALL_ANCHOR_Y = 0.5; // ball sits at this fraction of screen height when aiming (above the thumb zone at 0.55)
export const AIM_TOP_MARGIN = 0.12; // club's full distance lands this far below the top (fraction of height)
export const AIM_MIN_FIT_YD = 25; // aiming never zooms in further than fitting this distance
export const FLIGHT_ANCHOR_Y = 0.45; // follow point sits here while the ball flies (the ball trails it a little)
export const FLIGHT_LOOKAHEAD_S = 0.45; // follow point leads the ball by this many seconds of velocity
export const FLIGHT_ZOOM_OUT_PER_YD = 0.012; // zoom falls by this fraction per yard of height
export const FLIGHT_MIN_ZOOM_FRAC = 0.55; // zoom never drops below this fraction of the aiming zoom
export const PUTT_CUP_Y = 0.2; // putting: zoom puts the cup this far down the screen (fraction of height, clear of the info strip) when aimed straight at it; the ball stays at BALL_ANCHOR_Y
export const PUTT_MIN_FIT_YD = 3; // closest putting zoom: ball to cup line spans this many yards (tap-ins)
export const PUTT_MAX_FIT_YD = 45; // furthest putting zoom: never fits more than this many yards (very long putts)
export const PUTT_FRAME_AIM_RAD = (30 * Math.PI) / 180; // cup stays in frame with the side margin for any aim within this angle of it (radians)
export const PUTT_SIDE_MARGIN = 0.1; // cup keeps at least this far in from the screen sides (fraction of width)
export const PUTT_BOTTOM_MARGIN = 0.1; // while rolling, a cup behind the ball keeps this far above the bottom (fraction of height)
export const PUTT_RESULT_HOLD_S = 1.0; // seconds the close putting view holds after the ball drops, lips out or stops, before the next state takes the camera
export const PUTT_PATH_FULL_FRAC = 1; // putting aim line (the predicted roll): fraction of its length drawn at full strength before it fades to nothing at the stop; the stop marker shows only at 1 (1 = whole read shown, lower keeps some of the read for the player)
export const SMOOTH_RATE_PUTT_ROLL = 8; // position easing while a putt rolls, 1/seconds (zoom keeps SMOOTH_RATE so the close-in is gentle)
export const HOLE_FADE_S = 0.5; // a new hole fades in from the backdrop over this many seconds, and its zoom eases from the last view's
export const OVERVIEW_MARGIN = 0.06; // overview border, fraction of the smaller screen side
export const OVERVIEW_TOP_RESERVE = 0.08; // overview keeps clear of the info strip (fraction of height)
export const OVERVIEW_BEHIND_YD = 20; // map after a shot: course kept behind the ball, yards (the rest already played is left out)
export const OVERVIEW_MIN_YD = 80; // map never frames less than this across or up, yards, so close to the green it still shows the approach
export const GREEN_VIEW_PAD_YD = 5; // green view: fringe shown around the green, yards on each side
export const GREEN_VIEW_BOTTOM = 0.55; // green view fits the green above this line (fraction of height, the thumb zone top)
export const SMOOTH_RATE = 4; // camera easing, 1/seconds (higher is snappier)
export const SMOOTH_RATE_FLIGHT = 6; // easing while following the ball

// ---- Player-level camera (the Low view: behind the ball, in perspective; the map stays top-down) ----
export const PLAYER_HORIZON_Y = 0.15; // horizon sits this far down the screen (fraction of height), just under the info strip; the ball keeps BALL_ANCHOR_Y
export const PLAYER_AIM_BACK_PER_YD = 0.12; // aiming and flight: the eye stands this many yards behind the ball per yard of club distance (keeps the landing area the same height up the screen for every club)
export const PLAYER_AIM_BACK_MIN_YD = 6; // aiming: never stands closer behind the ball than this (chips)
export const PLAYER_AIM_BACK_MAX_YD = 26; // aiming: nor further back than this (driver)
export const PLAYER_AIM_EYE_PER_BACK = 0.32; // aiming and flight: eye height per yard stood back; lower is closer to the ground but a narrower view
export const PLAYER_PUTT_BACK_PER_YD = 0.5; // putting: the eye stands this many yards behind the ball per yard of putt
export const PLAYER_PUTT_BACK_MIN_YD = 2; // putting: never closer behind the ball than this (tap-ins)
export const PLAYER_PUTT_BACK_MAX_YD = 12; // putting: nor further back than this (long putts)
export const PLAYER_PUTT_EYE_PER_BACK = 0.35; // putting: eye height per yard stood back (crouched behind the ball reading the line)
export const PLAYER_NEAR_YD = 0.5; // nothing is drawn closer to the eye than this, yards along the view
export const PLAYER_FAR_YD = 700; // ground beyond this many yards along the view is left to the haze
export const PLAYER_STRIP_FRAC = 0.015; // the ground is drawn in strips this tall as a fraction of their distance below the horizon (smaller is smoother but slower)
export const PLAYER_STRIP_MIN_PX = 1; // thinnest ground strip, CSS px
export const PLAYER_STRIP_PAD_PX = 1.5; // each ground strip runs on this many device px under the nearer one, so no seam shows between them
export const PLAYER_HAZE_FRAC = 0.22; // distance haze reaches this far from the horizon toward the ball (fraction of that gap)
export const PLAYER_HAZE_MIN_YD = 60; // ...but the haze never starts nearer the eye than this many yards (short shots stand close, and a bank just past the green should not be fogged)
export const PLAYER_SQUASH_MIN = 0.15; // the cup, shadows and rings lying on the ground never flatten below this height to width ratio
export const PLAYER_NEAR_TREE_ALPHA = 0.35; // trees between the eye and the ball are see-through to this alpha so they never hide the shot
export const PLAYER_TREE_FADE_FROM = 0.6; // trees fade into the haze from this fraction of PLAYER_FAR_YD
export const PLAYER_TRUNK_FRAC = 0.2; // trunk width as a fraction of the canopy radius (twice sim TREE_TRUNK_FRAC, so the trunk drawn is the trunk hit)
export const PLAYER_TREE_DETAIL_PX = 5; // trees whose canopy is narrower than this many px on screen (far away) are drawn plain: no limbs, no lobes
export const PLAYER_TREE_LOBE = 0.45; // the lobes that break a canopy's outline are this fraction of its radius wide (they poke a few percent past the egg the ball meets)
export const PLAYER_TREE_SHAPE_SEED = 0x7ee5; // seed of each tree's own limbs and lobes (any number: change it to reshuffle them)
export const PLAYER_TERRAIN_EXAGGERATION = 1.5; // player view: hills are drawn this many times taller than they play, so climbs and drops read at a glance (1 = true height)
export const PLAYER_CUP_TOP_Y = 0.125; // player view, playing uphill: the eye looks up (the horizon moves down the screen) so the cup stays below this fraction of the screen height, clear of the info strip
export const PLAYER_LOOK_UP_MAX = 0.09; // ...but the horizon never moves down more than this fraction of the screen height
export const PLAYER_LOOK_UP_FROM = 1.5; // ...and only for a cup further from the eye than this many times the eye's distance behind the ball (twice that for the full effect)
export const PLAYER_TERRAIN_COLS = 6; // player view: the ground's rise is followed at this many columns across the screen, so banks and hollows beside the line stand up too (fewer is faster, 1 = one tilt across the whole view)
export const PLAYER_TERRAIN_SMOOTH_YD = 8; // ...a column wider than this many yards of ground (far away) averages the ground across its width, so far hills do not shimmer as the view turns
export const PLAYER_TERRAIN_TOL_PX = 1; // ...neighbouring columns are drawn as one piece while the ground between them is straight to within this many CSS px (higher is faster, lower follows small bumps more closely)
export const PLAYER_PROFILE_STEP_YD = 2; // player view over terrain: the ground's rise is sampled this often (yards of depth) near the eye
export const PLAYER_PROFILE_GROW = 0.025; // ...and further out every this fraction of the depth, whichever is longer
export const PLAYER_AIM_LINE_STEPS = 32; // player view over hills: the aim line follows the ground in this many straight pieces
export const PLAYER_HIDDEN_PIN_ALPHA = 0.55; // player view: the part of the pin behind a hill shows through it at this alpha, so the target is never lost
export const PLAYER_GROUND_SMOOTH_YD = 40; // player view: past the hole bounds the land carries on at the level of the nearest edge, smoothed over about this many yards each way (the land beyond is not modelled, and unsmoothed every mound on the edge would run to the horizon as a rut)
export const PLAYER_GROUND_FADE_YD = 40; // ...easing from the true ground to that smoothed level over this many yards past the bounds
export const PLAYER_GROUND_OVERSCAN = 0.6; // player view over terrain: ground this far below the screen (fraction of its height) is still drawn, so near ground that rises comes into view
export const VIEW_SWITCH_FADE_S = 0.25; // switching between the top and player views dips through the backdrop for this many seconds

// ---- Rolling ball: its markings turn as it rolls (looks only; colours and sizes are in palette.ts) ----
export const BALL_ROLL_GEAR = 0.6; // turns drawn per true rolling turn; under 1 keeps a quick putt's markings readable instead of strobing
export const BALL_MARK_BLUR_FROM = 22; // rad/s of drawn turn where the markings start to blur away
export const BALL_MARK_BLUR_FULL = 60; // rad/s of drawn turn where the markings are gone (a fast ball is a plain white blur)
export const BALL_MARK_FADE_PER_S = 6; // marking alpha change per second (blurs in and out, never pops)
export const BALL_FLIGHT_SPIN_RAD_S = 14; // drawn backspin in the air, rad/s (the true spin would only strobe)

// ---- The drop into the cup (looks only: the sim has already holed the putt, see render/roll.ts) ----
export const CUP_DROP_GRAVITY = 7; // yd/s2 pulling the ball down into the cup (10.7 is real; lower is slower and floatier)
export const CUP_DEPTH_YD = 0.11; // depth of the cup (a real one is at least 4 in)
export const CUP_LIP_PULL = 1.5; // yd/s2 a ball on the lip is drawn toward the middle; higher curls an edge putt in sooner
export const CUP_RIM_DAMP = 1.5; // 1/s, speed a ball loses while it rides the rim; higher shortens a lip-in's trip around the edge
export const CUP_WALL_BOUNCE = 0.3; // speed kept bouncing off the cup wall, fraction
export const CUP_FLOOR_BOUNCE = 0.3; // speed kept bouncing off the bottom, fraction
export const CUP_FLOOR_DAMP = 7; // 1/s, how fast the ball stops rattling around on the bottom
export const CUP_REST_SPEED = 0.03; // yd/s, under this on the bottom the ball lies still
export const CUP_STEER_FRAC = 0.9; // a ball whose line would just miss is steered to cross this fraction of the cup radius from the middle
export const CUP_TAP_IN_S = 0.35; // seconds a tap-in (gimme) takes to roll from where it lay to the rim
export const CUP_TAP_IN_MAX_YD = 1; // from further out than this (a picked-up ball) nothing rolls: the ball is simply in the cup
export const CUP_DROP_MAX_S = 1.6; // the drop is over by now whatever happens (safety net)
// The cup's lens (render/cupView.ts): where the cup is drawn bigger than the capture circle, the ball,
// its shadow and the putt line are drawn pushed out from it to match, so what looks over the hole is.
export const CUP_LENS_REACH = 5; // the push fades out this many extra cup radii beyond the rim (extra = drawn minus true radius); under 2 would fold the view, higher is gentler and wider
export const CUP_LENS_Z_FROM_YD = 0.15; // a ball up to this high (a hop off the lip) gets the whole lens
export const CUP_LENS_Z_GONE_YD = 1; // and one this high or higher none: a ball flying over the pin is drawn where it is
export const CUP_DIP_MAX_FRAC = 0.8; // a ball crossing the cup too fast to drop is drawn sinking at most this fraction of its radius before the far lip knocks it out
export const CUP_BALL_MAX_FRAC = 0.45; // far away the ball is drawn bigger than true: tipping in it shrinks to at most this fraction of the drawn cup radius so it fits the hole
