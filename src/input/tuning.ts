// Swing and aim gesture tuning. Distances are CSS pixels, times milliseconds, speeds CSS px
// per second, angles degrees (converted to radians in logic). DESIGN.md 4.3 and 4.4.

export type Hand = 'right' | 'left';

export interface SwingTuning {
  pullFullPx: number;
  minPullPx: number;
  armTravelPx: number;
  disarmPx: number;
  easeTolerancePx: number;
  speedWindowMs: number;
  maxGapMs: number;
  flickMinSpeed: number;
  flickFullSpeed: number;
  puttFlickMinSpeed: number;
  tempoMin: number;
  tempoCurve: number;
  startDeadZoneDeg: number;
  startFullDeg: number;
  startPushMaxDeg: number;
  curveDeadZoneDeg: number;
  curveFullDeg: number;
  curveMinTravelPx: number;
  strokeMinSamples: number;
  strokeMaxSamples: number;
  angleMinTravelPx: number;
  handBiasDeg: Record<Hand, number>;
  curveBiasDeg: Record<Hand, number>;
  puttDeadZoneDeg: number;
  puttFullPushDeg: number;
  puttPushMaxDeg: number;
}

export const SWING_TUNING: SwingTuning = {
  pullFullPx: 120, // pull distance below the anchor that gives 100% power
  minPullPx: 12, // backswing shorter than this cannot fire; lifting cancels instead
  armTravelPx: 10, // upward travel from the turn point before a flick counts (beats jitter)
  disarmPx: 10, // moving back down this far after arming aborts the flick and resumes backswing
  easeTolerancePx: 12, // a slow upward drift beyond this lowers power (lets you ease off an overpull)
  speedWindowMs: 50, // flick speed is measured over this trailing window
  maxGapMs: 32, // a gap between samples longer than this is a pause, counted as this long
  flickMinSpeed: 250, // upward speed that arms a flick; tempo is at its minimum here
  flickFullSpeed: 900, // upward speed at or above which tempo is a perfect 1.0
  puttFlickMinSpeed: 150, // putt mode: upward speed that arms a stroke; any faster flick rolls the same (putts have no tempo: the pull alone sets the length)
  tempoMin: 0.8, // full swings: tempo multiplier for the laziest flick that still fires
  tempoCurve: 0.6, // exponent on the 0..1 speed fraction; below 1 rewards a moderate flick early
  // Shot shape from the drawn up-stroke (input/stroke.ts): a parabola fitted through the stroke
  // gives a bend (the curve) and a start line (the chord less half the bend used).
  startDeadZoneDeg: 5, // start line (after hand bias) inside this flies dead on the aim line
  startFullDeg: 35, // start line (after hand bias) that gives the full start offset
  startPushMaxDeg: 2.5, // ball start offset off the aim line at startFullDeg, degrees (about 11 yd at 250)
  curveDeadZoneDeg: 12, // fitted bend (after curve bias) inside this flies with no curve
  curveFullDeg: 60, // fitted bend from start to end direction that gives full curve of 1
  curveMinTravelPx: 30, // up-strokes shorter than this read as straight lines (too short to show a bend)
  strokeMinSamples: 5, // fewer samples than this in the up-stroke read as a straight line
  strokeMaxSamples: 600, // the up-stroke keeps at most this many recent samples (a slow draw at a 240 Hz touch rate)
  angleMinTravelPx: 6, // live angle reads 0 until the thumb has moved up this far
  handBiasDeg: {
    right: -4, // a right thumb arcs up and to the left; this much leftward drift reads as straight
    left: 4, // mirror of the right hand
  },
  curveBiasDeg: {
    right: -4, // a right thumb's natural stroke bends a little left; this much bend reads as no curve
    left: 4, // mirror of the right hand
  },
  // Putt push: flick angle (after hand bias) inside puttDeadZoneDeg starts the putt dead on line;
  // from there to puttFullPushDeg the push grows linearly to puttPushMaxDeg. 0.6 degrees is about
  // 0.05 yd sideways at 15 ft, inside the 0.09 yd cup, so even a badly crooked flick holds the line from 15 ft.
  puttDeadZoneDeg: 10, // putt mode: flick angles (after hand bias) inside this push the putt not at all
  puttFullPushDeg: 40, // putt mode: flick angle (after hand bias) that gives the full push
  puttPushMaxDeg: 0.6, // putt mode: push or pull at puttFullPushDeg and beyond, in degrees off the aim line
};

/**
 * Pro tier (DESIGN 6.4): full swings (driver, woods, irons, wedges) read the drawn stroke with
 * less forgiveness. Putts keep their own tuning; pro's putting challenge is the missing putt line.
 */
export const PRO_SWING = {
  startDeadZoneDeg: 2, // start line inside this flies dead on the aim line (5 on other tiers)
  startFullDeg: 25, // start line that gives the full start offset (35 on other tiers)
  startPushMaxDeg: 4, // start offset at startFullDeg, degrees (2.5 on other tiers; about 17 yd at 250)
  curveDeadZoneDeg: 6, // fitted bend inside this flies with no curve (12 on other tiers)
  curveFullDeg: 45, // fitted bend that gives full curve (60 on other tiers)
} satisfies Partial<SwingTuning>;

export interface AimTuning {
  degPerPx: number;
  accelDegPerPx2: number;
  dragSign: number;
  nudgeDeg: number;
  tapSlopPx: number;
  endZonePx: number;
  puttNudgeCups: number;
  puttNudgeMinDeg: number;
  puttNudgeMaxDeg: number;
  puttDragRefNudgeDeg: number;
}

export const AIM_TUNING: AimTuning = {
  degPerPx: 0.1, // aim sensitivity near the start of a drag: degrees per pixel (fine control)
  accelDegPerPx2: 0.001, // extra degrees per pixel squared, so long drags turn quickly
  dragSign: 1, // +1: dragging right turns the aim clockwise (to the right)
  nudgeDeg: 1, // a tap near either side edge of the course nudges the aim this much
  tapSlopPx: 8, // a press that moves less than this is a tap, not a drag
  endZonePx: 56, // width of the tappable nudge zone at each side edge of the course
  // Putter only (other clubs keep degPerPx, accelDegPerPx2 and nudgeDeg above). Distances are to the cup.
  puttNudgeCups: 0.5, // putter tap nudge is this many cup widths at the cup's distance (cup width = 2 x hole.cupRadius)
  puttNudgeMinDeg: 0.2, // putter nudge never goes below this (very long putts)
  puttNudgeMaxDeg: 2, // putter nudge never goes above this (tap-ins)
  puttDragRefNudgeDeg: 4, // putter drag scale = nudge degrees / this, so a 1 degree nudge drags 4x finer than a full shot
};

// Spin swiped on after the strike (input/spin.ts).
export const SPIN_SWIPE_FULL_PX = 480; // CSS px of swiping for full spin on one axis (up topspin, down backspin, sideways side spin)
export const SPIN_PER_SWIPE_MAX = 0.25; // most spin one swipe can add or take off per axis; more takes more swipes
