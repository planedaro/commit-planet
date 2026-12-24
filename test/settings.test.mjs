import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { SETTINGS, readSettings } from '../src/settings.mjs';
import { TEXT } from '../src/text.mjs';
import { buildPlanet, describe, renderBlock } from '../src/data.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const problemsOf = (given) => readSettings({ user: 'me', ...given }).problems;

test('nothing set gives the defaults, and an empty value counts as not set', () => {
  const { values, problems } = readSettings({ user: 'me', cat: '', tail: ' ' });
  assert.deepEqual(problems, []);
  assert.deepEqual(values, {
    user: 'me', cat: 'midnight', collar: 'green', eyes: 'mint', tail: 'true', language: 'en', caption: 'true',
    link: 'https://github.com/planedaro/commit-planet', readme: 'README.md', 'data-file': 'commit-planet.json', 'image-branch': 'planet', publish: 'true',
  });
});

test('capital letters and spaces around a value are fine', () => {
  const { values, problems } = readSettings({ user: 'me', cat: ' Ginger ', tail: 'False' });
  assert.deepEqual(problems, []);
  assert.equal(values.cat, 'ginger');
  assert.equal(values.tail, 'false');
});

test('a typing mistake names the choices and the likely one, and all mistakes come at once', () => {
  const problems = problemsOf({ cat: 'gingr', collar: 'red', tail: 'no' });
  assert.equal(problems.length, 3);
  assert.match(problems[0], /^cat: "gingr" is not one of midnight, ginger, cream\. Did you mean ginger\?$/);
  assert.match(problems[1], /^collar: "red" is not one of green, blue, purple\.$/);
});

test('files stay inside the repository', () => {
  for (const path of ['/etc/passwd.json', '../other.json', 'a/../../b.json', '.git/x.json', '-x.json', 'a\nb.json'])
    assert.equal(problemsOf({ 'data-file': path }).length, 1, path);
  assert.equal(problemsOf({ 'data-file': 'planet/data/planet.json', readme: 'profile/README.md' }).length, 0);
  assert.match(problemsOf({ 'data-file': 'package.txt' })[0], /must end in \.json/);
});

test('links are web addresses, branches and users are plain names', () => {
  assert.equal(problemsOf({ link: 'javascript:alert(1)' }).length, 1);
  assert.equal(problemsOf({ link: 'example.com' }).length, 1);
  assert.equal(problemsOf({ link: 'https://example.com/planet/' }).length, 0);
  for (const name of ['--force', 'a b', 'a//b', 'x.lock', 'a/']) assert.equal(problemsOf({ 'image-branch': name }).length, 1, name);
  for (const name of ['-me', 'me--too', 'a'.repeat(40), 'me/you']) assert.equal(problemsOf({ user: name }).length, 1, name);
  assert.match(readSettings({}).problems[0], /^user:/);
});

test('the script writes the checked values for the next steps and stops on a mistake', () => {
  const run = (env) => execFileSync(process.execPath, [new URL('../src/settings.mjs', import.meta.url).pathname], { env: { PATH: process.env.PATH, ...env }, encoding: 'utf8', stdio: 'pipe' });
  assert.match(run({ PLANET_USER: 'me', PLANET_DATA_FILE: 'a.json' }), /^data-file=a\.json$/m);
  assert.throws(() => run({ PLANET_USER: 'me', PLANET_CAT: 'dog' }), (e) => e.status === 1 && /^::error title=Commit planet settings::cat: "dog"/m.test(e.stdout));
});

test('action.yml, the README and the example speak of the same settings', () => {
  const action = read('action.yml'), readme = read('README.md'), example = read('examples/commit-planet.yml');
  const inputs = action.slice(action.indexOf('inputs:'), action.indexOf('outputs:'));
  for (const [name, { fallback, check }] of Object.entries(SETTINGS)) {
    const own = inputs.match(new RegExp(`\\n  ${name}:\\n    description: (.*)\\n    default: (.*)`));
    assert.ok(own, `action.yml has no input ${name}`);
    if (name !== 'user') assert.equal(own[2].replaceAll('"', ''), fallback, name);
    assert.ok(readme.includes(`| \`${name}\` |`), `README.md does not explain ${name}`);
    const choices = (() => { try { check('?'); } catch (e) { return e.message.match(/one of (.*?)\./)?.[1].split(', '); } })() ?? [];
    for (const choice of choices) assert.ok(own[1].includes(choice), `action.yml does not offer ${name}: ${choice}`);
    if (['cat', 'collar', 'eyes'].includes(name)) for (const choice of choices) assert.ok(readme.includes(`\`${choice}\``) && example.includes(choice), `${name}: ${choice}`);
  }
});

const planet = (days) => buildPlanet({ login: 'me', now: new Date('2026-03-01T00:00:00Z'), years: [{ year: 2026, total: 0, days }] });

test('every language says everything', () => {
  for (const language of Object.keys(TEXT)) {
    assert.deepEqual(Object.keys(TEXT[language]), Object.keys(TEXT.en));
    for (const days of [[[1, 1]], [[1500, 4], [2, 1]], [[1, 1], [0, 0], [0, 0], [0, 0], [0, 0]], [[1, 1], [0, 0], [0, 0]]])
      assert.doesNotMatch(renderBlock(planet(days), { image: 'i', version: '1', link: 'l', language }), /undefined|NaN|\[object/);
  }
  assert.match(describe(planet([[1, 1]])), /1 contribution on 1 day, longest streak 1 day\. 1-day streak/);
  assert.match(describe(planet([[1500, 4], [2, 1]]), 'tr'), /2 günde 1\.502 katkı, en uzun seri 2 gün\. Şu an 2 günlük seri/);
});

test('the caption can be left out, and nothing in a link can break out of the HTML', () => {
  const block = renderBlock(planet([[1, 1]]), { image: 'i', version: '1', link: 'https://x/?a="><script>&b', caption: false });
  assert.doesNotMatch(block, /<sub>|<script>/);
  assert.match(block, /href="https:\/\/x\/\?a=&quot;&gt;&lt;script&gt;&amp;b"/);
});
