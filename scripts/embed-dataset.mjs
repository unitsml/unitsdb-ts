// Writes the dataset in the two shapes the package publishes:
//
// - src/data/unitsdb.ts — the module src/index.ts imports, so a runtime's own
//   module loader (workerd's, for example) accepts the package without being
//   told what an import attribute means. tsc emits it as
//   dist/data/unitsdb.js.
// - dist/data/unitsdb.json — the data file consumers already read.
//
// src/data/unitsdb.json stays the single source (scripts/build-dataset.rb).
// tsc does not clean outDir, so writing the data file here survives the
// compile that follows.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(ROOT, "src", "data", "unitsdb.json");
const json = readFileSync(source, "utf8");
// Refuse to emit a module from anything but JSON.
JSON.parse(json);

writeFileSync(
  join(ROOT, "src", "data", "unitsdb.ts"),
  "// Generated from unitsdb.json by scripts/embed-dataset.mjs; do not edit.\n" +
    "// The dataset as a JavaScript module: no import attributes, no bundler.\n" +
    `export default ${json};\n`,
);
mkdirSync(join(ROOT, "dist", "data"), { recursive: true });
copyFileSync(source, join(ROOT, "dist", "data", "unitsdb.json"));
