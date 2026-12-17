// Usage: node coverage.mjs 9618        (one or more syllabus codes)
// Writes coverage-<codes>.csv: how many papers PapaCambridge lists per session. Stores no PDFs.
import { writeFileSync, readFileSync } from "node:fs";
import { PC, parsePage } from "../src/papa-parse.mjs";

const codes = process.argv.slice(2);
if (!codes.length) { console.error("Give at least one syllabus code, e.g. 9618"); process.exit(1); }
const win = {};
new Function("window", readFileSync(new URL("../public/papacambridge-data.js", import.meta.url), "utf8"))(win);
const UA = { "user-agent": "LevelUpHub-coverage/1.0" };
const wait = () => new Promise(r => setTimeout(r, 2000));

const robots = await fetch(PC + "/robots.txt", { headers: UA }).then(r => r.ok ? r.text() : "");
let mine = false;
for (const line of robots.split("\n")) {
  const [k, ...v] = line.split(":"), key = k.trim().toLowerCase(), val = v.join(":").trim();
  if (key === "user-agent") mine = val === "*";
  else if (mine && key === "disallow" && val && "/papers/caie/".startsWith(val)) {
    console.error("robots.txt does not allow this scan."); process.exit(1);
  }
}

async function page(slug) {
  await wait();
  const r = await fetch(`${PC}/papers/caie/${slug}`, { headers: UA });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return parsePage(await r.text(), slug);
}

const rows = [["level", "code", "subject", "session", "files", "question_papers", "mark_schemes", "status"]];
const found = new Set();
for (const level of win.PAPA.levels) for (const [name, code, slug, none] of level.items) {
  const hit = code.split(" & ").find(c => codes.includes(c));
  if (!hit || none) continue;
  found.add(hit);
  console.log(level.label, name, code);
  try {
    for (const s of (await page(slug)).sessions) {
      try {
        const f = (await page(s.slug)).files;
        const n = re => f.filter(x => re.test(x.file + " " + x.title)).length;
        const qp = n(/_qp[_.]|question paper/i), ms = n(/_ms[_.]|mark scheme/i);
        rows.push([level.label, code, name, s.label, f.length, qp, ms, !f.length ? "EMPTY" : qp !== ms ? "CHECK" : "ok"]);
      } catch (e) { rows.push([level.label, code, name, s.label, "", "", "", "FAILED " + e.message]); }
    }
  } catch (e) { rows.push([level.label, code, name, "", "", "", "", "FAILED " + e.message]); }
}
const out = `coverage-${codes.join("-")}.csv`;
writeFileSync(new URL(`../data/${out}`, import.meta.url), rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n"));
console.log(`Wrote ${out}: ${rows.length - 1} rows. Codes not found: ${codes.filter(c => !found.has(c)).join(", ") || "none"}`);
