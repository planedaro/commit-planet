// Quantizes and compresses an exported model with meshopt, whose decoder the page already ships.
//   node pack.mjs <folder of export.py> <static/model/cat>
import { copyFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const [from, to] = process.argv.slice(2);
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(`${from}/raw.glb`);
await doc.transform(
  dedup(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10, quantizeGeneric: 12 }),
  prune({ keepAttributes: true }),
);
await io.write(`${to}/planet.glb`, doc);
await copyFile(`${from}/color.webp`, `${to}/color.webp`);
