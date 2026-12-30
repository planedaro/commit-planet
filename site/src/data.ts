// Turns a public contribution calendar into the same planet.json the Action writes, with the Action's own code.
import { buildPlanet, dayOfYear, daysInYear } from '../../src/data.mjs';
import type { Planet } from './planet/types';

type Kind = 'badName' | 'notFound' | 'limited' | 'offline';
export class Problem extends Error {
  kind: Kind;
  constructor(kind: Kind) {
    super(kind);
    this.kind = kind;
  }
}
export const isName = (s: string) => /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(s);
export interface ApiDay {
  date: string;
  count: number;
  level: number;
}
type Year = { year: number; total: number; days: [number, number][] };

/** The API also lists the rest of this year; everything after today is dropped. */
export function toPlanet(login: string, list: ApiDay[], now = new Date()): Planet {
  const today = now.toISOString().slice(0, 10);
  const years = new Map<number, Year>();
  for (const { date, count, level } of list) {
    if (date > today) continue;
    const y = Number(date.slice(0, 4));
    if (!years.has(y)) years.set(y, { year: y, total: 0, days: [] });
    const year = years.get(y)!;
    year.days[dayOfYear(date)] = [count, level];
    year.total += count;
  }
  for (const year of years.values()) for (let i = 0; i < year.days.length; i++) year.days[i] ??= [0, 0];
  return buildPlanet({ login, now, years: [...years.values()], repos: [] }) as unknown as Planet;
}

/** The free service that reads the public graph from GitHub: https://github.com/grubersjoe/github-contributions-api */
export const SERVICE = 'https://github-contributions-api.jogruber.de';

/** Reads this year and the three before it, like fetch.mjs of the Action, so both count the same streak. */
export async function loadPlanet(login: string, now = new Date()): Promise<Planet> {
  const year = now.getUTCFullYear();
  const years = [3, 2, 1, 0].map((ago) => `y=${year - ago}`).join('&');
  let res: Response;
  try {
    res = await fetch(`${SERVICE}/v4/${encodeURIComponent(login)}?${years}`, {
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new Problem('offline');
  }
  if (res.status === 404) throw new Problem('notFound');
  if (res.status === 429) throw new Problem('limited');
  if (!res.ok) throw new Problem('offline');
  try {
    return toPlanet(login, (await res.json()).contributions, now);
  } catch {
    throw new Problem('offline');
  }
}

/** Made-up contributions that depend only on the name: the cat that greets people before they type one. */
export function samplePlanet(login: string, now = new Date()): Planet {
  let s = [...login.toLowerCase()].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
  const r = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const keen = 0.3 + 0.55 * r();
  const list: ApiDay[] = [];
  let run = 0;
  for (const y of [now.getUTCFullYear() - 1, now.getUTCFullYear()])
    for (let i = 0; i < daysInYear(y); i++) {
      const d = new Date(Date.UTC(y, 0, 1 + i)),
        rest = d.getUTCDay() % 6 === 0;
      const c = r() < keen * (rest ? 0.45 : 1) + (run ? 0.15 : 0) ? Math.ceil(r() ** 2 * (rest ? 6 : 13)) : 0;
      run = c ? run + 1 : 0;
      list.push({
        date: d.toISOString().slice(0, 10),
        count: c,
        level: c === 0 ? 0 : c < 3 ? 1 : c < 6 ? 2 : c < 10 ? 3 : 4,
      });
    }
  return toPlanet(login, list, now);
}
