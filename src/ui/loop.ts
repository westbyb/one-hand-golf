// Fixed-step accumulator (DESIGN 10.4): the simulation runs at a fixed rate whatever the frame
// rate; rendering interpolates between the last two steps with alpha. Pure, no DOM.

export class FixedStep {
  private acc = 0;

  constructor(
    readonly dt: number, // seconds per step
    readonly maxFrame: number, // longest frame time accepted, seconds
    readonly maxSteps: number, // most steps run per frame
  ) {}

  /** Adds one frame's time and returns how many steps to run now. */
  advance(frameS: number): number {
    this.acc += Math.min(Math.max(0, frameS), this.maxFrame);
    let n = Math.floor(this.acc / this.dt + 1e-9);
    if (n > this.maxSteps) {
      n = this.maxSteps;
      this.acc = 0; // too far behind: drop the backlog rather than spiral
    } else {
      this.acc = Math.max(0, this.acc - n * this.dt);
    }
    return n;
  }

  /** 0..1, how far the render time sits between the previous step and the latest one. */
  get alpha(): number {
    return Math.min(1, this.acc / this.dt);
  }

  reset(): void {
    this.acc = 0;
  }
}
