// Every colour and style number for the course look (DESIGN 8.1). Natural, slightly
// desaturated, soft shadows, no outlines. Sizes are yards unless the name says px.

// ---- Ground ----
export const ROUGH = '#4c7038'; // rough base
export const ROUGH_NOISE_FINE = 0.07; // rough fine speckle, +- fraction of brightness
export const ROUGH_NOISE_COARSE = 0.06; // rough slow mottling, +- fraction of brightness
export const OOB = '#3c5a2f'; // out of bounds: darker, unkept ground
export const OOB_NOISE_FINE = 0.09; // out-of-bounds speckle
export const BACKDROP = '#3c5a2f'; // beyond the hole bounds
// Cuts of rough (render/rough.ts): each cut has its own colour and stands taller than the last, so
// its sun side catches a light rim, its lee throws a soft shadow and its tufts shade one another.
export const ROUGH_FIRST_CUT = '#557d3e'; // first cut: between the fairway's edge and the rough
export const ROUGH_DEEP = '#53673a'; // deep rough: drier, olive long grass
export const ROUGH_DEEP_TIP = '#8a8c5c'; // straw seed heads on the tallest deep-rough tufts
export const ROUGH_DEEP_TIP_MIX = 0.3; // how far the tallest tufts shift to that colour
export const ROUGH_CUT_EDGE_YD = 0.3; // the mown line between first cut and rough is blended over this far each side
export const ROUGH_DEEP_EDGE_YD = 0.7; // the deep rough's edge is blended over this far each side...
export const ROUGH_DEEP_RAG_YD = 1.3; // ...and its clumps push that edge in and out by up to this much
export const ROUGH_HEIGHTS: readonly [number, number, number] = [0, 1, 2.6]; // how tall each cut stands for shading (first cut, rough, deep), in shade units
export const ROUGH_TUFT: readonly [number, number, number] = [0.1, 0.55, 1.2]; // tuft height +- per cut, same units
export const ROUGH_TUFT_FINE_YD = 0.55; // size of the small tufts
export const ROUGH_TUFT_CLUMP_YD = 1.7; // size of the clumps
export const ROUGH_TUFT_CLUMP_MIX: readonly [number, number] = [0.3, 0.7]; // share of clumps in the tufts [rough, deep rough]
export const ROUGH_RELIEF_YD = 0.3; // a tuft or cut edge is lit by its height change over this far each way along the sun's line
export const ROUGH_RELIEF = 0.11; // brightness change per shade unit of that height change
export const ROUGH_RELIEF_MAX = 0.2; // cap on it, lighter or darker
export const ROUGH_SHADOW_YD = 1; // taller grass this far toward the sun shades a spot
export const ROUGH_SHADOW_SOFT = 1.5; // full shadow once it stands this many shade units taller
export const ROUGH_SHADOW = 0.2; // light lost in full shadow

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
export const GREEN_SLOPE_SHADE = 1.6; // whole-green tilt: brightness change per unit slope facing the sun
export const GREEN_BUMP_SHADE_MAX = 0.17; // bump hillshade: most brightening/darkening on a sun-facing/away slope
// Course hills (render/hillshade.ts): sun-facing slopes take a warm light, the far sides a cool shade.
export const HILLSHADE_SUN_ELEV_RAD = 0.7; // how high the sun stands for hill shading, radians above the ground (lower = longer shading)
export const HILLSHADE_EXAGGERATION = 2.4; // slopes are shaded as if this many times steeper, so gentle swells still read from above
export const HILLSHADE_BROAD_YD = 14; // the hole's broad shape is its ground smoothed over about this many yards each way...
export const HILLSHADE_BROAD_EXAGGERATION = 6; // ...and is shaded as if this many times steeper (its slopes are far gentler than a mound's), so the climb, valley or crest reads before the mounds do
export const HILLSHADE_CAST_ELEV_RAD = 0.42; // sun height for the cast shadows in the lee of banks and mounds, radians (lower = longer shadows)
export const HILLSHADE_CAST_REACH_YD = 36; // ground this far toward the sun can shade a spot
export const HILLSHADE_CAST_SOFT_YD = 3; // a spot is in full shadow once the ground toward the sun stands this far above the sun's ray (exaggerated yards); less than that is penumbra
export const HILLSHADE_CAST = 0.16; // light lost in full cast shadow (0 = no cast shadows)
export const HILLSHADE_LIGHT = 0.75; // overlay alpha per unit of extra light on a sun-facing slope
export const HILLSHADE_DARK = 1.1; // overlay alpha per unit of lost light on a slope facing away
export const HILLSHADE_HEIGHT_TINT = 0.014; // extra light per yard above the hole's mean height (darker below it)
export const HILLSHADE_HEIGHT_SPAN_YD = 9; // the height tint stops growing this far above or below the mean
export const HILLSHADE_MAX_ALPHA = 0.42; // never more overlay than this, even on the steepest bank
export const HILLSHADE_LIGHT_RGB: readonly [number, number, number] = [236, 238, 196]; // warm sunlit tint
export const HILLSHADE_SHADE_RGB: readonly [number, number, number] = [14, 32, 26]; // cool shade tint
export const GREEN_BUMP_SHADE_SLOPE = 0.014; // slope (yd/yd) toward or away from the sun that gives half the max hillshade: lower shows gentle rolls more but hardens the line between a roll's lit and shaded sides
export const GREEN_SHADE_FADE_STEPS = 6; // the green's relief shading fades out across the fringe in this many steps (more = smoother, a little slower to bake)
export const GREEN_HEIGHT_SHADE = 0.35; // brightness change per yard above/below the green centre (high side lighter)
export const GREEN_HEIGHT_MAX = 0.1; // cap on the height brightening/darkening
export const GREEN_HEIGHT_WARM = 0.25; // warm/cool hue shift as a share of the height shade (crowns warmer, hollows cooler)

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
export const TREE_SHADOW = 'rgba(15,30,10,0.38)'; // ground shadow centre
export const TREE_SHADOW_EDGE = 'rgba(15,30,10,0)'; // ground shadow edge
export const TREE_SHADOW_LEN = 0.75; // how far out a canopy's shadow lands per yard of its height above the ground (longer = lower sun, taller-looking trees)
export const TREE_SHADOW_STRETCH = 1.3; // the canopy's shadow is this many times longer along the sun's direction than across it
export const TREE_TRUNK_SHADOW = 'rgba(15,30,10,0.22)'; // the trunk's thin shadow from the foot to the canopy's shadow
export const TREE_TRUNK_SHADOW_FRAC = 0.22; // trunk shadow width as a fraction of the canopy radius
export const TREE_TRUNK_SHADOW_MIN_YD = 0.5; // thinnest trunk shadow, yards
export const TREE_FOOT_SHADE = 'rgba(12,26,10,0.4)'; // dark ground at the foot of a tree, under its canopy
export const TREE_FOOT_SHADE_FRAC = 0.8; // the dark patch at the foot reaches this fraction of the canopy radius
export const CANOPY_UNDER = '#274a29'; // shaded rim of the canopy's lower body (player view: the canopy's underside, over the open air below)
export const CANOPY_CROWN_SHADE = 'rgba(10,26,12,0.22)'; // the crown's shade on the body below it
export const CANOPY_CROWN_FRAC = 0.62; // the crown over the middle of a tree, as a fraction of the canopy radius
export const TREE_LEAN_YD = 11; // top view: crowns lean away from the middle of the screen as if they stood this many yards up (0 = flat trees)
export const TREE_LEAN_ALTITUDE = 1.1; // top view: ...seen by a camera this many screen heights above the ground (lower = more lean)
export const TREE_LEAN_MAX = 0.055; // top view: most lean, as a fraction of the distance from the middle of the screen (close-up views stop here)
export const TREE_LEAN_BODY = 0.45; // top view: the canopy's lower body leans this fraction of what the crowns do
export const TRUNK = '#4a3d2c'; // player view: tree trunk
export const CANOPY_SHADE = 'rgba(12,28,12,0.28)'; // player view: underside shade of a canopy

// ---- Sky (player view) ----
export const SKY_TOP = '#8fa9b8'; // top of the screen
export const SKY_HORIZON = '#c9d3cf'; // just above the horizon
export const HAZE = 'rgba(196,207,200,0.85)'; // distance haze at the horizon, fading to nothing toward the ball
export const HAZE_CLEAR = 'rgba(196,207,200,0)'; // haze colour at its near edge

// Skyline (render/horizon.ts): layers standing on the horizon, far to near. height: tallest point as
// a fraction of the screen height; base: the lowest point as a share of that; cells: bumps around
// the full compass (more = narrower hills); detail: share of the outline given to finer bumps.
export const SKYLINE: readonly { color: string; height: number; base: number; cells: number; detail: number }[] = [
  { color: '#b3c2c6', height: 0.075, base: 0.12, cells: 22, detail: 0.3 }, // far hills, almost sky
  { color: '#9fb2b0', height: 0.042, base: 0.18, cells: 38, detail: 0.35 }, // nearer hills
  { color: '#88a08e', height: 0.013, base: 0.45, cells: 420, detail: 0.5 }, // the line of woods on the horizon
];
export const SKYLINE_DETAIL_MUL = 3.7; // the finer bumps are this many times narrower than the layer's main ones
export const SKYLINE_STEP_PX = 6; // the skyline outline is drawn in steps this wide, CSS px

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
// Close up the ball eases from the exaggerated BALL_RADIUS_YD size to its true size so ball and
// cup keep true proportion. Below FROM zoom: exaggerated (clamped MIN..MAX px). Above FULL zoom:
// true size, never under BALL_MIN_PX. In between: smoothstep blend on zoom. Contrast on the green
// (#7db35c, about 2.2:1 against the white fill) is carried by the hairline rim and the shadow.
export const BALL_TRUE_RADIUS_YD = 0.0233; // a real ball is 1.68 in across
export const BALL_TRUE_FROM_ZOOM = 40; // CSS px per yard where the blend to true size starts
export const BALL_TRUE_FULL_ZOOM = 110; // CSS px per yard where the ball is drawn at true size
// The ball is a lit sphere: a soft highlight toward the sun easing to a cool shade on the far side.
export const BALL_HILITE = '#ffffff'; // brightest spot, toward the sun
export const BALL_SHADE = 'rgb(168,175,165)'; // shaded side (a little green from the grass)
export const BALL_HILITE_OFFSET = 0.4; // highlight centre, fraction of the radius from the middle toward the light
export const BALL_LIGHT_ELEV_RAD = 0.9; // how high the sun stands for the ball's shading, radians above the ground
// Printed markings that turn as the ball rolls: a line over the top, a short line under it and a
// dot on each side. They fade out on a small ball and blur away on a fast one (render/tuning.ts).
export const BALL_MARK = 'rgb(56,66,80)'; // line colour (alpha via globalAlpha)
export const BALL_DOT = 'rgb(150,78,64)'; // dot colour, a muted red
export const BALL_MARK_ALPHA = 0.8; // marking alpha on a slow ball
export const BALL_LINE_FRAC = 0.2; // line width, fraction of the ball radius
export const BALL_LINE_MIN_PX = 1; // line width floor, CSS px
export const BALL_DOT_FRAC = 0.2; // dot radius, fraction of the ball radius
export const BALL_LINE_HALF_RAD = 0.75; // the long line reaches this far either side of its middle, radians round the ball
export const BALL_CROSS_HALF_RAD = 0.4; // same for the short line on the far side
export const BALL_MARK_EDGE = 0.12; // markings this close to the ball's edge (0 = on it, 1 = facing the eye) are not drawn
export const BALL_MARK_MIN_PX = 3; // no markings on a ball drawn at or under this radius, CSS px
export const BALL_MARK_FULL_PX = 4.2; // full markings from this radius up (the putting view's ball is about 4.4)
// Holing: the ball rolls over the lip and drops (render/roll.ts); seen from above it ends up
// lying on the bottom, a little smaller and in the cup's shade.
export const HOLE_DROP_END_SCALE = 0.85; // ball radius on the bottom of the cup seen from above, fraction of its size at the lip
export const HOLE_DROP_DARKEN = 0.6; // alpha of the cup-dark tint over the ball on the bottom

// ---- Pin and cup ----
// The cup is drawn at the sim's capture radius (what you see is what catches the ball), but never
// smaller than CUP_MIN_PX. Layers: a thin lighter turf rim, the lit far wall, then a soft dark
// inner shadow pushed toward the sun side (two offset discs, clipped to the hole).
export const CUP_MIN_PX = 5; // minimum drawn cup radius, CSS px, before CUP_APPROACH_MUL (true size takes over above it, near 56 px/yd)
// Putting view: cup and ball are sized as a pair (render/cupView.ts). The cup is the capture size
// but never under CUP_PUTT_MIN_PX, and the ball is always PUTT_BALL_CUP_FRAC of a cup at its zoom,
// so the ball always looks like it fits the hole it is rolling at.
export const CUP_PUTT_MIN_PX = 10; // putting view: minimum drawn cup radius, CSS px (true size takes over above it, near 111 px/yd)
export const PUTT_BALL_CUP_FRAC = 0.3; // putting view: ball radius over cup radius at the same zoom (true size: a real ball is 0.4 of a real cup, but the drawn cup is the 1.5x capture hole, so 0.26; must stay at or under CUP_BALL_MAX_FRAC)
export const PUTT_HOP_GROW_PER_YD = 4; // putting view from above: the ball swells by this fraction per yard off the green, so a hop off the lip shows (the player view shows it by position)
export const CUP_WALL = 'rgb(66,62,44)'; // lit far wall of the hole (side away from the sun)
export const CUP_DEEP = 'rgb(13,16,9)'; // shadowed interior
export const CUP_SHADE_SOFT_A = 0.6; // alpha of the wider, softer shadow disc
export const CUP_SHADE_OFFSET = 0.32; // hard shadow disc offset toward the sun, fraction of cup radius
export const CUP_SHADE_SOFT_OFFSET = 0.16; // soft shadow disc offset toward the sun, fraction of cup radius
export const CUP_RIM = 'rgba(214,232,178,0.5)'; // cut-turf rim just outside the hole
export const CUP_RIM_FRAC = 0.14; // rim width, fraction of cup radius
export const CUP_RIM_MIN_PX = 0.8; // rim width floor, CSS px
// Far-away locator (putting view only, while the cup's true size is under CUP_MIN_PX): a soft pale ring
// that breathes slowly. Fades out as the true cup size grows from LOCATOR_FADE_FROM x min to min.
export const CUP_LOCATOR = 'rgba(244,242,228,1)'; // ring colour (alpha via globalAlpha)
export const CUP_LOCATOR_ALPHA = 0.32; // peak ring alpha
export const CUP_LOCATOR_RING_MUL = 1.6; // ring radius, multiple of the drawn cup radius
export const CUP_LOCATOR_BREATH = 0.12; // ring radius swing, fraction of the ring radius
export const CUP_LOCATOR_PERIOD_S = 2.6; // seconds per breath
export const CUP_LOCATOR_PX = 1.2; // thin ring line width, CSS px (a 3x wider faint line under it softens it)
export const CUP_LOCATOR_FADE_FROM = 0.7; // locator full below this true/min radius ratio, gone at 1
export const CUP_LOCATOR_FADE_PER_S = 2.5; // locator alpha change per second (fades, never pops)
// Tended pin (putting view only): pole and flag fade out as the ball comes within reach of the cup.
export const PIN_TEND_NEAR_YD = 2; // ball this close (6 ft) or closer: pin fully tended (hidden)
export const PIN_TEND_FAR_YD = 3.5; // ball this far (10.5 ft) or further: pin fully shown
export const PIN_FADE_PER_S = 2.5; // pin alpha change per second, so mode switches fade too
export const POLE = '#e9e6dc'; // pole
export const POLE_PX = 1.5; // pole width, CSS px
export const POLE_YD = 2.4; // pole height
export const POLE_MIN_PX = 20; // pole length on screen [min, max] (max: top view only)
export const POLE_MAX_PX = 56;
export const POLE_MAX_VIEW_FRAC = 0.4; // player view: the pole stands at true height, up to this fraction of the screen height
export const POLE_WIDTH_FRAC = 0.014; // pole width grows with its length (fraction of it), never under POLE_PX
// Playing to the green the cup is drawn larger so it reads at a distance; putting it eases to its putting size.
export const CUP_APPROACH_MUL = 1.8; // drawn cup radius multiple outside the putting view
export const CUP_APPROACH_EASE_PER_S = 2.5; // change of that multiple per second when the view switches
export const CUP_SQUASH_MIN = 0.25; // player view: the cup never flattens below this height to width ratio (the ground's floor is lower)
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
export const PUTT_PATH = 'rgba(245,242,230,0.75)'; // putting aim line: the predicted roll
export const PUTT_PATH_PX = 1.5; // its width, CSS px
export const PUTT_PATH_DASH_PX = [5, 5]; // its dash, CSS px
export const PUTT_PATH_FADE_STEPS = 8; // the faded end of the line is drawn in this many alpha steps
export const PUTT_STOP = 'rgba(245,242,230,0.85)'; // stop marker ring where the predicted roll ends
export const PUTT_STOP_FILL = 'rgba(245,242,230,0.18)'; // stop marker fill
export const PUTT_STOP_PX = 4; // stop marker radius, CSS px
export const PUTT_STOP_GAP_PX = 2; // the line ends this far short of the stop marker

// ---- Slope marks on the green ----
export const SLOPE_MARK = 'rgba(245,250,235,1)'; // mark colour (alpha via globalAlpha)
// Sized in screen px so they read the same at every putting zoom: a 2% slope gives clear dashes
// drifting about 24 px/s (level 2 of 3, near full alpha); under 0.4% there are none, so a flat green
// stays calm. Marks come from a fine world grid thinned by zoom to about SLOPE_MARK_SPACING_PX apart.
export const SLOPE_MARK_ALPHA = 0.55; // peak alpha of a mark on a slope of SLOPE_MARK_FULL_SLOPE or more
export const SLOPE_MARK_ALPHA_MIN = 0.1; // peak alpha of a mark on the faintest slope still marked
export const SLOPE_MARK_FULL_SLOPE = 0.025; // slope (fall per yard) at which marks reach full alpha and length
export const SLOPE_MARK_MIN_SLOPE = 0.004; // flatter than this, no mark (a flat spot reads flat, no clutter)
export const SLOPE_MARK_GRID_YD = 0.6; // finest grid of marks, yards (jittered); zoomed out it is thinned up to 8x in each direction
export const SLOPE_MARK_SPACING_PX = 46; // marks are drawn about this far apart on screen (ordered thinning of the grid by the putt's zoom)
export const SLOPE_MARK_LEN_PX = 18; // dash length at full slope, CSS px
export const SLOPE_MARK_LEN_MIN_FRAC = 0.5; // dash length on the faintest slope, fraction of the full length
export const SLOPE_MARK_HEAD_PX = 3.4; // width of a mark's round downhill head, CSS px; it tapers to a point uphill
export const SLOPE_MARK_ACCEL = 1.8; // drift eases in by this power, so marks start slow and speed up downhill
export const SLOPE_MARK_TRAVEL_PX = 30; // screen distance a mark drifts before it fades and restarts, CSS px
export const SLOPE_MARK_SPEED_PX = 1200; // drift speed, CSS px per second per unit slope (2% = 24 px/s)
export const SLOPE_MARK_MIN_SPEED_PX = 6; // slowest drift on a near-flat spot, CSS px per second
export const SLOPE_MARK_MAX_SPEED_PX = 40; // fastest drift, CSS px per second
export const SLOPE_MARK_CLEAR_PX = 28; // no mark centred within this of the line from the resting ball to the cup (covers its drift), so the read stays clean
export const SLOPE_MARK_BANDS = 4; // fade bands along a mark's life (one stroke each)
export const SLOPE_MARK_LEVELS = 3; // strength levels (alpha steps by slope), strokes = bands x levels

// ---- UI (for later DOM work) ----
export const UI_PANEL = 'rgba(18,22,18,0.62)'; // dark translucent panel
export const UI_TEXT = '#f2efe4'; // off-white text
export const UI_ACCENT = '#e6a83c'; // the one amber accent
export const UI_FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"; // system font
