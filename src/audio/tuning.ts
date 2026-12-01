// Audio and haptics tunables. Gains are 0..1 before the master gain.

export const MASTER_GAIN = 0.6; // overall output level
export const NOISE_SECONDS = 1; // length of the shared white-noise buffer

// Club strike
export const STRIKE_GAIN_MIN = 0.25; // gain at power 0
export const STRIKE_GAIN_MAX = 0.9; // gain at power 1
export const STRIKE_CLICK_HZ_LOW = 1400; // click band centre for a high-lofted club
export const STRIKE_CLICK_HZ_HIGH = 3200; // click band centre for a low-lofted club (driver)
export const STRIKE_THUMP_HZ = 140; // body thump start pitch
export const STRIKE_DRIVER_LOFT_RAD = 0.25; // loft at or below this counts as wood-like
export const PUTT_TAP_HZ = 1100; // putter tap pitch
export const PUTT_TAP_GAIN = 0.35; // putter tap gain at power 1

// Landing and bounce
export const LAND_SPEED_FULL = 30; // yards per second that gives full landing gain
export const LAND_GAIN_MIN = 0.15; // landing gain floor
export const BOUNCE_GAIN_SCALE = 0.55; // bounces are quieter than the first landing
export const LIP_OUT_GAIN = 0.5; // gain of the knock when a putt catches the far lip and stays out, at its hardest (scales down for a ball that barely noticed the cup)

// Haptics, milliseconds
export const HAPTIC_FULL_MS = 12; // tick at 100% backswing
export const HAPTIC_IMPACT_MS = 22; // tap on impact
export const HAPTIC_HOLED_MS = [40, 60, 90]; // buzz pattern on hole-out
