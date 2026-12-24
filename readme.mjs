#!/usr/bin/env node
// Writes the planet block into the README, between <!-- PLANET:START --> and <!-- PLANET:END -->.
//   node readme.mjs --readme README.md --data planet.json --image planet.svg --images <base-url> [--link url] [--language en] [--caption true]
// Any single picture works; an animated .webp also gets its still twin (planet.png) for reduced motion.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { isMain } from './src/cli.mjs';
import { renderBlock, replaceBlock } from './src/data.mjs';

export async function updateReadme({ readme, planetFile, imageFile, webpFile, repo, branch = 'main', images, link, language, caption }) {
  imageFile ??= webpFile;
  const planet = JSON.parse(await readFile(planetFile, 'utf8'));
  const version = createHash('sha256').update(await readFile(imageFile)).digest('hex').slice(0, 10);
  const base = images ?? `https://raw.githubusercontent.com/${repo}/${branch}/planet/out`;
  const name = basename(imageFile);
  const block = renderBlock(planet, {
    image: `${base}/${name}`,
    poster: name.endsWith('.webp') ? `${base}/planet.png` : undefined,
    version,
    link: link ?? `https://github.com/${repo}`,
    language,
    caption,
  });
  const before = await readFile(readme, 'utf8');
  // a README written on Windows keeps its line endings
  const after = replaceBlock(before, before.includes('\r\n') ? block.replaceAll('\n', '\r\n') : block);
  if (after !== before) await writeFile(readme, after);
  return after !== before;
}

if (isMain(import.meta.url)) {
  const text = { type: 'string' };
  const { values: a } = parseArgs({ options: { readme: text, data: text, image: text, images: text, link: text, language: text, caption: text } });
  for (const name of ['readme', 'data', 'image', 'images']) if (!a[name]) throw new Error(`--${name} is missing`);
  const changed = await updateReadme({
    readme: a.readme, planetFile: a.data, imageFile: a.image, images: a.images, link: a.link, language: a.language, caption: a.caption !== 'false',
  });
  console.log(changed ? 'README planet block updated' : 'README planet block already up to date');
}
