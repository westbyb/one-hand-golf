// UI and game-flow tuning (DESIGN 3, 4, 8.2, 10.4). Seconds unless noted; CSS px for sizes.

// ---- Loop ----
export const MAX_FRAME_S = 0.25; // a longer frame (tab in background) is clipped to this before simulating
export const MAX_STEPS_PER_FRAME = 40; // never run more fixed steps than this in one frame

// ---- Hole intro fly-over ----
export const INTRO_HOLD_START_S = 0.9; // pause over the green before flying back
export const INTRO_SPEED_YDS = 170; // fly-over speed back along the centreline, yards per second
export const INTRO_MAX_FLY_S = 3.2; // the fly-back never takes longer than this (speed rises to fit)
export const INTRO_HOLD_END_S = 0.3; // pause over the tee before aiming starts
export const INTRO_FIT_YD = 150; // intro camera frames this many yards ahead of its focus
export const INTRO_MIN_LEG_YD = 20; // fly-over skips centreline points closer than this to the previous one

// ---- Flow ----
export const SETTLE_S = 0.7; // pause after the ball stops, before the rules are applied
export const HOLED_SETTLE_S = 0.4; // shorter pause when it drops
export const PENALTY_MSG_S = 2.4; // penalty message stays this long unless tapped away
export const HOLED_BANNER_S = 1.6; // "Birdie" banner before the score flash
export const CARD_S = 3.5; // score flash before the next hole, unless tapped away (the nine-hole summary waits for a tap)

// ---- Swing pad ----
export const RING_RADIUS_PX = 42; // power ring radius
export const PULL_MAX_PAD_FRAC = 0.75; // a full pull is never longer than this fraction of the swing pad's height (short phones)
export const RING_LIFT_PX = 62; // ring centre sits this far above the touch point, so the pulling thumb never covers it
export const RING_TICKS = [0.25, 0.5, 0.75]; // tick marks on the ring (DESIGN 4.3)
export const RING_TICK_LEN_PX = 9; // tick length, across the ring
export const DEPTH_DOT_PX = 5; // radius of the dot that marks the backswing depth on the guide line
export const TRACE_MAX_POINTS = 240; // longest flick trace kept
export const TRACE_FADE_S = 1.4; // trace and ring fade out over this after a shot
export const READOUT_S = 1.8; // power and shape readout stays this long after a shot
export const CANCEL_MSG_S = 1.4; // "cancelled" note stays this long
export const SLIGHT_SHAPE = 0.45; // |shape| below this reads as "slight"
export const PUSH_STRAIGHT_RAD = 0.0005; // putt push smaller than this reads as straight
export const SOFT_TEMPO = 0.9; // tempo below this adds "soft flick" to the readout

// ---- Aim and clubs ----
export const PUTT_AIM_MIN_YD = 2; // the putter aim line is never shorter than this (before a pull)
export const PUTT_RING_LABELS = [0.25, 0.5, 0.75, 1]; // pulls labelled in feet around the ring when putting (feet of this putt's range, sim/putt.ts)
export const PUTT_LABEL_GAP_PX = 17; // feet labels sit this far outside the ring
export const PUTT_CUP_MARK_PX = 6; // radius of the cup mark: a dark hole on the ring at the pull that rolls to the cup plus PUTT_MARK_PAST_YD (on a sloped putt, the pull the sim says does: see PLAYS_LIKE_MIN_FRAC)
export const PUTT_PLAYS_DY_PX = 17; // the distance readout ("18 ft, plays 21") sits this far below the live feet figure in the ring
export const FEET_PER_YD = 3; // putts are shown in feet
export const RISE_MIN_SHOWN_YD = 1.5; // yards; the pin's height above or below the ball shows next to its distance from this much
export const SHORT_NAME_MAX = 8; // club names longer than this use the short id (PW, GW, ...)
// Haptic timings live in src/audio/tuning.ts.
