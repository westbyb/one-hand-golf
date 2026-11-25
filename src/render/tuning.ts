// Render tuning: bake resolution and camera behaviour (DESIGN 8.2, 8.3). Colours live in palette.ts.

// ---- Bake ----
export const BAKE_PX_PER_YD = 4; // ground bake resolution
export const BAKE_MAX_PX = 4096; // largest bake side; resolution drops to fit
export const GREEN_BAKE_PX_PER_YD = 32; // sharper green bake for putting (drops to fit GREEN_BAKE_MAX_PX)
export const GREEN_BAKE_MAX_PX = 2048; // largest green bake side
export const GREEN_BAKE_MARGIN_YD = 6; // green bake reaches this far past the green
export const NOISE_COARSE_YD = 7; // cell size of the slow mottling noise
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
export const SMOOTH_RATE = 4; // camera easing, 1/seconds (higher is snappier)
export const SMOOTH_RATE_FLIGHT = 6; // easing while following the ball
