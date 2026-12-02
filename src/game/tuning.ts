// Tunables for round rules, scoring, suggestions and saving.
import { Surface } from '../core/types';

export const STROKE_CAP_OVER_PAR = 5; // DESIGN 5.4: ball is picked up at par + 5
export const HOLES_PER_SUMMARY = 9; // DESIGN 7: summary card every 9 holes
export const DAILY_START_SPAN = 18; // a new endless round opens on one of this many holes, picked by the date (0 = always hole 1)
export const WATER_PENALTY = 1; // strokes added for water
export const OOB_PENALTY = 1; // strokes added for out of bounds
export const DROP_SEARCH_STEP_YD = 1; // yards between search rings when looking for a dry drop spot
export const DROP_SEARCH_MAX_YD = 40; // yards, widest ring searched around the crossing
export const DROP_SEARCH_ANGLES = 16; // points tried per ring
export const DROP_NEARER_SLACK_YD = 0.001; // yards of float slack on the "no nearer the hole" test

// ---- Putting pace ----
export const GIMME_ENABLED = true; // a ball left right by the cup is tapped in for one stroke (keeps the pace up)
export const GIMME_RADIUS_YD = 0.5; // yards, "within a foot and a half"
export const GIMME_STROKES = 1; // strokes the tap-in costs
export const FRINGE_PUTT_MAX_YD = 3; // yards of fringe on the line to the cup that still default to the putter
export const FRINGE_PUTT_MAX_CUP_YD = 25; // yards; further from the cup than this, chip instead
export const FRINGE_SAMPLE_YD = 0.25; // yards between samples along the putting line

export const PIN_RANGE_YD = 250; // yards, aim at the pin when it is within the longest club's carry
export const MIN_WAYPOINT_YD = 30; // yards, waypoints nearer than this are skipped as targets
export const DEFAULT_LIE_FACTOR = 1; // fraction of carry kept from tee and fairway
export const LIE_FACTOR: Partial<Record<Surface, number>> = {
  [Surface.FirstCut]: 0.94, // DESIGN 5.3
  [Surface.Rough]: 0.85, // DESIGN 5.3
  [Surface.DeepRough]: 0.72, // DESIGN 5.3
  [Surface.Sand]: 0.7, // DESIGN 5.3
};
export const CARRY_OVER_GROUND_ITERS = 6; // steps used to find where a shot over hills comes down (aim ring)
export const SAND_WEDGE_FACTOR = 0.9; // fraction of carry wedges keep from sand
export const WEDGE_IDS: readonly string[] = ['pw', 'gw', 'sw', 'lw']; // clubs that get the wedge sand factor

export const SAVE_VERSION = 1; // bump when the saved shapes change; unknown versions are ignored
export const SAVE_KEY_SETTINGS = 'ohg.settings';
export const SAVE_KEY_ROUND = 'ohg.round';
export const SAVE_KEY_CARD = 'ohg.card';
export const MAX_SAVED_HOLES = 198; // recent holes kept on the card (multiple of 9); totals keep counting
