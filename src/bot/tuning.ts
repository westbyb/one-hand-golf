// Tunables for the bot golfer and its playtest suite.

// ---- Playtest sample (DESIGN 6.3) ----
export const COURSE_SEEDS: readonly number[] = [11, 2024, 77777, 3, 990001, 42, 5150, 31337, 8, 123456, 6502, 1999]; // course seeds the suite plays
export const HOLES_PER_COURSE = 30; // holes played per course from hole 0: covers the 0..17 difficulty ramp and the plateau after it
export const MAX_OVER_PAR = 2; // every hole must be finished in par + this or better
export const WORST_HOLES_SHOWN = 8; // rows in the worst holes table

// ---- Shot search ----
export const NO_PENALTY_COST = 500; // cost units; a candidate whose cost reaches this ends in water or out of bounds
export const TREE_COST_YD = 25; // cost units added when a candidate hits a tree
export const SAND_COST_YD = 8; // cost units added for ending in sand
export const ROUGH_COST_YD = 3; // cost units added for ending in rough
export const FIRST_CUT_COST_YD = 1; // cost units added for ending in the first cut
export const DEEP_ROUGH_COST_YD = 7; // cost units added for ending in deep rough
export const RISK_SPREAD_MUL = 1.5; // a shot must avoid water and bounds at this multiple of the lie's power and aim spread
export const HOLED_COST = -1; // cost of a candidate that drops in the cup (below any distance cost)

export const SEARCH_AIM_DEG: readonly number[] = [0, 2, -2, 4, -4, 7, -7, 10, -10, 15, -15, 20, -20, 30, -30]; // aim offsets tried when a hazard is in the way
export const SEARCH_POWER_MUL: readonly number[] = [1, 0.92, 0.84, 0.75, 0.65, 0.5]; // power multipliers tried when a hazard is in the way

export const PIN_AIM_DEG: readonly number[] = [0, 0.75, -0.75, 1.5, -1.5]; // aim offsets tried on approach shots at the pin
export const PIN_POWER_MUL: readonly number[] = [1, 0.94, 0.88, 1.04]; // power multipliers tried on approach shots at the pin

export const PUTT_AIM_DEG: readonly number[] = [0, 1.5, -1.5, 3, -3, 6, -6, 9, -9]; // coarse putt aim offsets (break)
export const PUTT_POWER_MUL: readonly number[] = [1, 1.1, 0.9, 1.2, 0.8, 1.35, 0.65, 1.55, 1.8]; // coarse putt power multipliers on the flat-green roll
export const PUTT_REFINE_AIM_DEG: readonly number[] = [0, 0.4, -0.4, 0.8, -0.8]; // fine putt aim offsets around the coarse best
export const PUTT_REFINE_POWER_MUL: readonly number[] = [1, 1.03, 0.97, 1.06, 0.94]; // fine putt power multipliers around the coarse best
export const COARSE_DT = 1 / 60; // seconds; step used for coarse candidates (final shot and refine use the sim default)
export const SEARCH_SAMPLE_DT = 1e3; // seconds between recorded path points while searching (we only need the end)
