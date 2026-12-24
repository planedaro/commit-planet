import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Is this module the script that was started (and not one that a test imported)? Also right for paths with spaces or links. */
export const isMain = (moduleUrl) => Boolean(process.argv[1]) && pathToFileURL(realpathSync(process.argv[1])).href === moduleUrl;

/** Runs a script and turns a failure into one readable line, in Actions as an annotation on the run. */
export async function run(main) {
  try {
    await main();
  } catch (error) {
    console.log(process.env.GITHUB_ACTIONS ? `::error title=Commit planet::${error.message.replaceAll('\n', '%0A')}` : `Error: ${error.message}`);
    process.exitCode = 1;
  }
}
