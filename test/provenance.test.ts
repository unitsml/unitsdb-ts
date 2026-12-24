import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Unitsdb, unitNistId } from "../src/index.ts";

// The bundled dataset is pinned to this unitsdb release. A regeneration
// from another tag/commit (or a changed projection) must update this pin;
// otherwise these assertions fail CI before drift ships.
const PINNED = {
  tag: "v2.2.8",
  commit: "2b460e97dba8690cc65964599e1f68c01bbdd3b1",
  schemaVersion: "2.2.0",
  counts: {
    units: 445,
    prefixes: 33,
    dimensions: 93,
    quantities: 202,
    currencies: 178,
    scales: 5,
    unit_systems: 8,
  },
  files: {
    "currencies.yaml": "sha256:f289e1e2034d3dad2addc8d8bc932a6a706bd05264f9ec0740ef8b29b67db1a6",
    "dimensions.yaml": "sha256:26138cd81460e7d40c2116c2a44ad2d61a8ce7b9e1d47f4a4b484e0ad569c88c",
    "prefixes.yaml": "sha256:249bab11534af4a01f5ba754457c23beff4290ec373b646e48a140c5faf45637",
    "quantities.yaml": "sha256:821769aff084c7d6d4269195106961da63c43cf977e5a811ec14a42da6b014a6",
    "scales.yaml": "sha256:30cacb5692dcd998c46d5400ba856b8588c7f5c5d4349aaea4543ee5e277e5d1",
    "unit_systems.yaml": "sha256:be235beedc5c372f7fd47407e631af8750d2547c5e32a3c5e1c636ea9879d669",
    "units.yaml": "sha256:f0c1c8e9e311a69cc48607421846b5b4575ab29dd6de614c5fdecd8c8bc5a79d",
  },
} as const;

test("the dataset records the unitsdb release and generator it came from", () => {
  const { provenance } = Unitsdb;
  assert.equal(provenance.data.repository, "https://github.com/unitsml/unitsdb");
  assert.match(provenance.data.commit, /^[0-9a-f]{40}$/);
  assert.equal(provenance.data.schema_version, "2.2.0");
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
