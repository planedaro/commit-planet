#!/usr/bin/env node
// Checks what the user wrote under `with:` before anything slow starts, and says what is wrong in plain words.
//
// In the Action every input arrives as an environment variable (PLANET_CAT, PLANET_TAIL, ...). The checked values go
// to $GITHUB_OUTPUT, and the later steps read only those.
import { appendFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { isMain } from './cli.mjs';
import { TEXT } from './text.mjs';

const THEMES = JSON.parse(readFileSync(new URL('../render/themes.json', import.meta.url), 'utf8'));
const HOME = 'https://github.com/planedaro/commit-planet';

const oneOf = (names) => (value) => {
  const wanted = value.toLowerCase();
  if (names.includes(wanted)) return wanted;
  const near = names.find((name) => distance(name, wanted) <= 2);
  throw new Error(`"${value}" is not one of ${names.join(', ')}.${near ? ` Did you mean ${near}?` : ''}`);
};

const matching = (pattern, what) => (value) => {
  if (!pattern.test(value)) throw new Error(`"${value}" is not ${what}.`);
  return value;
};

/** A file of the user's own repository: relative, inside it, and of the expected kind. */
const file = (extension) => (value) => {
  const path = posix.normalize(value);
  if (!/^[\w./ -]+$/.test(value) || path.startsWith('/') || path.startsWith('-') || path.split('/').some((p) => p === '..' || p === '.git'))
    throw new Error(`"${value}" is not a path inside your repository.`);
  if (!path.toLowerCase().endsWith(extension)) throw new Error(`"${value}" must end in ${extension}.`);
  return path;
};

const webAddress = (value) => {
  const url = URL.canParse(value) ? new URL(value) : undefined;
  if (!url || !/^https?:$/.test(url.protocol)) throw new Error(`"${value}" is not a web address. It should start with https://`);
  return url.href;
};

/** Every setting: its default and how it is checked. An empty value means the default. */
export const SETTINGS = {
  user: { fallback: '', check: matching(/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i, 'a GitHub user name') },
  cat: { fallback: 'midnight', check: oneOf(Object.keys(THEMES.cat)) },
  collar: { fallback: 'green', check: oneOf(Object.keys(THEMES.collar)) },
  eyes: { fallback: 'mint', check: oneOf(Object.keys(THEMES.eyes)) },
  tail: { fallback: 'true', check: oneOf(['true', 'false']) },
  language: { fallback: 'en', check: oneOf(Object.keys(TEXT)) },
  caption: { fallback: 'true', check: oneOf(['true', 'false']) },
  link: { fallback: HOME, check: webAddress },
  readme: { fallback: 'README.md', check: file('.md') },
  'data-file': { fallback: 'commit-planet.json', check: file('.json') },
  'image-branch': { fallback: 'planet', check: matching(/^(?!.*(?:\/\/|\/$|\.lock$))[a-z\d][\w/-]*$/i, 'a simple branch name') },
  publish: { fallback: 'true', check: oneOf(['true', 'false']) },
};

/** Checks all settings at once, so nobody has to fix one mistake per run. Returns { values, problems }. */
export function readSettings(given) {
  const values = {}, problems = [];
  for (const [name, { fallback, check }] of Object.entries(SETTINGS)) {
    const value = String(given[name] ?? '').trim();
    try {
      values[name] = value === '' ? fallback : check(value);
    } catch (error) {
      problems.push(`${name}: ${error.message}`);
    }
  }
  if (!values.user && !problems.some((p) => p.startsWith('user:'))) problems.push('user: say whose contributions to draw.');
  return { values, problems };
}

/** Edit distance, for "did you mean". */
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

const envName = (name) => `PLANET_${name.toUpperCase().replaceAll('-', '_')}`;

if (isMain(import.meta.url)) {
  const given = Object.fromEntries(Object.keys(SETTINGS).map((name) => [name, process.env[envName(name)]]));
  const { values, problems } = readSettings(given);
  for (const problem of problems) console.log(`::error title=Commit planet settings::${problem.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')}`);
  if (problems.length) process.exit(1);
  const lines = Object.entries(values).map(([name, value]) => `${name}=${value}`);
  console.log(lines.join('\n'));
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, lines.join('\n') + '\n');
}
