import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlanet, describe, renderBlock } from '../src/data.mjs';
import { fetchPlanet } from '../fetch.mjs';

const busy = (n) => Array.from({ length: n }, () => [2, 1]);
const empty = (n) => Array.from({ length: n }, () => [0, 0]);
const year = (y, days) => ({ year: y, total: days.reduce((s, [c]) => s + c, 0), days });
const on = (date, ...years) => buildPlanet({ login: 'me', now: new Date(`${date}T03:40:00Z`), years });

test('a streak runs on through 1 January, also while the new day is still empty', () => {
  assert.equal(on('2027-01-01', year(2026, busy(365)), year(2027, busy(1))).stats.currentStreak, 366);
  assert.equal(on('2027-01-01', year(2026, busy(365)), year(2027, empty(1))).stats.currentStreak, 365);
  assert.equal(on('2027-01-02', year(2026, busy(365)), year(2027, empty(2))).stats.currentStreak, 0);
});

test('a streak longer than the window counts in full, and the longest one is never shorter', () => {
  const { stats } = on('2027-01-03', year(2025, busy(365)), year(2026, busy(365)), year(2027, busy(3)));
  assert.equal(stats.currentStreak, 733);
  assert.equal(stats.longestStreak, 733);
});

test('butterflies, fireflies and the numbers under the picture stay on 1 January', () => {
  const p = on('2027-01-01', year(2026, [...empty(345), ...busy(6), ...empty(4), ...busy(10)]), year(2027, empty(1)));
  assert.equal(p.stats.streaks5, 2);
  assert.equal(p.stats.last7, 12);
  assert.deepEqual(p.stats.recent, { total: 32, activeDays: 16 });
  assert.equal(p.stats.total, 0, 'the calendar year alone');
  assert.equal(p.stats.activeDays, 0);
  assert.match(describe(p), /last 53 weeks: 32 contributions on 16 days, longest streak 10 days/);
  assert.match(renderBlock(p, { image: 'https://x/p.svg', version: 'a', link: 'https://x' }), /<sub>32 contributions in the last year · 16 active days/);
});

test('the cat can fall asleep over New Year', () => {
  assert.equal(on('2027-01-02', year(2026, [...busy(363), ...empty(2)]), year(2027, empty(2))).stats.asleep, true);
  assert.equal(on('2027-01-02', year(2026, [...busy(364), ...empty(1)]), year(2027, empty(2))).stats.asleep, false);
});

test('the window is the 53 weeks of the collar: older days no longer count', () => {
  // 1 January 2027 is a Friday, so the oldest Sunday is 28 December 2025
  const p = on('2027-01-01', year(2025, [...empty(359), ...busy(6)]), year(2026, empty(365)), year(2027, empty(1)));
  assert.equal(p.stats.recent.activeDays, 4);
});

test('satellites come from the last 12 months', async () => {
  const asked = [];
  const repo = (name) => [{ repository: { nameWithOwner: name, isPrivate: false }, contributions: { totalCount: 1 } }];
  const fetchImpl = async (_url, init) => {
    const { variables } = JSON.parse(init.body);
    asked.push(variables);
    const date = variables.from.slice(0, 10);
    return { ok: true, json: async () => ({ data: { user: {
      createdAt: '2026-01-01T00:00:00Z',
      contributionsCollection: { contributionCalendar: { weeks: [{ contributionDays: [{ date, contributionCount: 0, contributionLevel: 'NONE' }] }] }, commitContributionsByRepository: [] },
      ...(variables.newest ? { recent: { commitContributionsByRepository: repo('me/december') } } : {}),
    } } }) };
  };
  const p = await fetchPlanet({ login: 'me', token: 't', now: new Date('2027-01-01T03:40:00Z'), fetchImpl });
  assert.deepEqual(p.repos, [{ name: 'me/december', count: 1 }]);
  assert.deepEqual(asked.map((v) => v.newest), [true, false]);
  assert.equal(asked[0].yearAgo, '2026-01-01T03:40:00.000Z');
});
