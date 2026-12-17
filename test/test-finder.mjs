// Tests the pure parsing helpers of the Cambridge finder (including specimen papers) without a browser.
// Run: node test/test-finder.mjs
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const el = () => ({ innerHTML: "", value: "", style: {}, addEventListener() {}, focus() {}, querySelector: () => null });
const root = el();
const ctx = {
  document: { querySelector: s => (s === "#papaDir" ? root : el()) },
  localStorage: { getItem: () => null, setItem() {} },
  matchMedia: () => ({ matches: true }),
  fetch: () => Promise.resolve({ json: () => Promise.resolve({}) }),
  console
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync("public/papacambridge-data.js", "utf8"), ctx);
vm.runInContext(readFileSync("public/papacambridge.js", "utf8"), ctx);
const F = ctx.PapaFinder;
const plain = v => JSON.parse(JSON.stringify(v));   // arrays made inside the vm sandbox have another prototype
assert.ok(F, "PapaFinder should be exported");
assert.equal(typeof F.search, "function", "PapaFinder.search is used by the Overview subject shortcuts");

// --- file types: specimen papers and specimen mark schemes are told apart
assert.equal(F.typeOf({ title: "9709 Specimen Paper 1", file: "9709_y20_sp_1.pdf" }), "sp");
assert.equal(F.typeOf({ title: "9709 Specimen Mark Scheme 1", file: "9709_y20_sm_1.pdf" }), "sm");
assert.equal(F.typeOf({ title: "", file: "9709_y23_sm_2.pdf" }), "sm");
assert.equal(F.typeOf({ title: "", file: "9709_y23_sp_2.pdf" }), "sp");
assert.equal(F.typeOf({ title: "", file: "9709_s24_qp_12.pdf" }), "qp");
assert.equal(F.typeOf({ title: "", file: "9709_s24_ms_12.pdf" }), "ms");
assert.equal(F.variantOf({ title: "", file: "9709_y20_sp_1.pdf" }), "1");

// --- sessions: specimen sets leave the exam-series list and get their own group
const list = F.sessionList({ sessions: [
  { label: "2024 May-June", slug: "x-2024-may-june" },
  { label: "2023 Oct-Nov", slug: "x-2023-oct-nov" },
  { label: "2022 Specimen Papers", slug: "x-2022-specimen-papers" },
  { label: "2020 Specimen", slug: "x-2020-specimen" },
  { label: "Syllabus", slug: "x-syllabus" }
] });
const g = F.groupSessions(list);
assert.deepEqual(plain(g.specimen.map(s => s.year)), [2022, 2020], "specimen sets are newest first");
assert.deepEqual(plain(g.years.map(y => y.year)), [2024, 2023], "specimen years do not appear as exam years");
assert.deepEqual(plain(g.other.map(s => s.label)), ["Syllabus"]);
assert.equal(g.flat.some(s => s.specimen), false, "previous/next navigation skips specimen sets");

// --- files: a specimen paper and its mark scheme share one paper row
const files = F.groupFiles([
  { title: "Specimen Paper 1", file: "9709_y20_sp_1.pdf", viewer: "https://pastpapers.papacambridge.com/viewer/caie/a", download: "" },
  { title: "Specimen Mark Scheme 1", file: "9709_y20_sm_1.pdf", viewer: "https://pastpapers.papacambridge.com/viewer/caie/b", download: "" }
]);
assert.equal(files.rows.length, 1);
assert.deepEqual(plain(Object.keys(files.rows[0][1]).sort()), ["sm", "sp"]);

console.log("Finder tests passed (specimen papers, mark schemes and grouping).");
