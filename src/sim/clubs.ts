// Club table, DESIGN 5.1. Carry is full swing, no wind, fairway lie.
import type { Club } from '../core/types';
import { PUTT_MAX_YD } from './tuning';

const deg = (d: number): number => (d * Math.PI) / 180;

function iron(id: string, name: string, carryYd: number, loftDeg: number, rollFactor: number): Club {
  return { id, name, carryYd, loftRad: deg(loftDeg), rollFactor, isPutter: false, maxPowerYd: carryYd };
}

// loftRad is the effective launch angle (flight has drag but no lift, so it is higher than a real loft).
// rollFactor scales horizontal speed kept at landing: low lofts run, wedges stop.
export const CLUBS: readonly Club[] = [
  iron('driver', 'Driver', 250, 17, 1.25),
  iron('3w', '3 Wood', 225, 18, 1.2),
  iron('5w', '5 Wood', 205, 19.5, 1.15),
  iron('4i', '4 Iron', 190, 21, 1.1),
  iron('5i', '5 Iron', 180, 23, 1.05),
  iron('6i', '6 Iron', 170, 25, 1),
  iron('7i', '7 Iron', 160, 27.5, 0.95),
  iron('8i', '8 Iron', 148, 30, 0.9),
  iron('9i', '9 Iron', 136, 33, 0.8),
  iron('pw', 'Pitching Wedge', 122, 37, 0.7),
  iron('gw', 'Gap Wedge', 105, 41, 0.6),
  iron('sw', 'Sand Wedge', 88, 46, 0.5),
  iron('lw', 'Lob Wedge', 70, 52, 0.4),
  // Putter: rolls on the ground. maxPowerYd is the putt length at power 1 on a flat green (sim/putt.ts curve).
  { id: 'putter', name: 'Putter', carryYd: PUTT_MAX_YD, loftRad: 0, rollFactor: 1, isPutter: true, maxPowerYd: PUTT_MAX_YD },
];

export function getClub(id: string): Club {
  const club = CLUBS.find((c) => c.id === id);
  if (!club) throw new Error(`unknown club: ${id}`);
  return club;
}

