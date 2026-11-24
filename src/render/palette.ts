// Every colour and style number for the course look (DESIGN 8.1). Natural, slightly
// desaturated, soft shadows, no outlines. Sizes are yards unless the name says px.

// ---- Ground ----
export const ROUGH = '#4c7038'; // rough base
export const ROUGH_NOISE_FINE = 0.07; // rough fine speckle, +- fraction of brightness
export const ROUGH_NOISE_COARSE = 0.06; // rough slow mottling, +- fraction of brightness
export const OOB = '#3c5a2f'; // out of bounds: darker, unkept ground
export const OOB_NOISE_FINE = 0.09; // out-of-bounds speckle
export const BACKDROP = '#3c5a2f'; // beyond the hole bounds

export const FAIRWAY = '#6a9a4a'; // fairway base
export const FAIRWAY_CUT = '#5c8742'; // first cut between rough and fairway, soft edge
export const FAIRWAY_CUT_YD = 2.2; // width of the first cut stroke (half shows outside)
export const MOW_STRIPE_YD = 9; // width of one mow stripe
export const MOW_STRIPE_LIGHT = 'rgba(255,255,255,0.045)'; // light stripe overlay (~4% lightness step)
export const MOW_STRIPE_DARK = 'rgba(0,0,0,0.035)'; // dark stripe overlay
export const FAIRWAY_NOISE_FINE = 0.025; // fairway grain
export const FAIRWAY_NOISE_COARSE = 0.03; // fairway mottling

export const TEE = '#6fa04e'; // tee box, a touch lighter than fairway
export const TEE_EDGE_YD = 1; // soft cut around the tee box

export const GREEN = '#7db35c'; // putting surface
export const FRINGE = '#8cbd6a'; // thin lighter fringe ring
export const FRINGE_YD = 2; // fringe stroke width (half shows outside the green)
export const GREEN_NOISE_FINE = 0.012; // green is smoother
export const GREEN_NOISE_COARSE = 0.015; // green mottling
export const GREEN_SLOPE_SHADE = 1.6; // brightness change per unit slope facing the sun (reads contours)

export const SAND = '#d8c79a'; // bunker sand
export const SAND_LIP_SHADOW = 'rgba(70,55,30,0.10)'; // one pass of the soft lip shadow
export const SAND_LIP_PASSES = 4; // stacked strokes that fake a blur
export const SAND_LIP_YD = 0.9; // lip shadow width step per pass
export const SAND_LIP_SHIFT_YD = 0.7; // lip shadow shift along the sun's shadow direction
export const SAND_BANK = 'rgba(30,40,20,0.18)'; // grass bank darkening just outside the sand
export const SAND_BANK_YD = 1.4; // bank stroke width
export const SAND_NOISE_FINE = 0.05; // light grain

export const WATER_NEAR = '#3d6c88'; // water gradient start
export const WATER_FAR = '#2f566f'; // water gradient end
export const WATER_BANK = 'rgba(25,35,20,0.22)'; // muddy bank just outside the water
export const WATER_BANK_YD = 1.4; // bank stroke width
export const WATER_EDGE_DEPTH = 'rgba(20,40,55,0.25)'; // darker band inside the water edge
export const WATER_EDGE_YD = 3; // inner band stroke width
export const WATER_NOISE_FINE = 0.012; // barely-there ripple grain
export const WATER_HIGHLIGHT = 'rgba(225,238,245,1)'; // drifting highlight colour (alpha via globalAlpha)
export const WATER_HIGHLIGHT_ALPHA = 0.1; // peak highlight alpha
export const WATER_HIGHLIGHT_TILE_YD = 40; // highlight pattern tile size
export const WATER_HIGHLIGHT_COUNT = 9; // streaks per tile
export const WATER_DRIFT_YD_S = 0.6; // highlight drift speed, yards per second
export const WATER_SHIMMER_HZ = 0.07; // slow pulse of highlight strength

// ---- Trees ----
export const CANOPY_DARK = '#2f5730'; // lower canopy blobs
export const CANOPY_LIGHT = '#3b6a39'; // upper, sunlit blobs
export const CANOPY_HILITE = 'rgba(150,180,110,0.16)'; // sun-side sheen on the top blob
export const CANOPY_NOISE_FINE = 0.08; // leaf texture
export const CANOPY_BLOBS = 5; // blobs per tree (first is the big base)
export const TREE_SHADOW = 'rgba(15,30,10,0.34)'; // ground shadow centre
export const TREE_SHADOW_EDGE = 'rgba(15,30,10,0)'; // ground shadow edge
export const TREE_SHADOW_LEN = 0.35; // shadow offset per yard of tree height

// ---- Sun ----
export const SUN_SHADOW_DIR = { x: 0.78, y: 0.62 }; // world direction shadows fall (unit-ish, light from top-left)

// ---- Ball ----
export const BALL = '#f4f3ee'; // ball fill
export const BALL_RIM = 'rgba(40,40,40,0.55)'; // hairline rim
export const BALL_RIM_PX = 0.75; // rim width, CSS px
export const BALL_RADIUS_YD = 0.6; // drawn size in yards (exaggerated so it reads)
export const BALL_MIN_PX = 3; // never smaller than this on screen
export const BALL_MAX_PX = 7; // never larger than this at rest
export const BALL_GROW_PER_YD = 0.012; // drawn size grows with height (comes toward the eye)
export const BALL_SHADOW = 'rgba(10,20,5,1)'; // shadow colour (alpha via globalAlpha)
export const BALL_SHADOW_ALPHA = 0.35; // shadow alpha on the ground
export const BALL_SHADOW_FADE_YD = 40; // shadow alpha halves by this height
export const BALL_SHADOW_LEN = 0.6; // shadow offset per yard of height
export const BALL_HIGH_YD = 9; // above this height the ball draws over tree canopies

// ---- Pin and cup ----
export const CUP = 'rgba(20,25,15,0.85)'; // cup hole
export const POLE = '#e9e6dc'; // pole
export const POLE_PX = 1.5; // pole width, CSS px
export const POLE_YD = 2.4; // pole height
export const POLE_MIN_PX = 16; // pole length on screen [min, max]
export const POLE_MAX_PX = 56;
export const POLE_SHADOW = 'rgba(10,20,5,0.25)'; // pole ground shadow
export const FLAG = '#b8463b'; // muted red flag
export const FLAG_LEN_FRAC = 0.42; // flag length as a fraction of pole length
export const FLAG_DROP_FRAC = 0.28; // flag height as a fraction of pole length
export const FLAG_FULL_MPH = 18; // wind at which the flag flies fully out
export const FLAG_FLUTTER_HZ = 1.3; // flutter speed
export const FLAG_FLUTTER = 0.12; // flutter amount, fraction of flag length

// ---- Aim aid ----
export const AIM_LINE = 'rgba(245,242,230,0.55)'; // aim line
export const AIM_LINE_PX = 1.25; // aim line width, CSS px
export const AIM_DASH_PX = [6, 6]; // aim line dash, CSS px
export const AIM_CIRCLE = 'rgba(245,242,230,0.7)'; // landing circle
export const AIM_CIRCLE_FILL = 'rgba(245,242,230,0.10)'; // landing circle fill
export const AIM_CIRCLE_YD = 4; // landing circle radius
export const AIM_CIRCLE_MIN_PX = 7; // landing circle never smaller than this
export const AIM_CIRCLE_MAX_PX = 16; // nor larger (putting zoom)

// ---- Slope marks on the green ----
export const SLOPE_MARK = 'rgba(245,250,235,1)'; // mark colour (alpha via globalAlpha)
// Tuned so a 2% slope reads at a glance (clear dashes, ~0.6 yd/s drift) and a flat spot stays quiet.
export const SLOPE_MARK_ALPHA = 0.5; // peak alpha of a mark on a slope of SLOPE_MARK_FULL_SLOPE or more
export const SLOPE_MARK_ALPHA_MIN = 0.16; // peak alpha of a mark on the faintest slope still marked
export const SLOPE_MARK_FULL_SLOPE = 0.025; // slope (fall per yard) at which marks reach full alpha and length
export const SLOPE_MARK_MIN_SLOPE = 0.003; // flatter than this, no mark (a flat spot reads flat, no clutter)
export const SLOPE_MARK_SPACING_YD = 2.4; // grid spacing of marks
export const SLOPE_MARK_LEN_YD = 0.55; // dash length at full slope
export const SLOPE_MARK_LEN_MIN_FRAC = 0.55; // dash length on the faintest slope, fraction of the full length
export const SLOPE_MARK_LEN_MIN_PX = 7; // full dash is never shorter than this on screen (zoomed-out putts)
export const SLOPE_MARK_WIDTH_YD = 0.1; // dash width
export const SLOPE_MARK_WIDTH_MIN_PX = 1.6; // dash is never thinner than this on screen
export const SLOPE_MARK_TRAVEL_YD = 1.4; // distance a mark drifts before it fades and restarts
export const SLOPE_MARK_SPEED = 30; // drift speed, yards per second per unit slope (2% = 0.6 yd/s)
export const SLOPE_MARK_MIN_SPEED = 0.15; // slowest drift on a near-flat spot, yards per second
export const SLOPE_MARK_MAX_SPEED = 1.4; // fastest drift, yards per second
export const SLOPE_MARK_BANDS = 4; // fade bands along a mark's life (one stroke each)
export const SLOPE_MARK_LEVELS = 3; // strength levels (alpha steps by slope), strokes = bands x levels

// ---- UI (for later DOM work) ----
export const UI_PANEL = 'rgba(18,22,18,0.62)'; // dark translucent panel
export const UI_TEXT = '#f2efe4'; // off-white text
export const UI_ACCENT = '#e6a83c'; // the one amber accent
export const UI_FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"; // system font
