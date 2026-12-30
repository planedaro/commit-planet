import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isName, loadPlanet, samplePlanet, SERVICE, toPlanet } from '../src/data.ts';
import { FILE, links, workflow } from '../src/setup.ts';
import { TEXT } from '../src/text.ts';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const themes = JSON.parse(read('../../render/themes.json'));
const look = { cat: 'midnight', collar: 'green', eyes: 'mint', tail: true };
/** Every day from `first` to `last`, with one contribution on each. */
const everyDay = (first, last) => {
  const days = [];
  for (let t = Date.parse(first); t <= Date.parse(last); t += 864e5)
    days.push({ date: new Date(t).toISOString().slice(0, 10), count: 1, level: 1 });
  return days;
};

test('days after today are dropped and a streak runs on through New Year', () => {
  const planet = toPlanet('ada', everyDay('2026-12-20', '2027-12-31'), new Date('2027-01-02T10:00Z'));
  assert.equal(planet.today, '2027-01-02');
  assert.equal(planet.stats.currentStreak, 14);
  assert.deepEqual(
    planet.years.map((y) => [y.year, y.total]),
    [
      [2026, 12],
      [2027, 2],
    ],
  );
});

test('the answers of the service become the right message', async (t) => {
  const answer = (status, body) => t.mock.method(globalThis, 'fetch', async () => new Response(body, { status }));
  const now = new Date('2027-01-02T10:00Z');
  const mock = answer(200, JSON.stringify({ contributions: everyDay('2025-01-01', '2027-12-31') }));
  assert.equal((await loadPlanet('ada', now)).stats.recent.activeDays, 52 * 7 + 7); // today is a Saturday
  assert.equal(mock.mock.calls[0].arguments[0], `${SERVICE}/v4/ada?y=2024&y=2025&y=2026&y=2027`);
  for (const [status, kind] of [
    [404, 'notFound'],
    [429, 'limited'],
    [500, 'offline'],
    [200, 'offline'],
  ]) {
    answer(status, 'not json');
    await assert.rejects(loadPlanet('ada', now), { kind });
  }
});

test('only GitHub user names are sent anywhere', () => {
  for (const name of ['a', 'octocat', 'some-dev', 'A1']) assert.ok(isName(name), name);
  for (const name of ['', '-a', 'a-', 'a--b', 'a b', 'a/b', 'ş', 'x'.repeat(40)]) assert.ok(!isName(name), name);
});

test('the sample cat is always the same', () => {
  const now = new Date('2026-12-29T10:00Z');
  assert.deepEqual(samplePlanet('octocat', now), samplePlanet('octocat', now));
});

test('the file on the page is the file of the README', () => {
  const block = /```yaml\n([\s\S]*?)```/.exec(read('../../README.md'))[1].replace(/^ {3}/gm, '');
  assert.equal(workflow(look, 'en'), block);
});

test('the file only holds what was changed', () => {
  assert.match(workflow({ ...look, tail: false }, 'tr'), / {10}eyes: mint\n {10}tail: false\n {10}language: tr\n$/);
  const [repo, file, run] = links('some-dev', workflow(look, 'en'));
  assert.equal(new URL(repo).searchParams.get('name'), 'some-dev');
  assert.equal(new URL(file).searchParams.get('filename'), FILE);
  assert.equal(new URL(file).searchParams.get('value'), workflow(look, 'en'));
  assert.ok(run.endsWith('/some-dev/some-dev/actions/workflows/commit-planet.yml'));
});

test('both languages say everything and name every colour', () => {
  assert.deepEqual(Object.keys(TEXT.tr), Object.keys(TEXT.en));
  for (const { names } of Object.values(TEXT))
    for (const kind of ['cat', 'collar', 'eyes'])
      for (const name of Object.keys(themes[kind])) assert.ok(names[name], name);
});

test('the page may talk to the service and to nobody else', () => {
  const policy = /Content-Security-Policy" content="([^"]+)"/.exec(read('../static/index.html'))[1];
  assert.deepEqual(policy.match(/https?:[^ ;]+/g), [SERVICE]);
});
