// Lists what PapaCambridge shows for each subject and session, and flags gaps.
// Usage: node tools/check-cambridge.mjs 9618        (one syllabus code)
//        node tools/check-cambridge.mjs alevel      (alevel | igcse | olevel)
import { readFileSync, writeFileSync } from "node:fs";
import { PC, parsePage } from "../papa-parse.mjs";

const window = {};
new Function("window", readFileSync(new URL("../papacambridge-data.js", import.meta.url), "utf8"))(window);
const arg = process.argv[2];
if (!arg) { console.log("Give a syllabus code or a level: alevel, igcse, olevel"); process.exit(1); }
const subjects = window.PAPA.levels.flatMap(l => l.items
  .filter(i => !i[3] && (l.id === arg || i[1].split(" & ").includes(arg)))
  .map(([name, code, slug]) => ({ level: l.id, name, code, slug })));
if (!subjects.length) { console.log("No subject matches " + arg); process.exit(1); }

async function get(slug) {
  await new Promise(r => setTimeout(r, 2000)); // go slowly
  const r = await fetch(`${PC}/papers/caie/${slug}`);
  if (!r.ok) throw new Error("HTTP " + r.status);
  return parsePage(await r.text(), slug);
}
const q = v => `"${String(v).replace(/"/g, '""')}"`;
const rows = [["level", "code", "subject", "session", "question_papers", "mark_schemes", "other", "status"]];
const save = () => writeFileSync(`coverage-${arg}.csv`, rows.map(r => r.map(q).join(",")).join("\n"));
for (const s of subjects) {
  try {
    const top = await get(s.slug);
    if (!top.sessions.length) rows.push([s.level, s.code, s.name, "", 0, 0, 0, "NO SESSIONS FOUND"]);
    for (const ses of top.sessions) {
      try {
        const { files } = await get(ses.slug);
        const has = re => files.filter(f => re.test(f.file + " " + f.title)).length;
        const qp = has(/_qp[_.]|question paper/i), ms = has(/_ms[_.]|mark scheme/i);
        rows.push([s.level, s.code, s.name, ses.label, qp, ms, files.length - qp - ms,
          !files.length ? "EMPTY" : qp !== ms ? "CHECK: QP and MS counts differ" : "ok"]);
      } catch (e) { rows.push([s.level, s.code, s.name, ses.label, "", "", "", "FAILED " + e.message]); }
    }
  } catch (e) { rows.push([s.level, s.code, s.name, "", "", "", "", "FAILED " + e.message]); }
  save(); console.log(`${s.code} ${s.name} done`);
}
