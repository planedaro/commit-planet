/**
 * The shape of the head, the place of the collar and the rings. The model was made in Blender with the same formulas
 * (render/shape.py). Only what the parts that follow the data (collar, tree, rings) need to sit exactly on the model is
 * here. A change in one place needs the same change in the other.
 */
import { Vector3 } from 'three';
import type { Day, Planet } from './types';

export const TAU = Math.PI * 2;
/** latitude of the collar, number of weeks, and the longitude of today (just right of the face) */
export const BAND = -0.47;
export const WEEKS = 53;
export const TODAY_LON = 0.5;
export const RINGS = [1.53, 1.67, 1.79];
/** width, height and depth of the head, and how square it is (2 is a sphere, larger is a box) */
export const HEAD = [1.08, 0.95, 1.0] as const;
const POWER = 2.6;

export const dir = (lat: number, lon: number) =>
  new Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));

export const boxRadius = (v: Vector3) =>
  (Math.abs(v.x) ** POWER + Math.abs(v.y) ** POWER + Math.abs(v.z) ** POWER) ** (-1 / POWER);

/** Takes a unit direction to the surface of the head (e: 1 is the surface, more is outside). */
export function headify(v: Vector3, e = 1): Vector3 {
  const r = boxRadius(v) * e;
  return new Vector3(v.x * HEAD[0] * r, v.y * HEAD[1] * r, v.z * HEAD[2] * r);
}

/** The normal of the surface in that direction. */
export function normalAt(v: Vector3, h = 0.004): Vector3 {
  const side = Math.abs(v.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  const a = new Vector3().crossVectors(v, side).normalize();
  const b = new Vector3().crossVectors(v, a);
  const p = (t: Vector3, k: number) => headify(v.clone().addScaledVector(t, k).normalize());
  const n = p(a, h)
    .sub(p(a, -h))
    .cross(p(b, h).sub(p(b, -h)))
    .normalize();
  return n.dot(v) < 0 ? n.negate() : n;
}

/** The point at angle a of a tilted ring. */
export function ringPoint(radius: number, a: number, out = new Vector3()): Vector3 {
  const x = Math.cos(a) * radius;
  const z = Math.sin(a) * radius;
  const y = -z * Math.sin(0.2);
  const c = Math.cos(0.1);
  const s = Math.sin(0.1);
  return out.set(x * c - y * s, x * s + y * c - 0.5, z * Math.cos(0.2));
}

/** The last 53 weeks, whatever the calendar year (the collar is not empty in January). */
export function recentDays(planet: Planet): Day[] {
  const DAY = 864e5;
  const known = new Map<number, [number, number]>();
  for (const y of planet.years) y.days.forEach((d, i) => known.set(Date.UTC(y.year, 0, 1) + i * DAY, d));
  const today = Date.parse(`${planet.today}T00:00:00Z`);
  const dow = new Date(today).getUTCDay();
  const out: Day[] = [];
  for (let week = WEEKS - 1; week >= 0; week--)
    for (let weekday = 0; weekday < 7; weekday++) {
      const back = week * 7 + dow - weekday;
      const date = today - back * DAY;
      const [count, level] = (back >= 0 && known.get(date)) || [0, 0];
      out.push({
        weekday,
        week,
        count,
        level,
        date: new Date(date).toISOString().slice(0, 10),
        today: back === 0,
        future: back < 0,
      });
    }
  return out;
}

/** Seeded random numbers: the tree grows the same way on every visit. */
export function random(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
