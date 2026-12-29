// Turns GitHub's contribution calendar into planet.json, the small file the renderer and the README read.
// Pure functions only: no network, no file system. fetch.mjs and readme.mjs do the I/O.
import { TEXT } from './text.mjs';

export const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

/** Day of the year (0 = 1 January) of an ISO date string such as "2026-03-01". */
export function dayOfYear(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5);
}

export const daysInYear = (y) => ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365);

/**
 * One year of the calendar as a compact list: days[i] = [count, level] for day i of the year.
 * Days after the last day GitHub returned are left out, so `days.length - 1` is "today" for the current year.
 * @param {object} calendar  contributionCalendar from the GraphQL API ({ weeks: [{ contributionDays: [...] }] })
 * @param {number} year
 */
export function parseCalendar(calendar, year) {
  const days = [];
  for (const week of calendar.weeks ?? []) {
    for (const day of week.contributionDays ?? []) {
      if (!day.date.startsWith(`${year}-`)) continue;
      const i = dayOfYear(day.date);
      const level = LEVELS[day.contributionLevel] ?? (day.contributionCount > 0 ? 1 : 0);
      days[i] = [day.contributionCount, level];
    }
  }
  // fill holes (GitHub returns every day, but never trust a gap) and trim to the last day returned
  const last = days.length - 1;
  for (let i = 0; i <= last; i++) if (!days[i]) days[i] = [0, 0];
  const total = days.reduce((s, [c]) => s + c, 0);
  return { year, total, days };
}

const DAY = 864e5;
const WEEKS = 53; // the same window as the collar, see WEEKS in render/shape.py

/** Every day from the first known one up to today, across the ends of the years. Unknown days count as empty. */
function everyDay(years, today) {
  const known = new Map();
  for (const y of years) y.days.forEach((day, i) => known.set(Date.UTC(y.year, 0, 1) + i * DAY, day));
  const days = [];
  for (let t = Math.min(...known.keys()); t <= Date.parse(today); t += DAY) days.push(known.get(t) ?? [0, 0]);
  return days;
}

/**
 * The planet has no new year: streaks, butterflies, fireflies and sleep run on through 1 January, and `recent` counts
 * the 53 weeks of the collar. `total` and `activeDays` are the calendar year alone.
 */
function planetStats(years, today) {
  const days = everyDay(years, today);
  const recent = yearStats(days.slice(-((WEEKS - 1) * 7 + new Date(today).getUTCDay() + 1)));
  const { total, activeDays } = yearStats(years.at(-1).days);
  const { currentStreak } = yearStats(days); // may be longer than the window
  return {
    ...recent,
    total,
    activeDays,
    currentStreak,
    longestStreak: Math.max(recent.longestStreak, currentStreak),
    recent: { total: recent.total, activeDays: recent.activeDays },
  };
}

/** Counts a run of days, oldest first; the last one is today. */
export function yearStats(days) {
  let active = 0, longest = 0, run = 0, streaks5 = 0;
  for (const [c] of days) {
    if (c > 0) { active++; run++; if (run === 5) streaks5++; longest = Math.max(longest, run); } else run = 0;
  }
  let current = 0;
  for (let i = days.length - 1; i >= 0 && days[i][0] > 0; i--) current++;
  // the run that ends yesterday still counts while today is young
  if (current === 0 && days.length > 1) for (let i = days.length - 2; i >= 0 && days[i][0] > 0; i--) current++;
  const last7 = days.slice(-7).reduce((s, [c]) => s + c, 0);
  // The cat sleeps after three full days without a contribution. The nightly run happens early in the day,
  // so "today" is usually still empty: look at today plus the three days before it.
  const asleep = days.length >= 4 && days.slice(-4).every(([c]) => c === 0);
  const total = days.reduce((s, [c]) => s + c, 0);
  return { total, activeDays: active, longestStreak: longest, currentStreak: current, streaks5, last7, asleep };
}

/**
 * planet.json
 * @param {{login:string, now:Date, years:{year:number,total:number,days:number[][]}[], repos?:{name:string,count:number,private?:boolean}[]}} input
 */
export function buildPlanet({ login, now, years, repos = [] }) {
  const sorted = [...years].sort((a, b) => a.year - b.year);
  const current = sorted.at(-1);
  if (!current || current.days.length === 0) throw new Error('no contribution days for the current year');
  const today = new Date(Date.UTC(current.year, 0, current.days.length)).toISOString().slice(0, 10);
  return {
    version: 1,
    user: login,
    generatedAt: now.toISOString(),
    today,
    stats: planetStats(sorted, today),
    // private repository names never leave the API response
    repos: repos.slice(0, 3).map((r) => ({ name: r.private ? null : r.name, count: r.count })),
    years: sorted.map((y) => ({ year: y.year, total: y.total, days: y.days })),
  };
}

/** The words of one language, filled with this planet's numbers. */
function words(planet, language) {
  const text = TEXT[language];
  const facts = { ...planet.stats, ...planet.stats.recent, year: planet.years.at(-1).year };
  return { text, facts, number: (n) => n.toLocaleString(text.locale) };
}

/** What the picture shows in one or two sentences, for screen readers. */
export function describe(planet, language = 'en') {
  const { text, facts, number } = words(planet, language);
  const mood = facts.asleep ? text.asleep : facts.currentStreak > 0 ? text.streak(facts.currentStreak) : text.waiting;
  return `${text.alt(facts, number)} ${mood}`;
}

function captionOf(planet, language) {
  const { text, facts, number } = words(planet, language);
  return [...text.caption(facts, number), ...(facts.asleep ? [text.captionAsleep] : [])].join(' · ');
}

const escapeHtml = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export const START = '<!-- PLANET:START -->';
export const END = '<!-- PLANET:END -->';

/**
 * The README block. GitHub caches images by URL, so the image URLs carry a version (?v=hash of the file).
 * @param {object} planet
 * @param {{image:string, poster?:string, version:string, link:string, language?:string, caption?:boolean}} o
 */
export function renderBlock(planet, { image, poster, version, link, language = 'en', caption = true }) {
  const img = `<img src="${escapeHtml(image)}?v=${version}" alt="${escapeHtml(describe(planet, language))}" width="100%">`;
  const picture = poster
    ? `<picture><source media="(prefers-reduced-motion: reduce)" srcset="${escapeHtml(poster)}?v=${version}">${img}</picture>`
    : img;
  return [
    START,
    '<!-- Filled automatically by planedaro/commit-planet. Do not edit by hand. -->',
    '<div align="center">',
    '',
    `<a href="${escapeHtml(link)}">${picture}</a>`,
    '',
    ...(caption ? [`<sub>${captionOf(planet, language)}</sub>`, ''] : []),
    '</div>',
    END,
  ].join('\n');
}

/** Puts the block between the markers. Without markers it is inserted before `beforeHeading` (or appended). */
export function replaceBlock(readme, block, beforeHeading) {
  const re = new RegExp(`${START}[\\s\\S]*?${END}`);
  if (re.test(readme)) return readme.replace(re, () => block);
  if (beforeHeading) {
    const at = readme.indexOf(beforeHeading);
    if (at >= 0) return readme.slice(0, at) + block + '\n\n' + readme.slice(at);
  }
  return readme.replace(/\s*$/, '\n\n') + block + '\n';
}
