import assert from "node:assert/strict";
import { test } from "node:test";
import { Unitsdb, namesFor, primaryName, type LocalizedString } from "../src/index.ts";

test("primaryName falls back to the first name per language", () => {
  const meter = Unitsdb.findUnitById("NISTu1")!;
  assert.equal(primaryName(meter.names, "en")?.value, "metre");
  assert.equal(namesFor(meter.names, "fr").length, 1);
});

test("primaryName prefers an explicitly primary name", () => {
  const names: LocalizedString[] = [
    { value: "metre", lang: "en" },
    { value: "meter", lang: "en", primary: true },
  ];
  assert.equal(primaryName(names, "en")?.value, "meter");
  assert.equal(namesFor(names, "en").length, 2);
});
