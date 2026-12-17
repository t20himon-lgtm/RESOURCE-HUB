// Rebuild subject-catalogue.csv and missing-subjects.csv from the bundled catalogue and official seed.
import { readFileSync, writeFileSync } from "node:fs";
const win = {};
new Function("window", readFileSync(new URL("../public/papacambridge-data.js", import.meta.url), "utf8"))(win);
const csv = readFileSync(new URL("../data/papers-seed.csv", import.meta.url), "utf8").replace(/^\uFEFF/, "");
const lines = csv.trim().split(/\r?\n/);
const head = lines.shift().split(",");
const ix = head.indexOf("syllabus_code");
const codes = new Set(lines.map(line => line.split(",")[ix]?.replace(/^"|"$/g, "")).filter(Boolean));
new Function("window", readFileSync(new URL("../public/cambridge-official-pages.js", import.meta.url), "utf8"))(win);
const direct = win.CAMBRIDGE_OFFICIAL_PAGES || {};
const dirs = { "AS & A Level": "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-advanced/cambridge-international-as-and-a-levels/subjects/", IGCSE: "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-upper-secondary/cambridge-igcse/subjects/", "O Level": "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-upper-secondary/cambridge-o-level/subjects/", "Pre-U": "https://www.cambridgeinternational.org/resource-centre/" };
const rows = [];
for (const level of win.PAPA.levels) for (const [subject, code, slug, noContent] of level.items) {
  for (const c of code.split(" & ")) rows.push({ qualification: level.label, subject, syllabus_code: c, papacambridge_slug: slug,
    papacambridge_directory_status: noContent ? "No content flagged by directory" : "Listing available; files not individually verified",
    present_in_official_seed_db: codes.has(c) ? "yes" : "no", official_subject_directory: dirs[level.label] || "https://www.cambridgeinternational.org/resource-centre/", official_specific_past_papers_page: direct[c] || "" });
}
const columns = Object.keys(rows[0]);
const q = x => `"${String(x ?? "").replace(/"/g, '""')}"`;
const out = list => [columns.map(q).join(","), ...list.map(r => columns.map(k => q(r[k])).join(","))].join("\n");
writeFileSync(new URL("../data/subject-catalogue.csv", import.meta.url), out(rows));
writeFileSync(new URL("../data/missing-subjects.csv", import.meta.url), out(rows.filter(r => r.present_in_official_seed_db === "no")));
console.log(`Wrote ${rows.length} catalogue rows; ${rows.filter(r => r.present_in_official_seed_db === "no").length} have no matching official paper seed record.`);
