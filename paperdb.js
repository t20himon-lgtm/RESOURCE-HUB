(() => {
  const $ = s => document.querySelector(s);
  const PAGE = 50;
  const DOC = { question_paper: "Question paper", mark_scheme: "Mark scheme", examiner_report: "Examiner report",
    insert: "Insert", grade_thresholds: "Grade thresholds", specimen: "Specimen", answer_booklet: "Printed answer booklet", other: "Other" };
  const LEVELS = ["IGCSE", "O Level", "AS Level", "A Level", "IB Diploma", "AP"];
  const SESSIONS = ["Feb/Mar", "May/Jun", "Oct/Nov", "Specimen", "Other"];
  const boardName = id => (boards.find(b => b.id === id) || {}).name || id;
  let offset = 0, reqId = 0, admin = false, timer;

  // ---- fill selects
  $("#pdbBoard").innerHTML += boards.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join("");
  $("#pfBoard").innerHTML = boards.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join("");
  $("#pdbSubject").innerHTML += subjects.map(x => `<option>${esc(x)}</option>`).join("");
  const thisYear = new Date().getFullYear();
  for (let y = thisYear; y >= 1990; y--) $("#pdbYear").innerHTML += `<option>${y}</option>`;

  // Official-source rule (the database enforces the same thing).
  const HOSTS = { caie: ["cambridgeinternational.org"], edexcel: ["pearson.com"], oxfordaqa: ["oxfordaqa.com"], ib: ["ibo.org"],
    ap: ["collegeboard.org"], uk: ["aqa.org.uk", "ocr.org.uk", "wjec.co.uk", "ccea.org.uk"] };
  const isOfficial = (board, url) => { try { const u = new URL(url); return u.protocol === "https:" &&
    (HOSTS[board] || []).some(h => u.hostname === h || u.hostname.endsWith("." + h)); } catch { return false; } };
  window.levelupIsOfficial = isOfficial;
  const say = t => { $("#pdbMsg").textContent = t; };
  const db = () => window.levelupDb || null;

  // ---- search
  async function load(reset) {
    const client = db(), list = $("#pdbList"), count = $("#pdbCount"), more = $("#pdbMore");
    if (!client) {
      count.textContent = "Paper database not connected yet.";
      list.innerHTML = `<div class="empty">Add your Supabase URL and key (see SUPABASE_SETUP.md) to enable searching individual papers. The official portals below still work.</div>`;
      more.hidden = true; return;
    }
    if (reset) { offset = 0; list.innerHTML = ""; }
    const id = ++reqId;
    let q = client.from("papers").select("*", { count: "exact" })
      .order("year", { ascending: false }).order("title").range(offset, offset + PAGE - 1);
    const f = { board: "#pdbBoard", qualification: "#pdbLevel", subject: "#pdbSubject", session: "#pdbSession", doc_type: "#pdbType" };
    for (const [col, sel] of Object.entries(f)) if ($(sel).value) q = q.eq(col, $(sel).value);
    if ($("#pdbYear").value) q = q.eq("year", +$("#pdbYear").value);
    const term = $("#pdbSearch").value.replace(/[%,()*\\_]/g, " ").trim();
    if (term) q = q.or(`title.ilike.%${term}%,subject.ilike.%${term}%,syllabus_code.ilike.%${term}%`);
    const { data, error, count: total } = await q;
    if (id !== reqId) return;               // a newer search replaced this one
    if (error) { count.textContent = "Couldn't load papers."; list.innerHTML = `<div class="empty">${esc(error.message)}</div>`; more.hidden = true; return; }
    if (reset && !data.length) {
      list.innerHTML = `<div class="empty">No papers match yet. The library grows as admins add papers; try the official portals below.</div>`;
    } else {
      list.insertAdjacentHTML("beforeend", data.map(row).join(""));
    }
    offset += data.length;
    count.textContent = `${total ?? offset} paper${(total ?? offset) === 1 ? "" : "s"} found`;
    more.hidden = offset >= (total ?? 0);
  }

  function row(p) {
    const url = safeUrl(p.url);
    const meta = [boardName(p.board), p.qualification, p.syllabus_code, p.year, p.session, p.paper_code ? "Paper " + p.paper_code : ""]
      .filter(Boolean).map(esc).join(" · ");
    return `<div class="pdb-row"><div class="pdb-info"><b>${esc(p.title)}</b><small>${meta}</small></div>
      <span class="pdb-type">${esc(DOC[p.doc_type] || p.doc_type)}</span><span class="pdb-ok" title="Link is on the exam board's own website">✓ Official</span>
      ${url ? `<a class="paper-pdf" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open ↗</a>` : ""}</div>`;
  }

  const refresh = () => { clearTimeout(timer); timer = setTimeout(() => load(true), 250); };
  ["pdbSearch"].forEach(i => $("#" + i).addEventListener("input", refresh));
  ["pdbBoard", "pdbLevel", "pdbSubject", "pdbYear", "pdbSession", "pdbType"].forEach(i => $("#" + i).addEventListener("change", refresh));
  $("#pdbClear").onclick = () => { $("#pdbSearch").value = ""; ["pdbBoard", "pdbLevel", "pdbSubject", "pdbYear", "pdbSession", "pdbType"].forEach(i => $("#" + i).value = ""); load(true); };
  $("#pdbMore").onclick = () => load(false);

  // ---- admin detection (UI only; the database enforces the real rule)
  async function checkAdmin(user) {
    admin = false;
    if (user && db()) {
      const { data } = await db().from("profiles").select("role").eq("id", user.id).maybeSingle();
      admin = data?.role === "admin";
    }
    $("#pdbAdmin").hidden = !admin;
    if (db()) load(true);
  }
  window.addEventListener("levelup-auth", e => checkAdmin(e.detail.user));

  // ---- validation + insert (shared by form and CSV)
  function clean(r) {
    const o = {
      board: (r.board || "").trim().toLowerCase(), qualification: (r.qualification || "").trim(),
      subject: (r.subject || "").trim(), syllabus_code: (r.syllabus_code || "").trim() || null,
      year: parseInt(r.year, 10), session: (r.session || "").trim(), paper_code: (r.paper_code || "").trim() || null,
      doc_type: (r.doc_type || "").trim().toLowerCase(), title: (r.title || "").trim(),
      url: safeUrl((r.url || "").trim()), notes: (r.notes || "").trim() || null
    };
    if (!boards.some(b => b.id === o.board)) return "unknown board";
    if (!LEVELS.includes(o.qualification)) return "unknown qualification";
    if (o.subject.length < 2) return "missing subject";
    if (!(o.year >= 1980 && o.year <= 2100)) return "bad year";
    if (!SESSIONS.includes(o.session)) return "bad session";
    if (!DOC[o.doc_type]) return "bad doc_type";
    if (o.title.length < 3) return "title too short";
    if (!o.url) return "url must start with http(s)://";
    if (!isOfficial(o.board, o.url)) return "not on the board's official website (only official links are accepted)";
    return o;
  }

  async function insertRows(rows) {
    const { data: { user } } = await db().auth.getUser();
    if (!user) throw new Error("Your session has expired. Sign in again.");
    let added = 0;
    for (let i = 0; i < rows.length; i += 200) {
      const batch = rows.slice(i, i + 200).map(r => ({ ...r, created_by: user.id }));
      const { data, error } = await db().from("papers").upsert(batch, { onConflict: "url", ignoreDuplicates: true }).select("id");
      if (error) throw error;
      added += data.length;
    }
    return added;
  }

  $("#pdbForm").onsubmit = async e => {
    e.preventDefault();
    const r = clean({ board: $("#pfBoard").value, qualification: $("#pfLevel").value, subject: $("#pfSubject").value,
      syllabus_code: $("#pfCode").value, year: $("#pfYear").value, session: $("#pfSession").value, paper_code: $("#pfPaper").value,
      doc_type: $("#pfType").value, title: $("#pfTitle").value, url: $("#pfUrl").value });
    if (typeof r === "string") return say("Fix: " + r);
    try { const n = await insertRows([r]); say(n ? "Paper added." : "That link is already in the database."); if (n) { e.target.reset(); load(true); } }
    catch (err) { say("Couldn't add: " + err.message); }
  };

  // ---- CSV
  function parseCsv(text) {
    const rows = []; let row = [], cell = "", q = false;
    text = text.replace(/^\uFEFF/, "");
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some(x => x.trim())) rows.push(row); row = []; }
      else cell += c;
    }
    row.push(cell); if (row.some(x => x.trim())) rows.push(row);
    return rows;
  }
  window.levelupParseCsv = parseCsv;

  $("#pdbFile").onchange = async e => { const f = e.target.files[0]; if (f) $("#pdbCsv").value = await f.text(); };
  $("#pdbImport").onclick = async () => {
    const rows = parseCsv($("#pdbCsv").value);
    if (rows.length < 2) return say("Paste or choose a CSV with a header row and at least one paper.");
    const head = rows[0].map(h => h.trim().toLowerCase());
    for (const need of ["board", "qualification", "subject", "year", "session", "doc_type", "title", "url"])
      if (!head.includes(need)) return say(`Missing column: ${need}`);
    const good = [], bad = [];
    rows.slice(1).forEach((cells, i) => {
      const r = clean(Object.fromEntries(head.map((h, j) => [h, cells[j] ?? ""])));
      typeof r === "string" ? bad.push(`row ${i + 2}: ${r}`) : good.push(r);
    });
    if (!good.length) return say("Nothing imported. " + bad.slice(0, 5).join("; "));
    say(`Importing ${good.length} papers…`);
    try {
      const n = await insertRows(good);
      say(`Imported ${n} new, ${good.length - n} already existed` + (bad.length ? `, ${bad.length} skipped (${bad.slice(0, 3).join("; ")}${bad.length > 3 ? "…" : ""})` : "") + ".");
      load(true);
    } catch (err) { say("Import failed: " + err.message); }
  };

  // ---- official sources for admins to copy links from
  const SRC = [
    ["Cambridge: AS & A Level subjects", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-advanced/cambridge-international-as-and-a-levels/subjects"],
    ["Cambridge: IGCSE subjects", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-upper-secondary/cambridge-igcse/subjects"],
    ["Cambridge: O Level subjects", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-upper-secondary/cambridge-o-level/subjects"],
    ["Pearson Edexcel: past-paper search", "https://qualifications.pearson.com/en/support/support-topics/exams/past-papers.html"],
    ["OxfordAQA: resources", "https://www.oxfordaqa.com/resources-for-teachers"],
    ...(typeof portals !== "undefined" ? portals.filter(p => ["uk", "ib", "ap"].includes(p.board)).map(p => [p.name, p.url]) : [])];
  const box = $("#pdbSources");
  if (box) box.innerHTML = "<b>Official sources to add from</b><ul>" + SRC.map(([n, u]) =>
    `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(n)} ↗</a></li>`).join("") + "</ul>" +
    "<p class=\"muted\">Only links on these boards' own websites are accepted. Saved papers can't be deleted from the site.</p>";

  if (!db()) load(true);   // shows the "not connected" message; otherwise auth event triggers the first load
  else if (window.levelupUser === undefined) setTimeout(() => { if (!reqId) load(true); }, 1500);
})();
