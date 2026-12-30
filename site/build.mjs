// Builds the page into dist/. `node build.mjs --serve` rebuilds and serves it while you work.
import { cp, rm } from 'node:fs/promises';
import { context } from 'esbuild';

await rm('dist', { recursive: true, force: true });
await cp('static', 'dist', { recursive: true });
const page = await context({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/page.js',
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  legalComments: 'eof',
});
if (process.argv.includes('--serve')) {
  const { port } = await page.serve({ servedir: 'dist' });
  console.log(`http://localhost:${port}`);
} else {
  await page.rebuild();
  await page.dispose();
}
