#!/usr/bin/env node
// Looks at the user's repository before the slow part starts: are the files there, and is nothing of theirs in the way?
// The Action replaces two things completely, the data file and the picture branch, so both are checked for foreign content.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMain } from './cli.mjs';

const PICTURE = 'planet.svg';

/** Returns a list of problems in plain words; an empty list means go ahead. */
export function checkRepo({ root, readme, dataFile, imageBranch, defaultBranch, publish }) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const problems = [];

  if (existsSync(join(root, dataFile)) && !isPlanetData(join(root, dataFile)))
    problems.push(`data-file: ${dataFile} already exists and was not written by commit-planet. Choose another name.`);
  if (!publish) return problems;

  try {
    git('rev-parse', '--git-dir');
  } catch {
    return [...problems, 'Your repository is not checked out. Add "- uses: actions/checkout@v7" before this step.'];
  }
  if (!existsSync(join(root, readme))) problems.push(`readme: there is no ${readme} in your repository.`);

  let current;
  try {
    current = git('symbolic-ref', '--short', 'HEAD');
  } catch {
    problems.push('This run is not on a branch, so there is nowhere to commit the README. Run it from schedule or workflow_dispatch.');
  }
  if ([current, defaultBranch].includes(imageBranch))
    problems.push(`image-branch: "${imageBranch}" holds your own files. The picture needs a branch of its own, for example "planet".`);
  else if (git('ls-remote', 'origin', `refs/heads/${imageBranch}`)) {
    git('fetch', '--quiet', '--depth=1', 'origin', `refs/heads/${imageBranch}`);
    const foreign = git('ls-tree', '-r', '--name-only', 'FETCH_HEAD').split('\n').filter((name) => name && name !== PICTURE);
    if (foreign.length)
      problems.push(`image-branch: "${imageBranch}" already exists and holds other files (${foreign.slice(0, 3).join(', ')}). It would be replaced, so choose another name.`);
  }
  return problems;
}

function isPlanetData(path) {
  try {
    const data = JSON.parse(readFileSync(path, 'utf8'));
    return typeof data.user === 'string' && Array.isArray(data.years) && typeof data.stats === 'object';
  } catch {
    return false;
  }
}

if (isMain(import.meta.url)) {
  const env = process.env;
  const problems = checkRepo({
    root: env.GITHUB_WORKSPACE, readme: env.README, dataFile: env.DATA_FILE,
    imageBranch: env.IMAGE_BRANCH, defaultBranch: env.DEFAULT_BRANCH, publish: env.PUBLISH === 'true',
  });
  if (env.RUNNER_OS && `${env.RUNNER_OS} ${env.RUNNER_ARCH}` !== 'Linux X64')
    problems.push(`Blender needs a Linux x64 runner here, this one is ${env.RUNNER_OS} ${env.RUNNER_ARCH}. Use "runs-on: ubuntu-latest".`);
  for (const problem of problems) console.log(`::error title=Commit planet::${problem}`);
  process.exit(problems.length ? 1 : 0);
}
