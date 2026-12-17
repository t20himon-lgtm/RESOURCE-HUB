(() => {
  const $ = s => document.querySelector(s);
  const PAGE = 50;
  const DOC = { question_paper: "Question paper", mark_scheme: "Mark scheme", examiner_report: "Examiner report",
    insert: "Insert", grade_thresholds: "Grade thresholds", specimen: "Specimen", answer_booklet: "Printed answer booklet", other: "Other" };
  const LEVELS = ["IGCSE", "O Level", "AS Level", "A Level", "IB Diploma", "AP"];
  const SESSIONS = ["Feb/Mar", "May/Jun", "Oct/Nov", "Specimen", "Other"];
  const boardName = id => (boards.find(b => b.id === id) || {}).name || id;
  let offset = 0, reqId = 0, timer;

  // ---- fill selects
  $("#pdbBoard").innerHTML += boards.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join("");
  $("#pdbSubject").innerHTML += subjects.map(x => `<option>${esc(x)}</option>`).join("");
  const thisYear = new Date().getFullYear();
  for (let y = thisYear; y >= 1990; y--) $("#pdbYear").innerHTML += `<option>${y}</option>`;

  // Official-source rule (the database enforces the same thing).
  const HOSTS = { caie: ["cambridgeinternational.org"], edexcel: ["pearson.com"], oxfordaqa: ["oxfordaqa.com"], ib: ["ibo.org"],
    ap: ["collegeboard.org"], uk: ["aqa.org.uk", "ocr.org.uk", "wjec.co.uk", "ccea.org.uk"] };
  const isOfficial = (board, url) => { try { const u = new URL(url); return u.protocol === "https:" &&
    (HOSTS[board] || []).some(h => u.hostname === h || u.hostname.endsWith("." + h)); } catch { return false; } };
  window.levelupIsOfficial = isOfficial;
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
      list.innerHTML = `<div class="empty">No papers match yet. The library keeps growing; try the Cambridge finder or the official portals.</div>`;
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

  // Papers are public. Admin-only tools live in admin-tools.js and are never loaded for members.
  function applyAuth() { load(true); }
  window.LevelupPapers = { DOC, LEVELS, SESSIONS, isOfficial, db, reload: () => load(true) };
  window.addEventListener("levelup-auth", e => applyAuth(e.detail));

  // First load happens when auth.js announces the session (it always does, even with no login configured).
  // Safety net in case that event was missed.
  window.levelupReady?.then(state => { if (!reqId) applyAuth(state); });
})();
