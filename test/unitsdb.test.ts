import assert from "node:assert/strict";
import { test } from "node:test";
import {
  Unitsdb,
  dimensionVector,
  dimensionComponents,
  unitNistId,
  unitEnName,
  prefixNistId,
  prefixEnName,
  type CurrencyRecord,
} from "../src/index.ts";

test("the dataset loads with expected collection sizes", () => {
  assert.ok(Unitsdb.units.length > 300);
  assert.ok(Unitsdb.prefixes.length > 20);
  assert.ok(Unitsdb.dimensions.length > 50);
  assert.ok(Unitsdb.quantities.length > 100);
});

test("units resolve by symbol id, name and identifier", () => {
  const meter = Unitsdb.findUnitBySymbolId("m");
  assert.equal(unitNistId(meter!), "NISTu1");
  assert.equal(unitEnName(meter!), "metre");
  assert.equal(Unitsdb.findUnitByName("m"), meter);
  assert.equal(Unitsdb.findUnitById("NISTu1"), meter);
});

test("prefixes resolve by symbol name and identifier", () => {
  const kilo = Unitsdb.findPrefixBySymbolName("k");
  assert.equal(kilo?.base, 10);
  assert.equal(kilo?.power, 3);
  assert.equal(prefixNistId(kilo!), "NISTp10_3");
  assert.equal(prefixEnName(kilo!), "kilo");
  assert.equal(Unitsdb.findPrefixById("NISTp10_3"), kilo);
});

test("prefixSymbolNames is length-sorted for longest-match consumers", () => {
  const names = Unitsdb.prefixSymbolNames();
  for (let i = 1; i < names.length; i += 1) {
    assert.ok(names[i - 1].length <= names[i].length);
  }
  assert.ok(names.includes("k") && names.includes("M") && names.includes("a"));
});

test("dimensions resolve by id, vector and parsable symbol", () => {
  const mass = Unitsdb.findDimensionById("NISTd2");
  assert.ok(mass);
  assert.equal(dimensionVector(mass), "::::::1:");
  const viaVector = Unitsdb.findDimensionByVector("::::::1:");
  assert.ok(viaVector);
  const components = dimensionComponents(mass);
  assert.equal(components[0][0], "mass");
  assert.equal(components[0][1].symbol, "M");
});

test("quantities resolve by nist and unitsml identifiers", () => {
  const frequency = Unitsdb.findQuantityById("q:frequency");
  assert.equal(frequency?.id, "NISTq45");
  assert.ok(frequency?.names?.some((n) => n.lang === "en" && n.value === "frequency"));
});

test("the dataset carries all 178 ISO 4217 currencies", () => {
  assert.equal(Unitsdb.currencies.length, 178);
});

test("currencies resolve by code, numeric identifier and unitsml id", () => {
  const euro = Unitsdb.findCurrencyByCode("eur");
  assert.equal(unitEnName(euro as never), "Euro");
  assert.equal(
    euro?.identifiers?.find((i) => i.type === "iso4217_numeric")?.id,
    "978",
  );
  assert.equal(Unitsdb.findCurrencyByCode("EUR"), euro);
  assert.equal(Unitsdb.findCurrencyByNumeric(978), euro);
  assert.equal(Unitsdb.findCurrencyByNumeric("978"), euro);
  // Leading-zero numeric codes are decimals, not octal.
  const aud = Unitsdb.findCurrencyByNumeric("036");
  assert.equal(aud?.identifiers?.find((i) => i.type === "iso4217")?.id, "AUD");
  assert.equal(Unitsdb.findCurrencyByNumeric("nope"), undefined);
  const byId = Unitsdb.findById("cur:EUR");
  assert.equal(byId, euro);
  assert.equal(Unitsdb.findById("EUR", "iso4217"), euro);
});

test("currencies resolve by unicode sign and ascii code", () => {
  const euro = Unitsdb.findCurrencyByCode("EUR");
  assert.deepEqual(Unitsdb.findCurrenciesBySymbol("€"), [euro]);
  assert.ok(Unitsdb.findCurrenciesBySymbol("eur").includes(euro));
  assert.ok(Unitsdb.findCurrenciesBySymbol("A$").length > 0);
  assert.deepEqual(Unitsdb.findCurrenciesBySymbol("£").length > 0, true);
});

test("minor units: 0 is a value, N.A. is absent — never conflated", () => {
  const kmf = Unitsdb.findCurrencyByCode("KMF");
  assert.equal(kmf?.minor_unit_exponent, 0);
  const absent = Unitsdb.currencies.filter(
    (currency) => currency.minor_unit_exponent === undefined,
  );
  assert.equal(absent.length, 13);
  assert.ok(absent.every((currency) => currency.minor_unit_exponent !== 0));
});

test("currencies are denominations: no conversion factors exist", () => {
  for (const currency of Unitsdb.currencies) {
    assert.equal("si_derived_bases" in currency, false);
    assert.equal("canonical_conversion" in currency, false);
    assert.equal("root_units" in currency, false);
  }
});

test("search spans identifiers and names across collections", () => {
  assert.ok(Unitsdb.search({ text: "Euro" }).includes(Unitsdb.findCurrencyByCode("EUR")));
  assert.ok(Unitsdb.search({ text: "euro" }).length > 0);
  const scoped = Unitsdb.search({ text: "Euro", type: "currencies" });
  assert.ok(scoped.every((record) => (record as CurrencyRecord).status !== undefined));
});

test("bundled exposes the already-loaded database with the documented lookup API", () => {
  const db = Unitsdb.bundled();
  assert.equal(db, Unitsdb);
  assert.equal(db.getById("NISTu1"), Unitsdb.findUnitById("NISTu1"));
  assert.equal(db.getById("cur:EUR"), Unitsdb.findCurrencyByCode("EUR"));
  assert.equal(db.getById("EUR", "iso4217"), Unitsdb.findCurrencyByCode("EUR"));
  assert.equal(db.getById("EUR", "nist"), undefined);
  assert.equal(db.getById("not-an-identifier"), undefined);
  assert.equal(db.currencies.length, 178);
});

test("findBySymbol searches units, prefixes and currencies in collection order", () => {
  const db = Unitsdb.bundled();
  assert.ok(db.findBySymbol("m").includes(db.getById("NISTu1")!));
  assert.ok(db.findBySymbol("K", "prefixes").includes(Unitsdb.findPrefixBySymbolName("k")!));
  assert.deepEqual(db.findBySymbol("€"), [db.getById("cur:EUR")]);
  assert.deepEqual(db.findBySymbol("eur", "currencies"), [db.getById("cur:EUR")]);
  const combined = [
    ...db.findBySymbol("m", "units"),
    ...db.findBySymbol("m", "prefixes"),
    ...db.findBySymbol("m", "currencies"),
  ];
  assert.deepEqual(db.findBySymbol("m"), combined);
  assert.deepEqual(db.findBySymbol("€", "units"), []);
  assert.deepEqual(db.findBySymbol("unknown-symbol"), []);
  assert.deepEqual(db.findBySymbol(null), []);
  assert.deepEqual(db.findBySymbol(undefined), []);
  assert.throws(() => db.findBySymbol("m", "dimensions"), /unknown collection/);
});

test("search supports the documented text shorthand and existing parameter object", () => {
  assert.deepEqual(Unitsdb.search("Euro"), Unitsdb.search({ text: "Euro" }));
  assert.deepEqual(
    Unitsdb.search("Euro", "currencies"),
    Unitsdb.search({ text: "Euro", type: "currencies" }),
  );
  assert.deepEqual(Unitsdb.search(""), []);
});


test("every dimension component symbol carries its MathML fragment", () => {
  // unitsml-ruby's Dimension#to_mathml parses this fragment through the mml
  // gem; the projection must not drop it (unitsml-ts#2 render parity).
  const checked = { symbols: 0 };
  for (const dim of Unitsdb.dimensions) {
    for (const value of Object.values(dim)) {
      if (value === null || typeof value !== "object") continue;
      for (const symbol of ((value as { symbols?: UnitSymbol[] }).symbols ?? [])) {
        if (symbol.id === undefined) continue;
        assert.match(symbol.mathml ?? "", /^<mi\b/, `${symbol.id}: missing mathml`);
        checked.symbols += 1;
      }
    }
  }
  assert.ok(checked.symbols > 0, "no dimension symbols found");
});

test("a symbol resolves to the unit in force, never a historic realization", () => {
  const nist = (unit: typeof Unitsdb.units[number] | undefined) =>
    unit?.identifiers?.find((identifier) => identifier.type === "nist")?.id;

  assert.equal(Unitsdb.findUnitBySymbolId("m")?.short, "meter");
  assert.equal(nist(Unitsdb.findUnitBySymbolId("m")), "NISTu1");
  assert.equal(Unitsdb.findUnitByName("m")?.short, "meter");
  for (const short of ["meter_1889", "meter_1983", "kelvin_1967"]) {
    assert.equal(Unitsdb.units.find((unit) => unit.short === short)?.status, "historic");
  }
});

test("unit systems are bundled and resolve by identifier or short name", () => {
  assert.equal(Unitsdb.unitSystems.length, 8);
  const siBase = Unitsdb.findUnitSystemById("SI_base");
  assert.ok(siBase);
  assert.equal(siBase.short, "si-base");
  assert.equal(siBase.acceptable, true);
  assert.equal(unitEnName(siBase as never), "SI base units");
  assert.ok(siBase.identifiers?.some((i) => i.type === "nist" && i.id === "SI_base"));
  assert.ok(siBase.identifiers?.some((i) => i.type === "unitsml" && i.id === "us:si-base"));
  assert.ok(
    siBase.references?.some(
      (r) => r.authority === "qudt" && r.uri === "http://qudt.org/vocab/sou/SI",
    ),
  );
  assert.equal(Unitsdb.findUnitSystemById("us:si-base"), siBase);
  assert.equal(Unitsdb.findUnitSystemById("si-base"), siBase);
  assert.equal(Unitsdb.findUnitSystemById("no-such-system"), undefined);
  const iso4217 = Unitsdb.findUnitSystemById("us:iso-4217");
  assert.equal(iso4217?.short, "iso-4217");
  assert.equal(iso4217?.acceptable, false);
  assert.equal(Unitsdb.findUnitSystemById("iso-4217"), iso4217);
  assert.equal(Unitsdb.findUnitSystemById("non-SI_not_acceptable")?.acceptable, false);
});

test("every unit and currency unit_system_reference resolves", () => {
  for (const unit of Unitsdb.units) {
    const refs = unit.unit_system_reference ?? [];
    assert.ok(refs.length > 0, `unit ${unitNistId(unit)} has no unit_system_reference`);
    assert.equal(
      Unitsdb.unitSystemsFor(unit).length,
      refs.length,
      `unresolved unit system for ${unitNistId(unit)}`,
    );
  }
  for (const currency of Unitsdb.currencies) {
    const refs = currency.unit_system_reference ?? [];
    assert.ok(refs.length > 0, `currency ${unitEnName(currency as never)} has no unit_system_reference`);
    assert.equal(Unitsdb.unitSystemsFor(currency).length, refs.length);
  }
  assert.deepEqual(
    Unitsdb.unitSystemsFor(Unitsdb.findUnitBySymbolId("m")!).map((s) => s.short),
    ["si-base"],
  );
  assert.deepEqual(
    Unitsdb.unitSystemsFor(Unitsdb.findUnitBySymbolId("rem")!).map((s) => s.short),
    ["nonsi-nist-acceptable", "nonsi-unacceptable"],
  );
  assert.deepEqual(
    Unitsdb.unitSystemsFor(Unitsdb.findCurrencyByCode("EUR")!).map((s) => s.short),
    ["iso-4217"],
  );
});
