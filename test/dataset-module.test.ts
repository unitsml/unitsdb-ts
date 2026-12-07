// The dataset as a JavaScript module must carry exactly the JSON file's
// data, and nothing in the built package may need an import attribute:
// workerd's own module loader rejects attributes it was not told to expect
// (unitsdb-ts#14), so the package has to load in a runtime without a bundler.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import dataset from "../src/data/unitsdb.ts";
import built from "../dist/data/unitsdb.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const json = JSON.parse(read("src/data/unitsdb.json"));

function* javascriptFiles(dir) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) yield* javascriptFiles(path);
    else if (entry.endsWith(".js") || entry.endsWith(".d.ts")) yield path;
  }
}

test("the dataset module is the JSON file's data", () => {
  assert.deepEqual(dataset, json);
});

test("the built module and the shipped data file are the JSON file's data", () => {
  assert.deepEqual(built, json);
  assert.deepEqual(JSON.parse(read("dist/data/unitsdb.json")), json);
});

test("nothing in dist needs an import attribute", () => {
  const files = [...javascriptFiles(join(ROOT, "dist"))];
  assert.ok(files.length > 0, "dist is not built");
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /\b(?:with|assert)\s*\{\s*type\s*:/, file);
  }
  assert.match(read("dist/index.js"), /from "\.\/data\/unitsdb\.js"/);
});
