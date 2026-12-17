// Admin-only tools: moderation queue, paper import and the link to the sync dashboard.
//
// app.js downloads this file ONLY after auth.js has confirmed profile.role === "admin". Members and guests never
// receive this code and never get the "Admin review" menu item, page or paper-import panel in their DOM.
// If a member loads this file by hand it still does nothing (sync() refuses) and Supabase Row Level Security
// rejects every admin query, so the browser check is only a convenience.
(() => {
  if (window.LevelupAdmin) return;
  const $ = s => document.querySelector(s);
  const db = () => window.levelupDb || null;
  let mounted = false, user = null, busy = false;

  const NAV = `<button class="nav" data-page="admin" id="adminNav">⚙ <span>Admin review</span><i class="pending-dot" hidden></i></button>`;
  const PAGE = `<section class="page" id="page-admin">
    <div class="page-head"><div><div class="eyebrow">CONTENT MANAGEMENT</div><h1>Admin <span class="gradient">dashboard</span></h1><p>Review community submissions and manage the paper library.</p></div><span class="pill primary-pill">Admin</span></div>
    <p><a class="primary-btn" href="/admin" style="display:inline-block;text-decoration:none;margin:0 0 14px">Open PapaCambridge sync dashboard ↗</a></p>
    <div class="admin-stats"><div><small>PENDING</small><b id="pendingCount">0</b></div><div><small>APPROVED</small><b id="approvedCount">0</b></div><div><small>REJECTED</small><b id="rejectedCount">0</b></div></div>
    <h2>Pending submissions</h2><div class="review-list" id="reviewList"><div class="empty">Loading submissions…</div></div>
  </section>`;
  const PAPERS = `<div class="tool-card pdb-admin" id="pdbAdmin">
    <h2>Admin: add papers</h2>
    <p class="muted">Visible only to signed-in admins. Every row is checked again by the database rules.</p>
    <div id="pdbSources" class="pdb-sources"></div>
    <form id="pdbForm" class="pdb-form">
      <input id="pfTitle" required minlength="3" placeholder="Title, e.g. Mathematics 9709 Paper 11 June 2024 Question Paper">
      <select id="pfBoard" required></select>
      <select id="pfLevel" required><option>IGCSE</option><option>O Level</option><option>AS Level</option><option selected>A Level</option><option>IB Diploma</option><option>AP</option></select>
      <input id="pfSubject" required placeholder="Subject, e.g. Mathematics">
      <input id="pfCode" placeholder="Syllabus code, e.g. 9709">
      <input id="pfYear" type="number" min="1980" max="2100" required placeholder="Year">
      <select id="pfSession" required><option>May/Jun</option><option>Oct/Nov</option><option>Feb/Mar</option><option>Specimen</option><option>Other</option></select>
      <input id="pfPaper" placeholder="Paper, e.g. 11">
      <select id="pfType" required><option value="question_paper">Question paper</option><option value="mark_scheme">Mark scheme</option><option value="examiner_report">Examiner report</option><option value="insert">Insert</option><option value="grade_thresholds">Grade thresholds</option><option value="specimen">Specimen</option><option value="answer_booklet">Printed answer booklet</option><option value="other">Other</option></select>
      <input id="pfUrl" type="url" required placeholder="https:// official link">
      <button class="primary-btn" type="submit">Add paper</button>
    </form>
    <h3>Bulk import (CSV)</h3>
    <p class="muted">Columns: <code>board,qualification,subject,syllabus_code,year,session,paper_code,doc_type,title,url,notes</code>. Existing links are skipped.</p>
    <input id="pdbFile" type="file" accept=".csv,text/csv">
    <textarea id="pdbCsv" rows="5" placeholder="…or paste CSV here"></textarea>
    <button class="primary-btn" id="pdbImport" type="button">Import CSV</button>
    <p id="pdbMsg" class="muted" role="status"></p>
  </div>`;

  // ------------------------------------------------------------ moderation queue
  async function refreshQueue() {
    const list = $("#reviewList"), client = db();
    if (!mounted || !list || !client || busy) return;
    busy = true;
    try {
      const { data, error } = await client.from("resources")
        .select("id,title,board,qualification,subject,resource_type,url,description,status,created_at,submitted_by")
        .order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      const rows = data || [];
      for (const status of ["pending", "approved", "rejected"]) {
        const el = $("#" + status + "Count"); if (el) el.textContent = rows.filter(x => x.status === status).length;
      }
      const pending = rows.filter(x => x.status === "pending");
      const dot = $("#adminNav .pending-dot"); if (dot) dot.hidden = !pending.length;
      list.innerHTML = pending.length ? pending.map(x => `
        <div class="review-item">
          <div class="review-info"><b>${esc(x.title)}</b>
            <p>${esc(x.subject)} · ${esc(x.qualification)} · ${esc(boards.find(b => b.id === x.board)?.name || x.board)} · ${esc(x.resource_type)}</p>
            <a href="${esc(safeUrl(x.url) || "#")}" target="_blank" rel="noopener noreferrer" class="inspect-link">Inspect submitted link ↗</a>
            ${x.description ? `<p>${esc(x.description)}</p>` : ""}
          </div>
          <div class="review-actions">
            <button class="approve" data-review="${esc(x.id)}" data-status="approved">Approve</button>
            <button class="reject" data-review="${esc(x.id)}" data-status="rejected">Reject</button>
          </div>
        </div>`).join("") : '<div class="empty">No pending submissions.</div>';
    } catch (err) {
      list.innerHTML = `<div class="empty">Could not load moderation queue: ${esc(err.message)}</div>`;
    } finally { busy = false; }
  }

  async function review(button) {
    const id = button.dataset.review, status = button.dataset.status;
    if (!user || !["approved", "rejected"].includes(status)) return;
    button.disabled = true;
    try {
      const { error } = await db().from("resources").update({
        status, reviewed_by: user.id, reviewed_at: new Date().toISOString()
      }).eq("id", id).eq("status", "pending");
      if (error) throw error;
      toast(`Submission ${status}.`);
      await refreshQueue();
      if (typeof renderApproved === "function") renderApproved();
    } catch (err) { toast(err.message || "Moderation update failed."); button.disabled = false; }
  }

  // ------------------------------------------------------------ paper import
  const P = () => window.LevelupPapers;
  const say = t => { const el = $("#pdbMsg"); if (el) el.textContent = t; };

  function clean(r) {
    const { DOC, LEVELS, SESSIONS, isOfficial } = P();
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
    const { data: { user: current } } = await db().auth.getUser();
    if (!current) throw new Error("Your session has expired. Sign in again.");
    let added = 0;
    for (let i = 0; i < rows.length; i += 200) {
      const batch = rows.slice(i, i + 200).map(r => ({ ...r, created_by: current.id }));
      const { data, error } = await db().from("papers").upsert(batch, { onConflict: "url", ignoreDuplicates: true }).select("id");
      if (error) throw error;
      added += data.length;
    }
    return added;
  }

  const parseCsv = text => window.levelupParseCsv ? window.levelupParseCsv(text) : [];

  function wirePapers() {
    $("#pfBoard").innerHTML = boards.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join("");
    $("#pdbForm").onsubmit = async e => {
      e.preventDefault();
      const r = clean({ board: $("#pfBoard").value, qualification: $("#pfLevel").value, subject: $("#pfSubject").value,
        syllabus_code: $("#pfCode").value, year: $("#pfYear").value, session: $("#pfSession").value, paper_code: $("#pfPaper").value,
        doc_type: $("#pfType").value, title: $("#pfTitle").value, url: $("#pfUrl").value });
      if (typeof r === "string") return say("Fix: " + r);
      try { const n = await insertRows([r]); say(n ? "Paper added." : "That link is already in the database."); if (n) { e.target.reset(); P().reload(); } }
      catch (err) { say("Couldn't add: " + err.message); }
    };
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
        P().reload();
      } catch (err) { say("Import failed: " + err.message); }
    };
    const SRC = [
      ["Cambridge: AS & A Level subjects", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-advanced/cambridge-international-as-and-a-levels/subjects"],
      ["Cambridge: IGCSE subjects", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-upper-secondary/cambridge-igcse/subjects"],
      ["Cambridge: O Level subjects", "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-upper-secondary/cambridge-o-level/subjects"],
      ["Pearson Edexcel: past-paper search", "https://qualifications.pearson.com/en/support/support-topics/exams/past-papers.html"],
      ["OxfordAQA: resources", "https://www.oxfordaqa.com/resources-for-teachers"],
      ...portals.filter(p => ["uk", "ib", "ap"].includes(p.board)).map(p => [p.name, p.url])];
    $("#pdbSources").innerHTML = "<b>Official sources to add from</b><ul>" + SRC.map(([n, u]) =>
      `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(n)} ↗</a></li>`).join("") + "</ul>" +
      '<p class="muted">Only links on these boards\' own websites are accepted. Saved papers can\'t be deleted from the site.</p>';
  }

  // ------------------------------------------------------------ mount / unmount
  function onClick(e) {
    const b = e.target.closest("#reviewList button[data-review][data-status]");
    if (b) review(b);
  }

  function mount() {
    if (mounted) return;
    mounted = true;
    document.querySelector('.nav[data-page="submit"]')?.insertAdjacentHTML("afterend", NAV);
    document.querySelector("footer")?.insertAdjacentHTML("beforebegin", PAGE);
    document.querySelector("#paperDb")?.insertAdjacentHTML("beforeend", PAPERS);
    titles.admin = "Admin review";
    document.addEventListener("click", onClick);
    if ($("#pdbAdmin") && P()) wirePapers();
    // A direct link to #admin was ignored while the page did not exist yet.
    showPage(location.hash.slice(1));
    refreshQueue();
  }

  function unmount() {
    if (!mounted) return;
    mounted = false;
    document.removeEventListener("click", onClick);
    const onAdminPage = $("#page-admin")?.classList.contains("active-page");
    $("#adminNav")?.remove(); $("#page-admin")?.remove(); $("#pdbAdmin")?.remove();
    delete titles.admin;
    if (onAdminPage) location.hash = "dashboard";
  }

  window.LevelupAdmin = {
    refreshQueue,
    sync({ user: u, profile } = {}) {
      user = u || null;
      if (user && profile?.role === "admin") mount(); else unmount();
    }
  };
  // Pick up the state that was already announced before this script finished loading.
  const state = window.levelupAuthState;
  if (state?.ready) window.LevelupAdmin.sync(state);
})();
