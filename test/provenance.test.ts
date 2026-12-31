import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Unitsdb, unitNistId } from "../src/index.ts";

// The bundled dataset is pinned to this unitsdb release. A regeneration
// from another tag/commit (or a changed projection) must update this pin;
// otherwise these assertions fail CI before drift ships.
const PINNED = {
  tag: "v2.2.12",
  commit: "75613c91e1562deae2767b3331447b3222cf32b1",
  schemaVersion: "2.3.0",
  counts: {
    units: 487,
    prefixes: 33,
    dimensions: 95,
    quantities: 206,
    currencies: 178,
    scales: 5,
    unit_systems: 8,
  },
  files: {
    "currencies.yaml": "sha256:8c1a5c6409bca02967af255c9bd99ac1ab21d6373f173c7ee92f0c8db1f14c93",
    "dimensions.yaml": "sha256:c3e6b32464e579ed5e81d691e92415fbedd2531c5b3b634759c7876800d75714",
    "prefixes.yaml": "sha256:26cde184e53506777a82aa1011c88f7f5d6cdf314b3df49afd01a21ed7d7229c",
    "quantities.yaml": "sha256:32e68f2a87ed6d909fce5fa56bfa6e33360eebed9c478fdf5b5a57a4aa94e42b",
    "scales.yaml": "sha256:3e0939f0a544ef69619c3e9717043fffcea0cedf85b45d8dbdc19b4f5bf22dd5",
    "unit_systems.yaml": "sha256:a6a1490501744402129cffb96e9bbad47952dfe7a486964c3efc56696657a851",
    "units.yaml": "sha256:0e1e7365f5527596656d550628c96e4b1153587d4cff029abaf08944e01421b9",
  },
} as const;

test("the dataset records the unitsdb release and generator it came from", () => {
  const { provenance } = Unitsdb;
  assert.equal(provenance.data.repository, "https://github.com/unitsml/unitsdb");
  assert.match(provenance.data.commit, /^[0-9a-f]{40}$/);
  assert.equal(provenance.data.schema_version, "2.3.0");
  // The data is pinned by its exact commit. A release tag, when the commit has
  // one, names the dataset release — its own version plane, not the schema
  // version; an untagged commit is a pinned candidate (for example a data
  // pull request head).
  if (provenance.data.tag !== null) {
    assert.match(provenance.data.tag, /^v\d+\.\d+\.\d+$/);
  }
  for (const file of Object.keys(PINNED.files)) {
    assert.match(provenance.data.files[file], /^sha256:[0-9a-f]{64}$/);
  }
  assert.ok(provenance.data.schemas["unit_systems-schema.yaml"]);
  assert.equal(provenance.counts.units, Unitsdb.units.length);
  assert.equal(provenance.counts.scales, Unitsdb.scales.length);
  assert.equal(provenance.counts.unit_systems, Unitsdb.unitSystems.length);
  // The committed dataset must be regenerated whenever the generator changes.
  const script = readFileSync(new URL("../scripts/build-dataset.rb", import.meta.url), "utf8")
    .replace(/\r\n/g, "\n");
  assert.equal(
    provenance.generator.script_digest,
    `sha256:${createHash("sha256").update(script).digest("hex")}`,
  );
  const helpers = readFileSync(new URL("../scripts/projection-helpers.rb", import.meta.url), "utf8")
    .replace(/\r\n/g, "\n");
  assert.equal(
    provenance.generator.helper_digest,
    `sha256:${createHash("sha256").update(helpers).digest("hex")}`,
  );
});

test("the dataset is pinned to the unitsdb release tag, commit and file digests", () => {
  const { provenance } = Unitsdb;
  assert.equal(provenance.data.tag, PINNED.tag);
  assert.equal(provenance.data.commit, PINNED.commit);
  assert.equal(provenance.data.schema_version, PINNED.schemaVersion);
  assert.deepEqual(provenance.data.files, PINNED.files);
  assert.deepEqual(provenance.counts, PINNED.counts);
  assert.deepEqual(
    Object.keys(provenance.data.schemas).sort(),
    [
      "currencies-schema.yaml",
      "dimensions-schema.yaml",
      "prefixes-schema.yaml",
      "quantities-schema.yaml",
      "scales-schema.yaml",
      "unit_systems-schema.yaml",
      "units-schema.yaml",
    ],
  );
  for (const digest of Object.values(provenance.data.schemas)) {
    assert.match(digest, /^sha256:[0-9a-f]{64}$/);
  }
});

test("provenance counts match the bundled collections", () => {
  const { counts } = Unitsdb.provenance;
  const collections = {
    units: Unitsdb.units,
    prefixes: Unitsdb.prefixes,
    dimensions: Unitsdb.dimensions,
    quantities: Unitsdb.quantities,
    currencies: Unitsdb.currencies,
    scales: Unitsdb.scales,
    unit_systems: Unitsdb.unitSystems,
  };
  assert.deepEqual(Object.keys(collections).sort(), Object.keys(counts).sort());
  for (const [name, collection] of Object.entries(collections)) {
    assert.equal(counts[name], collection.length, name);
  }
});

test("units carry schema 2.2.0 conversion, scale and reference fields", () => {
  const degC = Unitsdb.findUnitById("NISTu23")!;
  assert.deepEqual(degC.canonical_conversion, {
    factor: "1",
    offset: "273.15",
    root_units: [{ power: 1, unit_reference: { id: "NISTu5" } }],
  });
  assert.equal(degC.scale_reference?.id, "continuous_interval");
  const scale = Unitsdb.unitScale(degC)!;
  assert.equal(scale.properties.interval, true);
  assert.equal(scale.properties.ratio, false);
  assert.ok(!scale.operations?.includes("multiplication"));
  assert.equal(
    Unitsdb.findUnitByReferenceUri("http://si-digital-framework.org/SI/units/degreeCelsius"),
    degC,
  );
  assert.equal(Unitsdb.findUnitByReferenceUri("http://example.invalid/none"), undefined);
  assert.equal(Unitsdb.findScaleById("s:continuous_ratio"), Unitsdb.findScaleById("continuous_ratio"));
});

test("every unit scale_reference resolves and every unit has a scale", () => {
  for (const unit of Unitsdb.units) {
    assert.ok(Unitsdb.unitScale(unit), `unresolved scale for ${unitNistId(unit)}`);
  }
});
