// Aim strip control (DESIGN.md 4.4). Pure: fed strip-relative x in CSS pixels.
// Drag sideways to rotate the aim; a tap on either end nudges it by one step.
// Aim is radians, 0 = +x axis, clockwise positive on screen (+y down), wrapped to [-pi, pi).

import { AIM_TUNING, type AimTuning } from './tuning';

const DEG = Math.PI / 180;

export function wrapAngle(a: number): number {
  const r = (a + Math.PI) % (2 * Math.PI);
  return (r < 0 ? r + 2 * Math.PI : r) - Math.PI;
}

/** Drag distance in px to an aim change in radians: fine near zero, faster further out. */
export function dragToRadians(dx: number, T: AimTuning = AIM_TUNING): number {
  const d = Math.abs(dx);
  return T.dragSign * Math.sign(dx) * (T.degPerPx * d + T.accelDegPerPx2 * d * d) * DEG;
}

export class AimControl {
  aimRad: number;
  widthPx: number; // strip width in CSS px, used to find the nudge ends
  readonly tuning: AimTuning;

  private pointerId: number | null = null;
  private startX = 0;
  private startAim = 0;
  private dragging = false;

  constructor(aimRad = 0, widthPx = 300, tuning: Partial<AimTuning> = {}) {
    this.tuning = { ...AIM_TUNING, ...tuning };
    this.aimRad = wrapAngle(aimRad);
    this.widthPx = widthPx;
  }

  /** Set the aim directly (e.g. to the smart target); drops any drag in progress. */
  set(aimRad: number): void {
    this.aimRad = wrapAngle(aimRad);
    this.pointerId = null;
  }

  get active(): boolean {
    return this.pointerId !== null;
  }

  pointerDown(x: number, id: number): void {
    if (this.pointerId !== null) return; // single touch: ignore other fingers
    this.pointerId = id;
    this.startX = x;
    this.startAim = this.aimRad;
    this.dragging = false;
  }

  /** Returns the current aim. */
  pointerMove(x: number, id: number): number {
    if (id !== this.pointerId) return this.aimRad;
    const dx = x - this.startX;
    if (!this.dragging && Math.abs(dx) >= this.tuning.tapSlopPx) this.dragging = true;
    if (this.dragging) this.aimRad = wrapAngle(this.startAim + dragToRadians(dx, this.tuning));
    return this.aimRad;
  }

  /** Ends the press; a tap on an end nudges. Returns the current aim. */
  pointerUp(x: number, id: number): number {
    if (id !== this.pointerId) return this.aimRad;
    this.pointerMove(x, id);
    this.pointerId = null;
    if (!this.dragging) this.tap(this.startX);
    return this.aimRad;
  }

  /** Pointer cancelled by the platform: restore the aim from before the press. */
  cancel(id: number): void {
    if (id !== this.pointerId) return;
    this.aimRad = this.startAim;
    this.pointerId = null;
  }

  private tap(x: number): void {
    const T = this.tuning;
    const zone = Math.min(T.endZonePx, this.widthPx / 2);
    if (x <= zone) this.aimRad = wrapAngle(this.aimRad - T.nudgeDeg * DEG);
    else if (x >= this.widthPx - zone) this.aimRad = wrapAngle(this.aimRad + T.nudgeDeg * DEG);
  }
}
