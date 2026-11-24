// Render tuning: bake resolution and camera behaviour (DESIGN 8.2, 8.3). Colours live in palette.ts.

// ---- Bake ----
export const BAKE_PX_PER_YD = 4; // ground bake resolution
export const BAKE_MAX_PX = 4096; // largest bake side; resolution drops to fit
export const GREEN_BAKE_PX_PER_YD = 16; // sharper green bake for putting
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
export const PUTT_FIT_SCALE = 1.6; // putting view fits this times the distance to the cup
export const PUTT_MIN_FIT_YD = 14; // putting view fits at least this many yards
export const PUTT_MAX_FIT_YD = 45; // and at most this many
export const OVERVIEW_MARGIN = 0.06; // overview border, fraction of the smaller screen side
export const OVERVIEW_TOP_RESERVE = 0.08; // overview keeps clear of the info strip (fraction of height)
export const SMOOTH_RATE = 4; // camera easing, 1/seconds (higher is snappier)
export const SMOOTH_RATE_FLIGHT = 6; // easing while following the ball
