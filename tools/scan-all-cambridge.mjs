// Scan every subject and session in the bundled CAIE catalogue.
// Metadata only: this does NOT download, store, or re-host PDF files.
// Run: node scan-all-cambridge.mjs
// Optional: DELAY_MS=1800 node scan-all-cambridge.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { PC, parsePage } from "../src/papa-parse.mjs";

const delayMs = Math.max(1200, Number(process.env.DELAY_MS || 1800));
const UA = { "user-agent": "LevelUpHub-Resource-Catalogue-Audit/1.0 (respectful metadata scan)" };
const win = {};
new Function("window", readFileSync(new URL("../public/papacambridge-data.js", import.meta.url), "utf8"))(win);
const subjects = win.PAPA.levels.flatMap(level => level.items.map(([name, codes, slug, noContent]) => ({
  level: level.label, name, codes: String(codes).split(" & "), slug, noContent: !!noContent
})));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
const csv = rows => rows.map(row => row.map(q).join(",")).join("\n") + "\n";

async function checkRobots() {
  const res = await fetch(`${PC}/robots.txt`, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Cannot verify robots.txt (HTTP ${res.status}); scan stopped conservatively.`);
  const lines = (await res.text()).split(/\r?\n/);
  let wildcard = false, disallow = [];
  for (const raw of lines) {
    const line = raw.split("#")[0].trim();
    if (!line || !line.includes(":")) continue;
    const [key, ...parts] = line.split(":");
    const value = parts.join(":").trim();
    if (key.trim().toLowerCase() === "user-agent") wildcard = value === "*";
    if (wildcard && key.trim().toLowerCase() === "disallow" && value) disallow.push(value);
  }
  const path = "/papers/caie/";
  if (disallow.some(rule => rule === "/" || path.startsWith(rule))) {
    throw new Error("robots.txt disallows /papers/caie/; no automated scan was performed.");
  }
}
async function getPage(slug) {
  await wait(delayMs);
  const res = await fetch(`${PC}/papers/caie/${encodeURIComponent(slug)}`, {
    headers: UA, redirect: "follow", signal: AbortSignal.timeout(25000)
  });
  if (res.status === 429 || res.status === 503) throw new Error(`HTTP ${res.status}; rate limit/service protection detected. Stop and retry later.`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parsePage(await res.text(), slug);
}
const subjectRows = [["qualification","subject","syllabus_code","slug","directory_flag","sessions_found","files_found","pdf_links_found","status","error"]];
const pdfRows = [["qualification","subject","syllabus_code","session","paper_title","filename","viewer_url","download_gateway_url","pdf_url","pdf_url_host"]];
let scannedSubjects = 0, scannedSessions = 0, totalFiles = 0, totalPdfs = 0, stop = false;
await checkRobots();
for (const subject of subjects) {
  if (stop) break;
  let sessionCount = 0, fileCount = 0, pdfCount = 0, status = "ok", error = "";
  try {
    const top = await getPage(subject.slug);
    sessionCount = top.sessions.length;
    for (const session of top.sessions) {
      if (stop) break;
      try {
        const page = await getPage(session.slug);
        scannedSessions++;
        fileCount += page.files.length;
        for (const file of page.files) {
          const gateway = file.download || "";
          let pdfUrl = "";
          try { if (gateway) pdfUrl = new URL(gateway).searchParams.get("files") || ""; } catch {}
          if (!pdfUrl && /\.pdf(?:$|[?#])/i.test(file.file || "")) pdfUrl = file.file;
          if (pdfUrl && /^https?:\/\//i.test(pdfUrl)) {
            pdfCount++; totalPdfs++;
            let host = ""; try { host = new URL(pdfUrl).hostname; } catch {}
            for (const code of subject.codes) pdfRows.push([
              subject.level, subject.name, code, session.label, file.title, file.file,
              file.viewer, gateway, pdfUrl, host
            ]);
          }
        }
      } catch (e) {
        status = "partial";
        error = [error, `${session.label}: ${e.message}`].filter(Boolean).join(" | ");
        if (/429|503|rate limit/i.test(e.message)) { stop = true; break; }
      }
    }
    if (!sessionCount) status = subject.noContent ? "directory says no content" : "no sessions found";
  } catch (e) {
    status = "failed"; error = e.message;
    if (/429|503|rate limit|robots/i.test(e.message)) stop = true;
  }
  scannedSubjects++; totalFiles += fileCount;
  for (const code of subject.codes) subjectRows.push([
    subject.level, subject.name, code, subject.slug,
    subject.noContent ? "no-content flag" : "listing entry",
    sessionCount, fileCount, pdfCount, status, error
  ]);
  console.log(`[${scannedSubjects}/${subjects.length}] ${subject.level} | ${subject.name} | ${subject.codes.join("/")}: ${sessionCount} sessions, ${pdfCount} PDF links, ${status}`);
  writeFileSync(new URL("../data/all-subject-scan.csv", import.meta.url), csv(subjectRows));
  writeFileSync(new URL("../data/all-pdf-links.csv", import.meta.url), csv(pdfRows));
}
const summary = [
  `Subjects scanned: ${scannedSubjects}/${subjects.length}`,
  `Session pages scanned: ${scannedSessions}`,
  `Files listed: ${totalFiles}`,
  `PDF links discovered: ${totalPdfs}`,
  `Stopped early: ${stop}`,
  `Delay per page: ${delayMs} ms`,
  `PDF files downloaded: 0 (metadata-only scan)`
].join("\n") + "\n";
writeFileSync(new URL("../data/ALL-SUBJECT-SCAN-SUMMARY.txt", import.meta.url), summary);
console.log(summary);
