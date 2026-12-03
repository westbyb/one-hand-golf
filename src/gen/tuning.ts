// Hole generator tuning (DESIGN.md section 6). Yards and radians unless noted.
// Pairs written [easy, hard] are blended by the hole's difficulty (0..1).
// Pairs written [min, max] are random ranges.

export type Range = readonly [number, number];

// ---- Par and length (6.2.1) ----
/** Draw weights for par 3/4/5. With the no-three-in-a-row rule the long-run mix becomes 25/50/25. */
export const PAR_WEIGHTS: Readonly<Record<3 | 4 | 5, number>> = { 3: 0.2, 4: 0.6, 5: 0.2 };
/** Longest allowed run of the same par. */
export const MAX_SAME_PAR_RUN = 2;
/** Tee-to-cup length range per par [min, max]. */
export const PAR_LENGTH_YD: Readonly<Record<3 | 4 | 5, Range>> = {
  3: [110, 220],
  4: [290, 440],
  5: [470, 570],
};

// ---- Difficulty (6.4) ----
/** Holes over which difficulty rises from 0 to 1 (hole 1 is 0). */
export const DIFFICULTY_RAMP_HOLES = 18;
/** Band the difficulty wobbles in after the ramp [min, max]. */
export const DIFFICULTY_WOBBLE: Range = [0.6, 1];
/** Periods in holes of the two sine waves that make the wobble. */
export const DIFFICULTY_WOBBLE_PERIODS: Range = [7, 3.3];
/** Weight of the first wobble wave (the second gets the rest). */
export const DIFFICULTY_WOBBLE_MIX = 0.6;

// ---- Routing (6.2.2) ----
/** Max random turn of the tee shot away from straight up the screen. */
export const START_HEADING_JITTER = 0.3;
/** Max total heading away from straight up, keeps holes portrait. */
export const MAX_HEADING_DEV = 0.75;
/** Distance from tee to the first landing zone [min, max]. */
export const FIRST_LANDING_YD: Range = [220, 260];
/** Distance between later landing zones [min, max]. */
export const NEXT_LANDING_YD: Range = [200, 230];
/** Shortest leg from the last landing zone to the cup; legs shrink to keep it. */
export const MIN_APPROACH_YD = 60;
/** Chance a par 4 has a dogleg [easy, hard]. */
export const DOGLEG_CHANCE_PAR4: Range = [0.35, 0.7];
/** Chance a par 5 has two doglegs instead of one [easy, hard]. */
export const TWO_DOGLEG_CHANCE_PAR5: Range = [0.25, 0.6];
/** Smallest dogleg bend. */
export const DOGLEG_ANGLE_MIN = 0.2;
/** Largest dogleg bend [easy, hard]. */
export const DOGLEG_ANGLE_MAX: Range = [0.35, 0.6];
/** Max bend at a landing zone without a dogleg. */
export const STRAIGHT_WOBBLE = 0.06;

// ---- Corridor and grid (6.2.3, 6.2.8) ----
/** Out-of-bounds distance from the centerline [min, max]; varies slowly along the hole. */
export const CORRIDOR_PAD_YD: Range = [60, 80];
/** Wavelength of the corridor width variation [min, max]. */
export const CORRIDOR_WAVE_YD: Range = [220, 380];
/** Corridor edges follow the centerline with corners rounded this far (keeps dogleg insides smooth). */
export const CORRIDOR_CORNER_CUT_YD = 90;
/** Spacing of the smoothed corridor line. */
export const CORRIDOR_STEP_YD = 10;
/** Extra bounds beyond the widest corridor. */
export const BOUNDS_MARGIN_YD = 2;
/** Surface grid cell size. */
export const GRID_CELL_YD = 1;

// ---- Shared path and shape smoothing ----
/** Spacing of resampled smooth paths. */
export const PATH_STEP_YD = 3;
/** How far before and after a dogleg the smooth path starts to curve. */
export const CORNER_CUT_YD = 45;
/** Corner cut never exceeds this fraction of the leg. */
export const CORNER_CUT_MAX_FRAC = 0.4;
/** Samples per rounded corner. */
export const CORNER_SAMPLES = 12;
/** Highest harmonic used to wobble blob outlines. */
export const BLOB_MAX_HARMONIC = 6;
/** Each harmonic's amplitude is irregularity * random in this range / (k - 1). */
export const BLOB_HARMONIC_AMP: Range = [0.3, 1];
/** Blob radius never drops below this fraction of its base radius. */
export const BLOB_MIN_RADIUS_FRAC = 0.6;
/** Ribbon end caps reach this fraction of the half width past the end. */
export const RIBBON_CAP_FRAC = 0.8;
/** Points per ribbon end cap. */
export const RIBBON_CAP_POINTS = 8;

// ---- Fairway (6.2.4) ----
/** Fairway width limits [min, max]. */
export const FAIRWAY_WIDTH_LIMITS_YD: Range = [25, 45];
/** Fairway base width [easy, hard]. */
export const FAIRWAY_BASE_WIDTH_YD: Range = [41, 30];
/** Amplitude of the slow fairway width variation. */
export const FAIRWAY_WIDTH_WOBBLE_YD = 6;
/** Weight of the first width wave (the second gets the rest). */
export const FAIRWAY_WAVE_MIX = 0.6;
/** Wavelength of the width variation [min, max]. */
export const FAIRWAY_WAVE_YD: Range = [90, 180];
/** Amplitude of the fairway drifting sideways off the centerline. */
export const FAIRWAY_SHIFT_YD = 3;
/** Fairway starts this far from the tee [min, max]. */
export const FAIRWAY_START_YD: Range = [60, 100];
/** Fairway runs into the green by this fraction of the green radius. */
export const FAIRWAY_INTO_GREEN_FRAC = 0.4;
/** Chance a par 3 gets a short apron of fairway before the green. */
export const PAR3_APRON_CHANCE = 0.6;
/** Par 3 apron length before the green edge [min, max]. */
export const PAR3_APRON_LEN_YD: Range = [20, 45];
/** Par 3 apron width [min, max]. */
export const PAR3_APRON_WIDTH_YD: Range = [22, 30];
/** Par 3 aprons wobble this fraction as much as fairways. */
export const PAR3_APRON_WOBBLE_FRAC = 0.3;

// ---- Green (6.2.5) ----
/** Green diameter range at easy difficulty [min, max]. */
export const GREEN_DIAMETER_EASY_YD: Range = [31, 38];
/** Green diameter range at hard difficulty [min, max]. */
export const GREEN_DIAMETER_HARD_YD: Range = [22, 30];
/** Green stretch (ellipse aspect) [min, max]. */
export const GREEN_ASPECT: Range = [0.85, 1.2];
/** Outline wobble of greens. */
export const GREEN_IRREGULARITY = 0.12;
/** Points on the green outline. */
export const GREEN_POINTS = 48;
/** Width of the fairway fringe around the green. */
export const FRINGE_YD = 2.5;
/** Max green slope, yards of fall per yard. */
export const GREEN_MAX_SLOPE = 0.04;
/** Fraction of the max slope the field is built to, for safety. */
export const GREEN_SLOPE_SAFETY = 0.97;
/** Green tilt range at easy difficulty, yards per 100 yards [min, max]. */
export const GREEN_TILT_EASY_PCT: Range = [0.4, 1.2];
/** Green tilt range at hard difficulty, yards per 100 yards [min, max]. */
export const GREEN_TILT_HARD_PCT: Range = [1.2, 2.6];
/** Tilt direction spread around back-to-front. */
export const GREEN_TILT_DIR_SPREAD = 1.2;
/** Rolls (broad swells and hollows) on a green at easy and hard difficulty [min, max]; easy greens stay simpler. */
export const GREEN_ROLLS_EASY: Range = [1, 2];
export const GREEN_ROLLS_HARD: Range = [2, 4];
/** Roll centre distance from the green centre, fraction of the green radius (max): near the edge, a roll reads as a shoulder or a valley running off the green. */
export const GREEN_ROLL_POS_FRAC = 0.9;
/** Roll short-axis radius, fraction of the green radius [min, max]. */
export const GREEN_ROLL_RADIUS_FRAC: Range = [0.45, 0.75];
/** Roll long axis as a multiple of its short axis [min, max]. */
export const GREEN_ROLL_STRETCH: Range = [1.1, 2];
/** Relative size of each roll on one green before they are scaled together [min, max]. */
export const GREEN_ROLL_WEIGHT: Range = [0.5, 1];
/** Steepest slope of the rolls on a green, as a share of the slope the tilt leaves, at easy and hard difficulty [min, max]. */
export const GREEN_ROLL_SLOPE_EASY: Range = [0.15, 0.38];
export const GREEN_ROLL_SLOPE_HARD: Range = [0.4, 0.72];
/** Waves in a green's warp, which bends its rolls and tiers so none is a plain circle or straight line. */
export const GREEN_WARP_WAVES = 3;
/** Warp wavelength, as a multiple of the green radius [min, max]. */
export const GREEN_WARP_WAVELENGTH_FRAC: Range = [1.2, 2.4];
/** Warp strength per wave: its shift times its wave number [min, max]. The waves must sum under 1 or the ground folds. */
export const GREEN_WARP_STRAIN: Range = [0.16, 0.28];
/** Spacing of the sample points used to measure a green's steepest slope. */
export const GREEN_FIELD_SAMPLE_YD = 0.5;
/** Those samples reach this far past the green edge. */
export const GREEN_FIELD_EDGE_YD = 1;
/** Fallback green: bump centre distance from the green centre, fraction of the green radius (max). */
export const GREEN_BUMP_POS_FRAC = 0.5;
/** Fallback green: bump radius, fraction of the green radius [min, max]. */
export const GREEN_BUMP_RADIUS_FRAC: Range = [0.35, 0.65];
/** Fallback green: bump height as a fraction of its slope budget [min, max]. */
export const GREEN_BUMP_HEIGHT_EASY: Range = [0.2, 0.5];
/** Cup distance from the green edge: 4 y spec plus a cell of rasterisation margin. */
export const CUP_EDGE_MIN_YD = 5;
/** Valid cup spots compared when picking the flattest. */
export const CUP_CANDIDATES = 12;
/** Random cup spots tried to find the candidates. */
export const CUP_SAMPLE_TRIES = 150;
/** Random slope added to each cup candidate's score so cups vary. */
export const CUP_SCORE_JITTER = 0.004;
/** Cup capture radius (about 1.5x a real cup). */
export const CUP_RADIUS_YD = 0.09;

// ---- Green contours (green.ts; medium and hard tiers only) ----
// One feature per contoured green, each built from tiers (GreenTier: a raised circle or oval with a
// smooth bank, bent by the green's warp). Modelled on real greens: two-tier greens split front to back or side to side (Augusta 18,
// Oakmont), a raised shelf in one corner (Augusta 6's table top, 16's back right shelf), a false
// front that rolls short shots off the green (Augusta 9 and 14), a crowned turtleback that sheds
// balls off every side (Pinehurst No. 2), a Biarritz swale through the middle (Yale 9, Chicago
// Golf Club 3) and a hogback spine that splits the green. Putting gravity is doubled in sim
// (SLOPE_GAIN), so a 0.25 y tier plays like a real tier of about a foot and a half.
/** Steepest a tier bank may get, yards of fall per yard (no ball rests on it). */
export const GREEN_BANK_MAX_SLOPE = 0.18;
/** Bank width across [min, max]. */
export const GREEN_BANK_WIDTH_YD: Range = [3.4, 5.4];
/** Tier lines (shelf, swale, spine) bow gently: the radius of their arc, as a multiple of the green radius [min, max]. They bow either way. */
export const GREEN_TIER_BOW_FRAC: Range = [1.6, 5];
/** Relative weights of the contour features, in GreenFeature order. */
export const GREEN_FEATURE_WEIGHTS = {
  shelf: 0.3,
  plateau: 0.18,
  falseFront: 0.15,
  crown: 0.12,
  swale: 0.12,
  spine: 0.13,
} as const;
/** Rise of each feature at full contour scale, yards [min, max]. */
export const GREEN_FEATURE_HEIGHT_YD = {
  shelf: [0.18, 0.32],
  plateau: [0.16, 0.28],
  falseFront: [0.16, 0.26],
  crown: [0.12, 0.2],
  swale: [0.12, 0.22],
  spine: [0.1, 0.18],
} as const satisfies Record<keyof typeof GREEN_FEATURE_WEIGHTS, Range>;
/** Two-tier line distance from the green centre, fraction of the green radius (max either way). */
export const GREEN_SHELF_OFFSET_FRAC = 0.3;
/** Two-tier directions of the upper side: back (weight, spread), side, front. */
export const GREEN_SHELF_BACK = { weight: 0.5, spread: 0.5 } as const;
export const GREEN_SHELF_SIDE = { weight: 0.35, spread: 0.4 } as const;
export const GREEN_SHELF_FRONT = { weight: 0.15, spread: 0.4 } as const;
/** Corner plateau: half-angle around the back it sits in, its centre's distance as a fraction of the way to the edge, its radius as a fraction of the green radius. */
export const GREEN_PLATEAU_SPREAD = 1.6;
export const GREEN_PLATEAU_POS_FRAC: Range = [0.55, 0.8];
export const GREEN_PLATEAU_RADIUS_FRAC: Range = [0.4, 0.55];
/** Corner plateau: an oval this many times longer than wide [min, max], its long axis within this angle of the edge it sits against. */
export const GREEN_PLATEAU_STRETCH: Range = [1.3, 2];
export const GREEN_PLATEAU_AXIS_SPREAD = 0.5;
/** False front: bank middle this far in from the front edge [min, max], on a circle this many green radii across. */
export const GREEN_FALSE_FRONT_DEPTH_YD: Range = [3.5, 5];
export const GREEN_FALSE_FRONT_RADIUS_FRAC = 1.6;
/** Crown: radius as a fraction of the green radius, centre offset as a fraction of the green radius (max). */
export const GREEN_CROWN_RADIUS_FRAC: Range = [0.6, 0.8];
/** Crown: an oval this many times longer than wide [min, max]. */
export const GREEN_CROWN_STRETCH: Range = [1.25, 1.8];
export const GREEN_CROWN_OFFSET_FRAC = 0.15;
/** Swale and spine: gap between their two banks beyond one bank width [min, max]. */
export const GREEN_BAND_GAP_YD: Range = [1, 3.5];
/** Swale and spine: direction spread around their axis (swale across the approach, spine along it). */
export const GREEN_BAND_SPREAD = 0.45;
/** Step when measuring the distance from the green centre to its edge. */
export const GREEN_EDGE_STEP_YD = 0.25;
/** That search gives up this many green radii out. */
export const GREEN_EDGE_SEARCH_FRAC = 2;
/** Cups keep this far past the edge of any bank. */
export const CUP_BANK_CLEAR_YD = 1.5;

// ---- Bunkers (6.2.6) ----
/** Chance of bunkers at each landing zone [easy, hard]. */
export const LZ_BUNKER_CHANCE: Range = [0.2, 0.75];
/** Chance of a second landing-zone bunker, scaled by difficulty. */
export const LZ_TWO_BUNKER_CHANCE = 0.6;
/** Single landing-zone bunker spread along the hole (+/-). */
export const LZ_BUNKER_SPREAD_YD = 25;
/** Paired bunkers sit this far before and after the landing zone [min, max]. */
export const LZ_BUNKER_PAIR_OFFSET_YD: Range = [8, 28];
/** Landing-zone bunker radius [min, max]. */
export const LZ_BUNKER_RADIUS_YD: Range = [5, 9];
/** Landing-zone bunker stretch along the hole [min, max]. */
export const LZ_BUNKER_ASPECT: Range = [1.2, 1.9];
/** Bunker centre sits this many of its own half-widths past the fairway edge. */
export const BUNKER_EDGE_OFFSET = 0.85;
/** Bunker outline wobble (kidney shapes). */
export const BUNKER_IRREGULARITY = 0.2;
/** Points on a bunker outline. */
export const BUNKER_POINTS = 28;
/** Green-side bunker count range at easy difficulty [min, max]. */
export const GREEN_BUNKERS_EASY: Range = [0, 1];
/** Green-side bunker count range at hard difficulty [min, max]. */
export const GREEN_BUNKERS_HARD: Range = [1, 3];
/** Green-side bunker radius [min, max]. */
export const GREEN_BUNKER_RADIUS_YD: Range = [4, 7];
/** Green-side bunker stretch around the green [min, max]. */
export const GREEN_BUNKER_ASPECT: Range = [1.3, 1.9];
/** Green-side bunker centre sits this many half-widths past the fringe. */
export const GREEN_BUNKER_OFFSET = 1;
/** Half-angle in front of the green kept free of green-side bunkers. */
export const GREEN_FRONT_CLEAR = 0.7;
/** Min angle between green-side bunkers. */
export const GREEN_BUNKER_SEPARATION = 0.9;
/** Tries to place each green-side bunker. */
export const GREEN_BUNKER_TRIES = 6;

// ---- Water (6.2.6) ----
/** Chance a hole has water [easy, hard]; hole 1 (difficulty 0) has none. */
export const WATER_CHANCE: Range = [0, 0.45];
/** Share of par 4/5 water that is a creek across the hole. */
export const CREEK_SHARE = 0.35;
/** Share of par 3 water that is a pond in front of the green. */
export const FRONT_POND_SHARE = 0.4;
/** Tries to fit water before giving up on it. */
export const WATER_TRIES = 4;
/** Water keeps this far from landing zones. */
export const WATER_LZ_CLEAR_YD = 18;
/** Water outline wobble. */
export const WATER_IRREGULARITY = 0.16;
/** Points on a pond outline. */
export const WATER_POINTS = 40;
/** Side pond position along the hole, fraction of length [min, max]. */
export const POND_POS_FRAC: Range = [0.2, 0.9];
/** Side pond radius [min, max]. */
export const POND_RADIUS_YD: Range = [10, 20];
/** Side pond stretch along the hole [min, max]. */
export const POND_ASPECT: Range = [1, 1.8];
/** Side pond centre sits this many half-widths past the fairway edge. */
export const POND_EDGE_OFFSET = 1.1;
/** Extra gap between side pond and fairway [min, max]. */
export const POND_GAP_YD: Range = [1, 8];
/** Front pond radius [min, max]. */
export const FRONT_POND_RADIUS_YD: Range = [12, 22];
/** Front pond stretch across the line [min, max]. */
export const FRONT_POND_ASPECT: Range = [1.3, 1.8];
/** Gap between a front pond and the green fringe. */
export const FRONT_POND_GAP_YD = 6;
/** Front pond max sideways shift off the line. */
export const FRONT_POND_SHIFT_YD = 8;
/** Factor covering outline wobble when sizing a pond's reach. */
export const WATER_REACH_FACTOR = 1.35;
/** Creeks start at least this far from the tee. */
export const CREEK_MIN_FROM_TEE_YD = 110;
/** Creeks keep this far from landing zones along the hole. */
export const CREEK_LZ_CLEAR_YD = 40;
/** Creeks keep this far short of the green (plus its radius). */
export const CREEK_GREEN_CLEAR_YD = 35;
/** Max creek angle off square to the hole. */
export const CREEK_TILT = 0.35;
/** Creek width [min, max]. */
export const CREEK_WIDTH_YD: Range = [6, 11];
/** Creek width wobble amplitude. */
export const CREEK_WIDTH_WOBBLE_YD = 1.5;
/** Creek meander amplitude [min, max]. */
export const CREEK_MEANDER_YD: Range = [3, 9];
/** Creek meander wavelength [min, max]. */
export const CREEK_MEANDER_WAVE_YD: Range = [50, 110];
/** Creek reaches this far each side of the centerline (clipped by out of bounds). */
export const CREEK_HALF_SPAN_YD = 140;
/** Spacing of creek centre points before smoothing. */
export const CREEK_STEP_YD = 4;

// ---- Trees (6.2.6) ----
/** Rough tree clusters per hole range at easy difficulty [min, max]. */
export const TREE_CLUSTERS_EASY: Range = [1, 3];
/** Rough tree clusters per hole range at hard difficulty [min, max]. */
export const TREE_CLUSTERS_HARD: Range = [3, 6];
/** Trees per cluster [min, max]. */
export const TREES_PER_CLUSTER: Range = [2, 6];
/** Cluster radius [min, max]. */
export const TREE_CLUSTER_SPREAD_YD: Range = [6, 14];
/** Canopy radius [min, max]. */
export const TREE_RADIUS_YD: Range = [2.5, 5.5];
/** Canopy top height [min, max]. */
export const TREE_HEIGHT_YD: Range = [8, 18];
/** Tries per tree to find a valid spot. */
export const TREE_TRIES = 6;
/** Trees closer than (r1 + r2) times this are rejected. */
export const TREE_SPACING = 0.7;
/** Canopy edge keeps this far from the centerline. */
export const TREE_LINE_CLEAR_YD = 16;
/** Canopy samples checked for fairway, green, tee or water underneath. */
export const TREE_CANOPY_SAMPLES = 8;
/** Canopy samples sit at this fraction of the canopy radius. */
export const TREE_CANOPY_SAMPLE_FRAC = 0.9;
/** Rough clusters sit this far outside the fairway edge [min, max]. */
export const TREE_LATERAL_YD: Range = [10, 40];
/** Rough clusters keep this far inside out of bounds. */
export const TREE_EDGE_MARGIN_YD = 6;
/** Rough clusters start this far from the tee. */
export const TREE_START_YD = 30;
/** Rough clusters may sit this far past the green centre. */
export const TREE_PAST_GREEN_YD = 25;
/** Chance of a cluster at each dogleg corner [easy, hard]. */
export const DOGLEG_TREE_CHANCE: Range = [0.4, 0.9];
/** Smallest bend that counts as a dogleg for corner trees. */
export const DOGLEG_TREE_MIN_TURN = 0.18;
/** Corner cluster distance past the fairway edge, inside the bend [min, max]. */
export const DOGLEG_TREE_LATERAL_YD: Range = [14, 28];
/** Corner cluster distance back from the landing zone [min, max]. */
export const DOGLEG_TREE_BACK_YD: Range = [15, 60];
/** Extra margin over the tee-line fairness rule when placing trees. */
export const TREE_TEE_MARGIN_YD = 1;
/** Tree-lined sides (pro+): spacing along the hole between trees in the row [min, max]. */
export const TREE_ROW_SPACING_YD: Range = [9, 16];
/** Tree-lined sides: gap between the fairway edge and the canopy edge [min, max]. */
export const TREE_ROW_GAP_YD: Range = [3, 7];
/** Tree-lined sides: each tree's own wobble off the row, outward [min, max]. */
export const TREE_ROW_JITTER_YD: Range = [0, 4];
/** Bottom of a tree's canopy as a fraction of its height [min, max]: the clear trunk a ball can fly under. */
export const TREE_BASE_FRAC: Range = [0.28, 0.42];

// ---- Woods: the tree-heavy holes of the Trees setting (same course, more and bigger trees) ----
/** Extra rough tree clusters on a woods hole. */
export const WOODS_TREE_BONUS = 5;
/** Chance each side of a woods hole is lined with a row of trees (never below the tier's own). */
export const WOODS_TREE_LINE_CHANCE = 0.9;
/** Woods rows: gap between the fairway edge and the canopy edge [min, max]; negative hangs branches over the fairway. */
export const WOODS_ROW_GAP_YD: Range = [-5, 1];
/** Woods: canopies keep this far from the centerline (other holes: TREE_LINE_CLEAR_YD), lone fairway trees excepted. */
export const WOODS_LINE_CLEAR_YD = 7;
/** Woods trees are old and big: multiplies canopy radius. */
export const WOODS_RADIUS_SCALE = 1.2;
/** ...and height, so fewer shots clear them and there is more room underneath. */
export const WOODS_HEIGHT_SCALE = 1.35;
/** Woods: lone trees standing in the fairway per hole [min, max], to go over, under or around. */
export const WOODS_FAIRWAY_TREES: Range = [1, 3];
/** Woods: a lone tree's trunk sits this share of the fairway's half width off the centerline [min, max]. */
export const WOODS_FAIRWAY_TREE_OFFSET: Range = [0.35, 0.9];
/** Woods: lone trees start this far from the tee along the hole. */
export const WOODS_FAIRWAY_TREE_START_YD = 80;
/** Woods: lone trees keep this far (along the hole) from every landing zone, so the safe landing stays open. */
export const WOODS_LZ_CLEAR_YD = 25;
/** Woods: lone trees stop this far short of the green's edge. */
export const WOODS_GREEN_CLEAR_YD = 30;

// ---- Tee box (6.2.6) ----
/** Tee box half length along the hole [min, max]. */
export const TEE_HALF_LEN_YD: Range = [3.5, 5];
/** Tee box half width [min, max]. */
export const TEE_HALF_WIDTH_YD: Range = [4, 5.5];
/** Tee box corner rounding. */
export const TEE_CORNER_YD = 1.2;
/** Points per rounded tee corner. */
export const TEE_CORNER_POINTS = 4;

// ---- Wind (6.2.7) ----
/** Max wind speed in mph [easy, hard]. */
export const WIND_MAX_MPH: Range = [5, 15];

// ---- Fairness (6.3) ----
/** Generation attempts before the plain fallback. */
export const MAX_ATTEMPTS = 20;
/** Min fairway width across each landing zone. */
export const LZ_MIN_FAIRWAY_YD = 22;
/** Step when measuring fairway width. */
export const WIDTH_PROBE_STEP_YD = 0.5;
/** Max distance probed each side when measuring fairway width. */
export const WIDTH_PROBE_MAX_YD = 40;
/** Longest allowed carry over water or sand along the line. */
export const MAX_FORCED_CARRY_YD = 170;
/** Dry gaps shorter than this inside a hazard still count as carry. */
export const CARRY_DRY_GAP_YD = 12;
/** Sample spacing along the line for the carry check. */
export const CARRY_SAMPLE_YD = 1;
/** The ground ring around the green sits this far beyond the fringe. */
export const GREEN_RING_OFFSET_YD = 2;
/** Min open (rough or fairway) arc of that ring for a ground approach. */
export const GREEN_OPENING_YD = 12;
/** Tree canopies keep this far from the tee line of flight... */
export const TEE_LINE_CLEAR_YD = 12;
/** ...for this distance from the tee. */
export const TEE_LINE_LEN_YD = 40;
/** Cup must be at least this far from the green edge (spec). */
export const CUP_EDGE_SPEC_YD = 4;
/** Directions sampled on the grid around the cup. */
export const CUP_RING_SAMPLES = 16;

// ---- Plain fallback template (6.3) ----
/** Fairway width of the fallback hole. */
export const FALLBACK_FAIRWAY_WIDTH_YD = 40;
/** Green diameter of the fallback hole. */
export const FALLBACK_GREEN_DIAMETER_YD = 32;
/** Green tilt of the fallback hole, yards per 100 yards. */
export const FALLBACK_TILT_PCT = 0.8;
/** Width and outline wobble scale of the fallback hole. */
export const FALLBACK_WOBBLE_FRAC = 0.5;
/** Max wind of the fallback hole in mph. */
export const FALLBACK_WIND_MAX_MPH = 6;

// ---- Difficulty tiers (player setting; tiers.ts) ----
// Easy is the original course and must stay byte for byte the same: every easy value below is
// neutral (scale 1, bonus 0, chance 0). Medium and hard borrow from real championship set-ups:
// longer tees, narrower fairways and tighter out of bounds (US Open), small greens hemmed in by
// sand (Pine Valley, Augusta 12), water down a whole side (Sawgrass 18, Doral 18), creeks
// fronting greens (Augusta 13 and 15), pot and cross bunkers in the fairway (St Andrews' Hell
// Bunker, Oakmont's Church Pews), tree-lined corridors and stronger wind (links golf).
export interface TierProfile {
  /** Difficulty never drops below this; the normal curve is squeezed into [floor, 1]. */
  diffFloor: number;
  /** Tee-to-cup length range per par [min, max]. */
  parLengthYd: Readonly<Record<3 | 4 | 5, Range>>;
  /** Added to the par 4 dogleg chance and the par 5 two-dogleg chance. */
  doglegChanceBonus: number;
  /** Multiplies the largest dogleg bend. */
  doglegAngleScale: number;
  /** Multiplies fairway width and its limits (par 3 aprons excepted). */
  fairwayScale: number;
  /** Multiplies the out-of-bounds distance from the centerline. */
  corridorScale: number;
  /** Multiplies green diameter. */
  greenScale: number;
  /** Extra green-side bunkers. */
  greenBunkerBonus: number;
  /** Half-angle in front of the green kept free of green-side bunkers. */
  greenFrontClear: number;
  /** Added to the chance of landing-zone bunkers. */
  lzBunkerBonus: number;
  /** Added to the chance a hole has water. */
  waterBonus: number;
  /** Share of par 3 water that is a pond in front of the green. */
  frontPondShare: number;
  /** Creeks keep this far short of the green (plus its radius). */
  creekGreenClearYd: number;
  /** Multiplies the max wind. */
  windScale: number;
  /** Extra rough tree clusters. */
  treeBonus: number;
  /** Chance of pot bunkers in the fairway past each landing zone and short of the green. */
  potBunkerChance: number;
  /** Chance of a long water hazard down one side of the hole. */
  lateralWaterChance: number;
  /** Chance a green gets a contour feature (shelf, false front, crown and so on). */
  greenContourChance: number;
  /** Multiplies the rise of green contour features. */
  greenContourScale: number;
  /** Added to the chance a landing zone gets a bunker on each side instead of one. */
  lzBunkerPairBonus: number;
  /** Landing-zone bunkers sit this much further into the fairway, pinching the landing area. */
  lzBunkerInsetYd: number;
  /** Chance of a wide bunker squarely in front of the green, so the run-up is blocked. */
  frontBunkerChance: number;
  /** Chance each side of the hole is lined with a row of trees just off the fairway. */
  treeLineChance: number;
  /** Tree-heavy holes (the Trees setting, any tier): rows hang over the fairway and lone trees stand in it. Absent = off. */
  woods?: boolean;
  /** Multiplies the rough tree clusters and the dogleg-corner tree chance (course themes). Absent = 1. */
  treeScale?: number;
  /** Multiplies the hole's overall climb, dip, crest or step (course themes). Absent = 1. */
  climbScale?: number;
  /** Multiplies the ground's swells and mounds (course themes). Absent = 1. */
  moundScale?: number;
  /** Chance of a second pond beside the line, besides the hole's usual water (course themes). Absent = 0. */
  extraPondChance?: number;
}

export const TIER_PROFILES: Readonly<Record<'easy' | 'medium' | 'hard' | 'pro', TierProfile>> = {
  easy: {
    diffFloor: 0,
    parLengthYd: PAR_LENGTH_YD,
    doglegChanceBonus: 0,
    doglegAngleScale: 1,
    fairwayScale: 1,
    corridorScale: 1,
    greenScale: 1,
    greenBunkerBonus: 0,
    greenFrontClear: GREEN_FRONT_CLEAR,
    lzBunkerBonus: 0,
    waterBonus: 0,
    frontPondShare: FRONT_POND_SHARE,
    creekGreenClearYd: CREEK_GREEN_CLEAR_YD,
    windScale: 1,
    treeBonus: 0,
    potBunkerChance: 0,
    lateralWaterChance: 0,
    greenContourChance: 0,
    greenContourScale: 1,
    lzBunkerPairBonus: 0,
    lzBunkerInsetYd: 0,
    frontBunkerChance: 0,
    treeLineChance: 0,
  },
  medium: {
    diffFloor: 0.5,
    parLengthYd: { 3: [130, 225], 4: [330, 460], 5: [490, 590] },
    doglegChanceBonus: 0.1,
    doglegAngleScale: 1.1,
    fairwayScale: 0.92,
    corridorScale: 0.9,
    greenScale: 0.9,
    greenBunkerBonus: 0,
    greenFrontClear: 0.55,
    lzBunkerBonus: 0.1,
    waterBonus: 0.15,
    frontPondShare: 0.55,
    creekGreenClearYd: 22,
    windScale: 1.2,
    treeBonus: 1,
    potBunkerChance: 0.3,
    lateralWaterChance: 0.15,
    greenContourChance: 0.62,
    greenContourScale: 0.7,
    lzBunkerPairBonus: 0,
    lzBunkerInsetYd: 0,
    frontBunkerChance: 0,
    treeLineChance: 0,
  },
  hard: {
    diffFloor: 1,
    parLengthYd: { 3: [150, 240], 4: [370, 480], 5: [520, 610] },
    doglegChanceBonus: 0.15,
    doglegAngleScale: 1.2,
    fairwayScale: 0.86,
    corridorScale: 0.8,
    greenScale: 0.8,
    greenBunkerBonus: 1,
    greenFrontClear: 0.4,
    lzBunkerBonus: 0.15,
    waterBonus: 0.3,
    frontPondShare: 0.7,
    creekGreenClearYd: 12,
    windScale: 1.5,
    treeBonus: 2,
    potBunkerChance: 0.6,
    lateralWaterChance: 0.35,
    greenContourChance: 1,
    greenContourScale: 1,
    lzBunkerPairBonus: 0,
    lzBunkerInsetYd: 0,
    frontBunkerChance: 0,
    treeLineChance: 0,
  },
  // Pro (with the pro swing): the test is where to put the ball, not the weather. Hard lengths
  // and greens, calm air, but sand pinching every landing zone, the front of the green guarded
  // and trees lining the fairways, so each shot needs a planned target and the right club.
  pro: {
    diffFloor: 1,
    parLengthYd: { 3: [150, 240], 4: [370, 480], 5: [520, 610] },
    doglegChanceBonus: 0.2,
    doglegAngleScale: 1.2,
    fairwayScale: 0.95,
    corridorScale: 0.85,
    greenScale: 0.8,
    greenBunkerBonus: 1,
    greenFrontClear: 0.4,
    lzBunkerBonus: 1,
    waterBonus: 0.3,
    frontPondShare: 0.9,
    creekGreenClearYd: 8,
    windScale: 0.6,
    treeBonus: 1,
    potBunkerChance: 0.7,
    lateralWaterChance: 0.3,
    greenContourChance: 0.85,
    greenContourScale: 1,
    lzBunkerPairBonus: 0.6,
    lzBunkerInsetYd: 2.5,
    frontBunkerChance: 0.75,
    treeLineChance: 0.7,
  },
};

// ---- Pot and cross bunkers in the fairway (tiers.ts) ----
/** Pot bunkers sit this far past a landing zone along the hole [min, max]. */
export const POT_PAST_LZ_YD: Range = [24, 45];
/** Pot bunkers sit this far short of the green edge on par 4s and 5s [min, max]. */
export const POT_SHORT_OF_GREEN_YD: Range = [25, 55];
/** Pot bunkers per group [min, max]. */
export const POT_COUNT: Range = [1, 3];
/** Pot bunker radius [min, max]. */
export const POT_RADIUS_YD: Range = [2.5, 4.5];
/** Pot bunker stretch [min, max]. */
export const POT_ASPECT: Range = [1, 1.35];
/** Pot bunkers in a group sit up to this fraction of the fairway half width off the line. */
export const POT_LATERAL_FRAC = 0.85;
/** Spacing along the hole between pots in one group [min, max]. */
export const POT_STAGGER_YD: Range = [-7, 7];
/** Pot bunkers keep this far from landing zones. */
export const POT_LZ_CLEAR_YD = 16;
/** Outline wobble of pot bunkers (rounder than other bunkers). */
export const POT_IRREGULARITY = 0.1;

// ---- Bunker across the front of the green (tiers.ts, pro+) ----
/** Front bunker sits within this angle either side of straight in front of the green (radians). */
export const FRONT_BUNKER_ARC = 0.35;
/** Front bunker radius [min, max]. */
export const FRONT_BUNKER_RADIUS_YD: Range = [5, 8];
/** Front bunker stretch across the line of play [min, max]. */
export const FRONT_BUNKER_ASPECT: Range = [1.6, 2.3];
/** Tries to fit the front bunker before giving up on it. */
export const FRONT_BUNKER_TRIES = 4;

// ---- Water down one side of the hole (tiers.ts) ----
/** Lateral water starts this far along the hole, fraction of length [min, max]. */
export const LATERAL_START_FRAC: Range = [0.3, 0.5];
/** Lateral water ends this far short of the green centre [min, max]; negative runs alongside it. */
export const LATERAL_END_SHORT_YD: Range = [-10, 30];
/** Gap between the fairway edge and the water [min, max]. */
export const LATERAL_GAP_YD: Range = [1, 5];
/** Width of the water [min, max]. */
export const LATERAL_WIDTH_YD: Range = [14, 26];
/** Lateral water keeps this far from landing zones. */
export const LATERAL_LZ_CLEAR_YD = 14;
/** Lateral water keeps this far from the green edge. */
export const LATERAL_GREEN_CLEAR_YD = 5;
/** Tries to fit lateral water before giving up on it. */
export const LATERAL_TRIES = 3;

// ---- Terrain: ground height over the whole hole (6.2.9, terrain.ts) ----
/** Yards between height samples (bilinear between them). */
export const TERRAIN_CELL_YD = 4;
/** The hole's overall shape tee to green, and how often each is picked (relative weights). */
export type TerrainKind = 'rolling' | 'uphill' | 'downhill' | 'valley' | 'crest' | 'terrace';
export const TERRAIN_KIND_WEIGHTS: Readonly<Record<TerrainKind, number>> = {
  rolling: 1.5, // no overall climb, just swells and mounds
  uphill: 2, // the green sits above the tee
  downhill: 2, // the green sits below the tee
  valley: 1.5, // the ground dips between tee and green (carry over a hollow)
  crest: 1, // the ground rises mid-hole and falls to the green (a blind-ish ridge)
  terrace: 1.5, // one steep step up or down across the hole
};
/** Height change of the hole's shape at difficulty 0 [min, max]: climb, dip, crest or step. */
export const TERRAIN_CLIMB_EASY_YD: Range = [3, 7];
/** Same at difficulty 1 [min, max]. */
export const TERRAIN_CLIMB_HARD_YD: Range = [7, 14];
/** Par 3s use this fraction of the climb (one shot has less room to recover). */
export const TERRAIN_PAR3_CLIMB_MUL = 0.75;
/** A terrace step sits this far along the hole, fraction of its length [min, max]. */
export const TERRAIN_TERRACE_AT: Range = [0.45, 0.78];
/** Half the length of the terrace's face [min, max]; shorter is steeper. */
export const TERRAIN_TERRACE_HALF_YD: Range = [14, 24];
/** A terrace step is this fraction of the hole's climb (a step is steep, so it needs less). */
export const TERRAIN_TERRACE_MUL = 0.6;
/** Extra tee-to-green tilt added to every shape [min, max]. */
export const TERRAIN_DRIFT_YD: Range = [-2, 2];
/** Broad swells everywhere: amplitude [easy, hard]. */
export const TERRAIN_SWELL_YD: Range = [0.8, 1.6];
/** Spacing of the swell lattice. */
export const TERRAIN_SWELL_WAVE_YD = 55;
/** Mounds in the rough: amplitude [easy, hard]. */
export const TERRAIN_MOUND_YD: Range = [1.1, 2.4];
/** Spacing of the mound lattice. */
export const TERRAIN_MOUND_WAVE_YD = 24;
/** Share of the rough mounds left on the fairway (fairways are smoother). */
export const TERRAIN_FAIRWAY_MOUND_FRAC = 0.25;
/** Rough banks beside the fairway rise this much [min, max]; negative puts the fairway on a ridge. */
export const TERRAIN_FLANK_YD: Range = [-1.2, 3.5];
/** The banks reach their full rise this far past the fairway edge. */
export const TERRAIN_FLANK_RAMP_YD = 22;
/** Cross tilt of the whole corridor, fall per yard [easy, hard]; the side is random. */
export const TERRAIN_CAMBER: Range = [0.012, 0.03];
/** The cross tilt stops growing this far off the centreline. */
export const TERRAIN_CAMBER_REACH_YD = 45;
/** Chance the green sits up on a plateau [easy, hard]. */
export const TERRAIN_PLATEAU_CHANCE: Range = [0.25, 0.5];
/** Chance the green sits down in a bowl that gathers the ball (checked after the plateau). */
export const TERRAIN_BOWL_CHANCE = 0.25;
/** Plateau height above its surroundings [min, max]. */
export const TERRAIN_PLATEAU_YD: Range = [1.4, 3];
/** Bowl depth below its surroundings [min, max] (negative). */
export const TERRAIN_BOWL_YD: Range = [-2.2, -0.8];
/** Green, fringe and collar are dead flat this far past the green edge (covers the fringe plus a sample cell). */
export const TERRAIN_GREEN_FLAT_YD = 8.5;
/** From there the ground blends back to the course over this far [min, max]. */
export const TERRAIN_GREEN_RAMP_YD: Range = [9, 14];
/** Pad banks (green and tee) are lengthened so their steepest grade stays under this (fall per yard)... */
export const TERRAIN_PAD_MAX_GRADE = 0.35;
/** ...but never past this long. */
export const TERRAIN_PAD_RAMP_MAX_YD = 30;
/** The tee box sits this much above the ground around it [min, max]. */
export const TERRAIN_TEE_LIFT_YD: Range = [0.3, 2];
/** The tee pad is flat this far past the tee box edge. */
export const TERRAIN_TEE_FLAT_YD = 6;
/** From there it blends back to the course over this far. */
export const TERRAIN_TEE_RAMP_YD = 7;
/** Bunkers sit this much below the ground around them. */
export const TERRAIN_BUNKER_DEPTH_YD = 0.8;
/** Bunkers reach that depth this far inside their edge. */
export const TERRAIN_BUNKER_RAMP_YD = 2.5;
/** Water sits this much below the ground around it, so banks lean toward it. */
export const TERRAIN_WATER_DROP_YD = 1;
/** The banks fall toward the water over this far outside its edge. */
export const TERRAIN_WATER_BANK_YD = 6;
/** The centreline is followed in steps of about this many yards when measuring offsets. */
export const TERRAIN_LINE_STEP_YD = 10;
/** Blur radius that smooths the seams where two dogleg legs are equally near. */
export const TERRAIN_SEAM_BLUR_YD = 6;
/** Box blur passes for those seams (two passes are close to a soft bell). */
export const TERRAIN_SEAM_BLUR_PASSES = 2;
/** Plain fallback holes keep this fraction of every height feature. */
export const TERRAIN_PLAIN_MUL = 0.4;

// ---- Cuts of rough (gen/rough.ts) ----
/** Rough depth is stored in steps of this many yards (one byte per cell, so it tops out at 255 steps). */
export const ROUGH_DEPTH_UNIT_YD = 0.25;
/** The first cut beside the fairway, fringe and tee is this wide [easy, hard]. */
export const ROUGH_FIRST_CUT_YD: Range = [5.5, 3.5];
/** Deep rough starts this far from mown grass [easy, hard]. */
export const ROUGH_DEEP_YD: Range = [24, 15];
/** The deep rough's edge wanders this far either side of that line. */
export const ROUGH_DEEP_WOBBLE_YD = 8;
/** Size of the big bends in that edge. */
export const ROUGH_WOBBLE_BROAD_YD = 38;
/** Size of the small bends laid over them. */
export const ROUGH_WOBBLE_FINE_YD = 13;
/** Share of the wander that comes from the small bends. */
export const ROUGH_WOBBLE_FINE_MIX = 0.35;
/** No deep rough within this far of the green or the tee box (the surrounds are kept cut). */
export const ROUGH_APRON_YD = 30;
/** Inside that apron the depth stays this far under the deep line. */
export const ROUGH_APRON_MARGIN_YD = 1;
