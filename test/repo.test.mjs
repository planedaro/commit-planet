// The parts that touch the user's repository, tried on throwaway repositories with a local folder as the server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkRepo } from '../src/check-repo.mjs';
import { samplePlanet } from '../sample.mjs';

const script = (name) => new URL(`../scripts/${name}`, import.meta.url).pathname;
const id = ['-c', 'user.name=me', '-c', 'user.email=me@example.com'];
const git = (cwd, ...args) => execFileSync('git', [...id, ...args], { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();

/** A server folder with me/me.git and a checkout of it, with a README and one more file. */
function setup() {
  const top = mkdtempSync(join(tmpdir(), 'planet-repo-'));
  const server = join(top, 'server', 'me', 'me.git'), root = join(top, 'checkout'), work = join(top, 'work');
  for (const d of [server, work]) mkdirSync(d, { recursive: true });
  git(server, 'init', '-q', '--bare', '-b', 'main');
  git(top, 'clone', '-q', server, root);
  git(root, 'checkout', '-q', '-B', 'main');
  writeFileSync(join(root, 'README.md'), '# Me\n');
  writeFileSync(join(root, 'notes.txt'), 'mine\n');
  git(root, 'add', '.');
  git(root, 'commit', '-qm', 'start');
  git(root, 'push', '-q', '-u', 'origin', 'main');
  const env = { ...process.env, WORK: work, GITHUB_WORKSPACE: root, GITHUB_SERVER_URL: `file://${join(top, 'server')}`, GITHUB_REPOSITORY: 'me/me', TOKEN: 'secret-token', IMAGE_BRANCH: 'planet', README: 'README.md', DATA_FILE: 'commit-planet.json' };
  const run = (name) => execFileSync('bash', [script(name)], { env, encoding: 'utf8', stdio: 'pipe' });
  const check = (o) => checkRepo({ root, readme: 'README.md', dataFile: 'commit-planet.json', imageBranch: 'planet', defaultBranch: 'main', publish: true, ...o });
  return { server, root, work, top, run, check };
}

test('a normal profile repository is fine, on the first run and on the next', () => {
  const { check, run, work, root } = setup();
  assert.deepEqual(check(), []);
  writeFileSync(join(work, 'planet.svg'), '<svg/>');
  run('publish.sh');
  writeFileSync(join(root, 'commit-planet.json'), JSON.stringify(samplePlanet()));
  assert.deepEqual(check(), []);
});

test('nothing of the user is ever overwritten', () => {
  const { check, root } = setup();
  writeFileSync(join(root, 'package.json'), '{"name":"mine"}');
  assert.match(check({ dataFile: 'package.json' })[0], /was not written by commit-planet/);
  assert.match(check({ imageBranch: 'main' })[0], /holds your own files/);
  git(root, 'checkout', '-q', '-b', 'work');
  assert.match(check({ imageBranch: 'work' })[0], /holds your own files/);
  git(root, 'push', '-q', 'origin', 'main:refs/heads/planet');
  assert.match(check()[0], /already exists and holds other files \(README\.md, notes\.txt\)/);
  assert.deepEqual(check({ publish: false }), [], 'drawing only touches no branch');
});

test('a missing README, a missing checkout and a run without a branch are explained', () => {
  const { check, root, top } = setup();
  assert.match(check({ readme: 'readme.md' })[0], /there is no readme\.md/);
  git(root, 'checkout', '-q', '--detach');
  assert.match(check()[0], /not on a branch/);
  mkdirSync(join(top, 'empty'));
  assert.match(check({ root: join(top, 'empty') })[0], /not checked out/);
});

test('publish.sh keeps exactly one commit with exactly one file, and leaks no token', () => {
  const { server, work, run } = setup();
  for (const picture of ['<svg>1</svg>', '<svg>2</svg>']) {
    writeFileSync(join(work, 'planet.svg'), picture);
    assert.doesNotMatch(run('publish.sh'), /secret-token/);
  }
  assert.equal(git(server, 'rev-list', '--count', 'planet'), '1');
  assert.equal(git(server, 'ls-tree', '-r', '--name-only', 'planet'), 'planet.svg');
  assert.equal(git(server, 'show', 'planet:planet.svg'), '<svg>2</svg>');
  assert.doesNotMatch(readFileSync(join(work, 'picture', '.git', 'config'), 'utf8'), /secret-token|extraheader/);
});

test('commit.sh commits only its two files, on top of what others pushed meanwhile', () => {
  const { server, root, top, run } = setup();
  const other = join(top, 'other');
  git(top, 'clone', '-q', server, other);
  writeFileSync(join(other, 'later.txt'), 'x');
  git(other, 'add', '.');
  git(other, 'commit', '-qm', 'meanwhile');
  git(other, 'push', '-q');

  writeFileSync(join(root, 'README.md'), '# Me\nplanet\n');
  writeFileSync(join(root, 'commit-planet.json'), '{}');
  writeFileSync(join(root, 'notes.txt'), 'an earlier step changed this\n');
  run('commit.sh');
  assert.deepEqual(git(server, 'log', '--format=%s', 'main').split('\n'), ['chore: update commit planet', 'meanwhile', 'start']);
  assert.deepEqual(git(server, 'show', '--format=', '--name-only', 'main').split('\n'), ['README.md', 'commit-planet.json']);
  assert.equal(readFileSync(join(root, 'notes.txt'), 'utf8'), 'an earlier step changed this\n');
  assert.equal(git(server, 'log', '-1', '--format=%an', 'main'), 'github-actions[bot]');
  assert.match(run('commit.sh'), /No changes/);
});
