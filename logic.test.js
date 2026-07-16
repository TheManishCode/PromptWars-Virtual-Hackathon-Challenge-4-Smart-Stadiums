"use strict";

/* ============================================================
   StadiumSense AI — zero-dependency test suite
   Run with: node logic.test.js
   Uses only Node's built-in node:assert/strict.
   ============================================================ */

const assert = require("node:assert/strict");
const {
  STADIUM_KB,
  ZONES,
  occupancyStatus,
  classifyIncidentFallback,
  sanitizeUserText,
  isValidZoneId,
  isValidVolunteerId,
  parseLanguageList,
  detectCluster,
  answerFromKBFallback,
  ROUTE_NODES,
  ROUTE_EDGES,
  edgeCrowdFraction,
  edgeCost,
  findRoute,
  describeRoute,
  estimateConcessionWaitMinutes,
  predictTransportRisk,
  draftEvacuationPlan
} = require("./logic.js");

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log("PASS  " + name);
  } catch (err) {
    failed++;
    console.log("FAIL  " + name);
    console.log("      " + (err && err.message ? err.message : String(err)));
  }
}

/* ---------------- occupancyStatus ---------------- */

test("occupancyStatus: 90 is critical / At capacity", function () {
  assert.deepEqual(occupancyStatus(90), { level: "critical", label: "At capacity" });
});

test("occupancyStatus: boundary 85 is critical", function () {
  assert.equal(occupancyStatus(85).level, "critical");
});

test("occupancyStatus: boundary 65 is elevated / Filling up", function () {
  assert.deepEqual(occupancyStatus(65), { level: "elevated", label: "Filling up" });
});

test("occupancyStatus: boundary 30 is normal / Moderate", function () {
  assert.deepEqual(occupancyStatus(30), { level: "normal", label: "Moderate" });
});

test("occupancyStatus: 29 is low / Light", function () {
  assert.deepEqual(occupancyStatus(29), { level: "low", label: "Light" });
});

test("occupancyStatus: clamps 150 down to 100 (critical)", function () {
  assert.equal(occupancyStatus(150).level, "critical");
});

test("occupancyStatus: clamps -20 up to 0 (low) — edge case", function () {
  assert.equal(occupancyStatus(-20).level, "low");
});

test("occupancyStatus: throws TypeError on string input — edge case", function () {
  assert.throws(function () { occupancyStatus("80"); }, TypeError);
});

test("occupancyStatus: throws TypeError on NaN — edge case", function () {
  assert.throws(function () { occupancyStatus(NaN); }, TypeError);
});

/* ---------------- classifyIncidentFallback ---------------- */

test("classifyIncidentFallback: unconscious person is critical / safety", function () {
  const r = classifyIncidentFallback("A fan is unconscious near the kiosk");
  assert.equal(r.severity, "critical");
  assert.equal(r.category, "safety");
});

test("classifyIncidentFallback: smoke report is high / safety", function () {
  const r = classifyIncidentFallback("Smoke coming from a food stall");
  assert.equal(r.severity, "high");
  assert.equal(r.category, "safety");
});

test("classifyIncidentFallback: long queue is medium / operations", function () {
  const r = classifyIncidentFallback("Very long queue building at the turnstiles");
  assert.equal(r.severity, "medium");
  assert.equal(r.category, "operations");
});

test("classifyIncidentFallback: unmatched text is low / general", function () {
  const r = classifyIncidentFallback("Fan asking where to buy a scarf");
  assert.equal(r.severity, "low");
  assert.equal(r.category, "general");
});

test("classifyIncidentFallback: critical keyword outranks medium keyword", function () {
  const r = classifyIncidentFallback("Spill near a small fire by the stand");
  assert.equal(r.severity, "critical");
});

test("classifyIncidentFallback: empty string is unknown / unclassified — edge case", function () {
  const r = classifyIncidentFallback("");
  assert.equal(r.severity, "unknown");
  assert.equal(r.category, "unclassified");
});

test("classifyIncidentFallback: whitespace-only is unknown / unclassified — edge case", function () {
  assert.equal(classifyIncidentFallback("   ").severity, "unknown");
});

test("classifyIncidentFallback: non-string input is unknown / unclassified — edge case", function () {
  assert.equal(classifyIncidentFallback(null).severity, "unknown");
});

test("classifyIncidentFallback: every branch includes an offline rationale", function () {
  ["", "fire", "smoke", "spill", "hello"].forEach(function (t) {
    const r = classifyIncidentFallback(t);
    assert.equal(typeof r.rationale, "string");
    assert.ok(r.rationale.toLowerCase().includes("offline") || r.rationale.toLowerCase().includes("ai was unavailable"));
  });
});

/* ---------------- sanitizeUserText ---------------- */

test("sanitizeUserText: strips angle brackets", function () {
  assert.equal(sanitizeUserText("<script>alert(1)</script>hello"), "scriptalert(1)/scripthello");
});

test("sanitizeUserText: strips control characters", function () {
  const ctrl = "abc" + String.fromCharCode(0) + String.fromCharCode(7) + String.fromCharCode(127) + "def";
  assert.equal(sanitizeUserText(ctrl), "abcdef");
});

test("sanitizeUserText: truncates to maxLength", function () {
  assert.equal(sanitizeUserText("abcdefghij", 4), "abcd");
});

test("sanitizeUserText: default maxLength is 500", function () {
  const long = "x".repeat(600);
  assert.equal(sanitizeUserText(long).length, 500);
});

test("sanitizeUserText: trims surrounding whitespace", function () {
  assert.equal(sanitizeUserText("   hi there   "), "hi there");
});

test("sanitizeUserText: non-string input returns empty string — edge case", function () {
  assert.equal(sanitizeUserText(null), "");
  assert.equal(sanitizeUserText(42), "");
  assert.equal(sanitizeUserText(undefined), "");
});

/* ---------------- isValidZoneId ---------------- */

test("isValidZoneId: known id in list is valid", function () {
  const ids = ZONES.map(function (z) { return z.id; });
  assert.equal(isValidZoneId("gate-c", ids), true);
});

test("isValidZoneId: unknown id is invalid", function () {
  const ids = ZONES.map(function (z) { return z.id; });
  assert.equal(isValidZoneId("gate-z", ids), false);
});

test("isValidZoneId: non-array allowlist is invalid — edge case", function () {
  assert.equal(isValidZoneId("gate-a", null), false);
  assert.equal(isValidZoneId("gate-a", "gate-a"), false);
});

test("isValidZoneId: empty allowlist is invalid — edge case", function () {
  assert.equal(isValidZoneId("gate-a", []), false);
});

/* ---------------- isValidVolunteerId ---------------- */

test("isValidVolunteerId: accepts a well-formed badge id", function () {
  assert.equal(isValidVolunteerId("V-1042"), true);
});

test("isValidVolunteerId: accepts a multi-letter prefix and is case-insensitive", function () {
  assert.equal(isValidVolunteerId("vol-204"), true);
});

test("isValidVolunteerId: trims surrounding whitespace before matching", function () {
  assert.equal(isValidVolunteerId("  V-1042  "), true);
});

test("isValidVolunteerId: rejects a missing dash", function () {
  assert.equal(isValidVolunteerId("V1042"), false);
});

test("isValidVolunteerId: rejects a single digit — too short", function () {
  assert.equal(isValidVolunteerId("V-4"), false);
});

test("isValidVolunteerId: rejects a 5-letter prefix — too long", function () {
  assert.equal(isValidVolunteerId("VOLUN-1042"), false);
});

test("isValidVolunteerId: rejects empty string — edge case", function () {
  assert.equal(isValidVolunteerId(""), false);
});

test("isValidVolunteerId: rejects non-string input — edge case", function () {
  assert.equal(isValidVolunteerId(null), false);
  assert.equal(isValidVolunteerId(1042), false);
});

/* ---------------- parseLanguageList ---------------- */

test("parseLanguageList: splits and trims a comma-separated list", function () {
  assert.deepEqual(parseLanguageList("Hindi,  Spanish ,English"), ["Hindi", "Spanish", "English"]);
});

test("parseLanguageList: de-duplicates case-insensitively, keeping first casing", function () {
  assert.deepEqual(parseLanguageList("Hindi, hindi, HINDI, Spanish"), ["Hindi", "Spanish"]);
});

test("parseLanguageList: drops empty entries from stray commas", function () {
  assert.deepEqual(parseLanguageList("Hindi,, ,Spanish"), ["Hindi", "Spanish"]);
});

test("parseLanguageList: caps output at 8 entries — edge case", function () {
  const raw = "a,b,c,d,e,f,g,h,i,j";
  assert.equal(parseLanguageList(raw).length, 8);
});

test("parseLanguageList: empty string returns an empty array — edge case", function () {
  assert.deepEqual(parseLanguageList(""), []);
});

test("parseLanguageList: non-string input returns an empty array — edge case", function () {
  assert.deepEqual(parseLanguageList(null), []);
  assert.deepEqual(parseLanguageList(undefined), []);
});

/* ---------------- detectCluster ---------------- */

const NOW = 1750000000000;

test("detectCluster: two recent incidents in the same zone triggers", function () {
  const incidents = [
    { zoneId: "gate-c", timestampMs: NOW - 60000 },
    { zoneId: "gate-c", timestampMs: NOW - 120000 }
  ];
  assert.equal(detectCluster(incidents, "gate-c", NOW), true);
});

test("detectCluster: one incident is below the default threshold", function () {
  const incidents = [{ zoneId: "gate-c", timestampMs: NOW - 60000 }];
  assert.equal(detectCluster(incidents, "gate-c", NOW), false);
});

test("detectCluster: incidents outside the 10-minute window are ignored", function () {
  const incidents = [
    { zoneId: "gate-c", timestampMs: NOW - 60000 },
    { zoneId: "gate-c", timestampMs: NOW - 11 * 60000 }
  ];
  assert.equal(detectCluster(incidents, "gate-c", NOW), false);
});

test("detectCluster: boundary — incident exactly at the window edge counts", function () {
  const incidents = [
    { zoneId: "gate-c", timestampMs: NOW - 10 * 60000 },
    { zoneId: "gate-c", timestampMs: NOW }
  ];
  assert.equal(detectCluster(incidents, "gate-c", NOW), true);
});

test("detectCluster: incidents in a different zone do not count", function () {
  const incidents = [
    { zoneId: "gate-a", timestampMs: NOW - 60000 },
    { zoneId: "gate-b", timestampMs: NOW - 60000 }
  ];
  assert.equal(detectCluster(incidents, "gate-c", NOW), false);
});

test("detectCluster: future-dated incidents (negative age) do not count", function () {
  const incidents = [
    { zoneId: "gate-c", timestampMs: NOW + 60000 },
    { zoneId: "gate-c", timestampMs: NOW - 60000 }
  ];
  assert.equal(detectCluster(incidents, "gate-c", NOW), false);
});

test("detectCluster: non-array incidents returns false — edge case", function () {
  assert.equal(detectCluster(null, "gate-c", NOW), false);
  assert.equal(detectCluster("nope", "gate-c", NOW), false);
});

test("detectCluster: empty array returns false — edge case", function () {
  assert.equal(detectCluster([], "gate-c", NOW), false);
});

test("detectCluster: custom window and threshold are respected", function () {
  const incidents = [
    { zoneId: "gate-c", timestampMs: NOW - 60000 },
    { zoneId: "gate-c", timestampMs: NOW - 120000 },
    { zoneId: "gate-c", timestampMs: NOW - 180000 }
  ];
  assert.equal(detectCluster(incidents, "gate-c", NOW, 10, 3), true);
  assert.equal(detectCluster(incidents, "gate-c", NOW, 1, 2), false);
});

/* ---------------- answerFromKBFallback ---------------- */

test("answerFromKBFallback: wheelchair query routes to accessibility", function () {
  assert.equal(answerFromKBFallback("Where is wheelchair seating?", STADIUM_KB), STADIUM_KB.accessibility);
});

test("answerFromKBFallback: shuttle query routes to transport", function () {
  const r = answerFromKBFallback("When is the next shuttle downtown?", STADIUM_KB);
  assert.ok(r.includes(STADIUM_KB.transport.shuttle));
  assert.ok(r.includes(STADIUM_KB.transport.metro));
  assert.ok(r.includes(STADIUM_KB.transport.rideshare));
});

test("answerFromKBFallback: sustainability query routes to sustainability list", function () {
  const r = answerFromKBFallback("Any recycle tips?", STADIUM_KB);
  assert.ok(r.includes("Reusable cup program"));
});

test("answerFromKBFallback: water query routes to amenities", function () {
  assert.equal(answerFromKBFallback("Where can I refill water?", STADIUM_KB), STADIUM_KB.amenities);
});

test("answerFromKBFallback: gate query lists the gates", function () {
  const r = answerFromKBFallback("Which gate should I use?", STADIUM_KB);
  assert.ok(r.includes("Gate A"));
  assert.ok(r.includes("Gate D"));
  assert.ok(r.includes("North plaza"));
});

test("answerFromKBFallback: unmatched query falls back to amenities-based answer", function () {
  const r = answerFromKBFallback("Tell me a joke", STADIUM_KB);
  assert.ok(r.includes(STADIUM_KB.amenities));
  assert.ok(r.toLowerCase().includes("not certain"));
});

test("answerFromKBFallback: non-string query returns generic ask-staff message — edge case", function () {
  const r = answerFromKBFallback(null, STADIUM_KB);
  assert.ok(r.toLowerCase().includes("ask a member of staff"));
});

test("answerFromKBFallback: missing kb returns generic ask-staff message — edge case", function () {
  const r = answerFromKBFallback("Where is Gate A?", null);
  assert.ok(r.toLowerCase().includes("ask a member of staff"));
});

test("answerFromKBFallback: non-English language returns a localized answer, not the English KB text", function () {
  const r = answerFromKBFallback("Where is wheelchair seating?", STADIUM_KB, "Spanish");
  assert.notEqual(r, STADIUM_KB.accessibility);
  assert.ok(r.includes("sillas de ruedas"));
});

test("answerFromKBFallback: every supported language has a translation for every category", function () {
  const { FALLBACK_I18N, LANG_CODES } = require("./logic.js");
  const categories = ["generic", "accessibility", "transport", "sustainability", "amenities", "gates", "notCertain"];
  Object.keys(LANG_CODES).filter(function (lang) { return lang !== "English"; }).forEach(function (lang) {
    assert.ok(FALLBACK_I18N[lang], "missing FALLBACK_I18N entry for " + lang);
    categories.forEach(function (cat) {
      assert.ok(FALLBACK_I18N[lang][cat], lang + " is missing category " + cat);
    });
  });
});

test("answerFromKBFallback: unrecognized language falls back to English KB composition", function () {
  const r = answerFromKBFallback("Where is wheelchair seating?", STADIUM_KB, "Klingon");
  assert.equal(r, STADIUM_KB.accessibility);
});

/* ---------------- PAGE_I18N_STATIC ---------------- */

test("PAGE_I18N_STATIC: every non-English language has the exact same key set", function () {
  const { PAGE_I18N_STATIC, LANG_CODES } = require("./logic.js");
  const languages = Object.keys(LANG_CODES).filter(function (lang) { return lang !== "English"; });
  const referenceKeys = Object.keys(PAGE_I18N_STATIC[languages[0]]).sort();
  languages.forEach(function (lang) {
    assert.ok(PAGE_I18N_STATIC[lang], "missing PAGE_I18N_STATIC entry for " + lang);
    const keys = Object.keys(PAGE_I18N_STATIC[lang]).sort();
    assert.deepEqual(keys, referenceKeys, lang + " has a different key set than " + languages[0]);
  });
});

test("PAGE_I18N_STATIC: no entry is blank for any language", function () {
  const { PAGE_I18N_STATIC } = require("./logic.js");
  Object.keys(PAGE_I18N_STATIC).forEach(function (lang) {
    Object.entries(PAGE_I18N_STATIC[lang]).forEach(function (entry) {
      assert.ok(entry[1] && entry[1].trim(), lang + " has a blank translation for \"" + entry[0] + "\"");
    });
  });
});

/* ---------------- routing: edgeCrowdFraction / edgeCost ---------------- */

test("edgeCrowdFraction: averages endpoint occupancy scaled by crowdBias", function () {
  const edge = { from: "concourse-n", to: "section-130s", crowdBias: 0.5 };
  const f = edgeCrowdFraction(edge, { "concourse-n": 80, "section-130s": 40 });
  assert.equal(f, 0.3); // ((80+40)/2/100) * 0.5
});

test("edgeCrowdFraction: missing occupancy data treated as 0 — edge case", function () {
  const edge = { from: "gate-a", to: "concourse-n", crowdBias: 1 };
  assert.equal(edgeCrowdFraction(edge, {}), 0);
});

test("edgeCost: wheelchair mode returns Infinity for a stairs-only edge", function () {
  const stairsEdge = ROUTE_EDGES.find(function (e) { return e.id === "e-stairs-130"; });
  assert.equal(edgeCost(stairsEdge, "wheelchair", {}), Infinity);
});

test("edgeCost: fastest mode ignores crowd and equals raw distance", function () {
  const edge = { distance: 40, crowdBias: 1 };
  assert.equal(edgeCost(edge, "fastest", { a: 100 }), 40);
});

/* ---------------- routing: findRoute (A*) ---------------- */

test("findRoute: same start and end returns a trivial reachable route", function () {
  const r = findRoute("gate-a", "gate-a", "fastest", {});
  assert.equal(r.reachable, true);
  assert.deepEqual(r.path, ["gate-a"]);
  assert.equal(r.steps.length, 0);
});

test("findRoute: unknown zone id is not reachable — edge case", function () {
  const r = findRoute("gate-a", "not-a-zone", "fastest", {});
  assert.equal(r.reachable, false);
});

test("findRoute: fastest route from Gate A to Gate C is reachable with a positive distance", function () {
  const r = findRoute("gate-a", "gate-c", "fastest", {});
  assert.equal(r.reachable, true);
  assert.equal(r.path[0], "gate-a");
  assert.equal(r.path[r.path.length - 1], "gate-c");
  assert.ok(r.totalDistance > 0);
});

test("findRoute: wheelchair mode from Gate D is unreachable — Gate D is stairs-only per the venue KB", function () {
  const r = findRoute("gate-d", "section-100s", "wheelchair", {});
  assert.equal(r.reachable, false);
});

test("findRoute: wheelchair mode from Gate C to Sections 100s only uses wheelchair-accessible edges", function () {
  const r = findRoute("gate-c", "section-100s", "wheelchair", {});
  assert.equal(r.reachable, true);
  assert.ok(r.steps.every(function (s) { return s.wheelchair; }));
  assert.ok(r.steps.some(function (s) { return s.lift; }));
});

test("findRoute: least-crowded mode prefers the lift over a busier, shorter stairwell", function () {
  const heavyOccupancy = { "concourse-n": 95, "section-130s": 95 };
  const fastest = findRoute("concourse-n", "section-130s", "fastest", heavyOccupancy);
  const leastCrowded = findRoute("concourse-n", "section-130s", "crowd", heavyOccupancy);
  assert.ok(fastest.steps.some(function (s) { return s.stairs; }), "fastest should take the shorter stairs route");
  assert.ok(leastCrowded.steps.some(function (s) { return s.lift; }), "least-crowded should switch to the quieter lift route");
});

test("findRoute: family mode avoids the stairs edge in favour of the lift", function () {
  const r = findRoute("concourse-s", "section-100s", "family", {});
  assert.ok(r.steps.every(function (s) { return !s.stairs; }));
});

/* ---------------- routing: describeRoute ---------------- */

test("describeRoute: unreachable route returns a single not-found message", function () {
  const lines = describeRoute({ reachable: false });
  assert.equal(lines.length, 1);
  assert.ok(lines[0].toLowerCase().includes("no route"));
});

test("describeRoute: same-point route says the fan is already there", function () {
  const lines = describeRoute({ reachable: true, path: ["gate-a"], steps: [] });
  assert.ok(lines[0].includes("Gate A"));
});

test("describeRoute: multi-step route lists each step plus a total summary line", function () {
  const r = findRoute("gate-c", "section-100s", "wheelchair", {});
  const lines = describeRoute(r);
  assert.equal(lines.length, r.steps.length + 1);
  assert.ok(lines[lines.length - 1].startsWith("Total:"));
});

/* ---------------- estimateConcessionWaitMinutes (Vendor Intelligence Agent) ---------------- */

test("estimateConcessionWaitMinutes: low occupancy is a 2 minute wait", function () {
  assert.equal(estimateConcessionWaitMinutes(10), 2);
});

test("estimateConcessionWaitMinutes: normal occupancy is a 5 minute wait", function () {
  assert.equal(estimateConcessionWaitMinutes(40), 5);
});

test("estimateConcessionWaitMinutes: elevated occupancy is a 9 minute wait", function () {
  assert.equal(estimateConcessionWaitMinutes(70), 9);
});

test("estimateConcessionWaitMinutes: critical occupancy is a 15 minute wait", function () {
  assert.equal(estimateConcessionWaitMinutes(92), 15);
});

test("estimateConcessionWaitMinutes: clamps out-of-range occupancy the same way occupancyStatus does — edge case", function () {
  assert.equal(estimateConcessionWaitMinutes(150), 15);
});

/* ---------------- predictTransportRisk (Transportation Agent) ---------------- */

test("predictTransportRisk: short shuttle window plus heavy gate occupancy is critical", function () {
  const r = predictTransportRisk(3, 80);
  assert.equal(r.level, "critical");
});

test("predictTransportRisk: short shuttle window alone is elevated", function () {
  const r = predictTransportRisk(2, 20);
  assert.equal(r.level, "elevated");
});

test("predictTransportRisk: heavy occupancy alone is elevated", function () {
  const r = predictTransportRisk(15, 70);
  assert.equal(r.level, "elevated");
});

test("predictTransportRisk: long shuttle window and light occupancy is normal", function () {
  const r = predictTransportRisk(15, 20);
  assert.equal(r.level, "normal");
});

test("predictTransportRisk: missing/NaN inputs default to a safe non-throwing read — edge case", function () {
  const r = predictTransportRisk(undefined, NaN);
  assert.equal(r.level, "normal");
});

/* ---------------- draftEvacuationPlan (Emergency Coordinator) ---------------- */

test("draftEvacuationPlan: no critical zones returns a standing-by message", function () {
  const plan = draftEvacuationPlan({ "gate-a": 40, "gate-b": 30 }, [{ id: "gate-a", name: "Gate A" }, { id: "gate-b", name: "Gate B" }]);
  assert.equal(plan.criticalZones.length, 0);
  assert.ok(plan.lines[0].toLowerCase().includes("no zones"));
});

test("draftEvacuationPlan: a critical zone is routed toward the lowest-occupancy zone", function () {
  const plan = draftEvacuationPlan({ "gate-a": 92, "gate-b": 20 }, [{ id: "gate-a", name: "Gate A" }, { id: "gate-b", name: "Gate B" }]);
  assert.equal(plan.criticalZones.length, 1);
  assert.equal(plan.recommendedExit.id, "gate-b");
  assert.ok(plan.lines[0].includes("Gate B"));
});

test("draftEvacuationPlan: never marks itself as broadcast, only generated — a caller must gate any real broadcast", function () {
  const plan = draftEvacuationPlan({ "gate-a": 95 }, [{ id: "gate-a", name: "Gate A" }]);
  assert.equal(plan.generated, true);
  assert.equal(Object.prototype.hasOwnProperty.call(plan, "broadcast"), false);
});

test("draftEvacuationPlan: missing occupancy data returns not-enough-data rather than throwing — edge case", function () {
  const plan = draftEvacuationPlan(null, ZONES);
  assert.equal(plan.generated, false);
});

/* ---------------- summary ---------------- */

console.log("");
console.log(passed + " passed, " + failed + " failed, " + (passed + failed) + " total");
process.exit(failed > 0 ? 1 : 0);
