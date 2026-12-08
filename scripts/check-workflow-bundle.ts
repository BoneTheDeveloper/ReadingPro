// Loads the workflow bundles that a Vercel build produces, the way the Vercel
// function does on a cold start. A module that throws while loading (for
// example a dependency initialised in the wrong order) fails here instead of
// in production, where it fails every workflow step.
//
//   pnpm check:workflow-bundle
//
// The script builds with NITRO_PRESET=vercel first; a plain `pnpm build` does
// not produce these bundles.
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../.vercel/output/functions/.well-known/workflow/v1/", import.meta.url));
const bundles = ["step.func/index.js", "flow.func/index.js"];

let failed = false;
for (const bundle of bundles) {
  const path = root + bundle;
  if (!existsSync(path)) {
    console.error(`missing ${path}: build with NITRO_PRESET=vercel first`);
    failed = true;
    continue;
  }
  try {
    require(path);
    console.log(`ok      ${bundle}`);
  } catch (error) {
    console.error(`FAILED  ${bundle}`);
    console.error(error);
    failed = true;
  }
}

// Loading starts timers and connections that would keep the process alive.
process.exit(failed ? 1 : 0);
