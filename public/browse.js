(() => {
  // PapaCambridge-style drill-down: board > qualification > subject > year > papers table (QP / MS / SF / ER).
  const $ = s => document.querySelector(s);
  const root = $("#pbBrowse");
  if (!root) return;
  const LEVELS = ["IGCSE", "O Level", "AS Level", "A Level", "IB Diploma", "AP"];
  const SESS = ["Feb/Mar", "May/Jun", "Oct/Nov", "Specimen", "Other"];
  const S = { board: "", level: "", subject: "", year: "", code: "" };
  // Common Cambridge syllabuses so Browse works even before any paper is in the database.
  const ALEVEL = [["9709","Mathematics"],["9702","Physics"],["9701","Chemistry"],["9700","Biology"],["9618","Computer Science"],["9708","Economics"],
    ["9231","Further Mathematics"],["9609","Business"],["9706","Accounting"],["9093","English Language"],["9695","English Literature"],
    ["9489","History"],["9696","Geography"],["9990","Psychology"],["9699","Sociology"],["9084","Law"]];
  const CAIE = {
    "IGCSE": [["0580","Mathematics"],["0606","Additional Mathematics"],["0625","Physics"],["0620","Chemistry"],["0610","Biology"],["0478","Computer Science"],
      ["0455","Economics"],["0450","Business Studies"],["0452","Accounting"],["0460","Geography"],["0470","History"],["0417","ICT"],["0500","English First Language"],["0475","English Literature"],["0653","Combined Science"],["0654","Co-ordinated Sciences"]],
    "O Level": [["4024","Mathematics"],["5054","Physics"],["5070","Chemistry"],["5090","Biology"],["2210","Computer Science"],["2281","Economics"],["7115","Business Studies"],["1123","English Language"],["4037","Additional Mathematics"]],
    "AS Level": ALEVEL, "A Level": ALEVEL };
  // Official public past-paper pages (verified). Other subjects use the site-limited search below.
  const PP = "https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-international-as-and-a-level-";
  const PAGE = { 9709: "mathematics-9709", 9702: "physics-9702", 9706: "accounting-9706", 9489: "history-9489" };
  const MONTH = { "Feb/Mar": "march", "May/Jun": "june", "Oct/Nov": "november" };
  const BOARD_LEVELS = { caie: ["IGCSE", "O Level", "AS Level", "A Level"], edexcel: ["IGCSE", "AS Level", "A Level"],
    oxfordaqa: ["IGCSE", "AS Level", "A Level"], ib: ["IB Diploma"], ap: ["AP"], uk: ["AS Level", "A Level"] };
  const GEN = ["Accounting","Biology","Business","Chemistry","Computer Science","Economics","English Language","English Literature","Further Mathematics","Geography","History","Law","Mathematics","Physics","Psychology","Sociology"];
  const SUBJECTS = {
    ib: ["Biology","Business Management","Chemistry","Computer Science","Economics","English A","Geography","History","Mathematics","Physics","Psychology"],
    ap: ["Biology","Calculus AB","Calculus BC","Chemistry","Computer Science A","English Language","Macroeconomics","Microeconomics","Physics 1","Psychology","Statistics","US History","World History"] };
  // Where to search for each board (site-limited search of the board's OWN website) and which sessions it runs.
  const SEARCH = {
    caie: { site: "site:cambridgeinternational.org", sessions: [["Feb/Mar", "march"], ["May/Jun", "june"], ["Oct/Nov", "november"]], useCode: true },
    edexcel: { site: "site:qualifications.pearson.com", sessions: [["January", "january"], ["May/Jun", "june"], ["Oct/Nov", "november"]],
      lvl: { "IGCSE": "International GCSE", "AS Level": "International AS", "A Level": "International Advanced Level" },
      note: "Pearson lists some papers as teachers-only, and the newest sessions are usually teachers-only." },
    oxfordaqa: { site: "site:oxfordaqa.com", sessions: [["January", "january"], ["May/Jun", "june"], ["November", "november"]],
      lvl: { "IGCSE": "International GCSE", "AS Level": "International AS", "A Level": "International A-level" },
      note: "Some OxfordAQA resources are restricted to approved schools." },
    uk: { site: "(site:aqa.org.uk OR site:ocr.org.uk OR site:wjec.co.uk OR site:ccea.org.uk)", sessions: [["June", "june"], ["November", "november"]],
      lvl: { "AS Level": "AS", "A Level": "A-level" }, note: "Availability differs by board (AQA, OCR, WJEC, CCEA) and by year." },
    ib: { site: "site:ibo.org", sessions: [["May", "may"], ["November", "november"]], note: "The IB does not publish most past papers; expect few or no results. Avoid unofficial copies." },
    ap: { site: "site:apcentral.collegeboard.org", sessions: [["Free-response questions", ""]], noMonth: true, note: "AP Central publishes free-response questions and scoring guidelines, not full exams." } };
  const searchUrl = (cfg, term, month, year, what) => "https://www.google.com/search?q=" +
    encodeURIComponent(`${cfg.site} ${term} ${month} ${year} ${what}`.replace(/\s+/g, " ").trim());
  const db = () => window.levelupDb || null;
  const papaBox = () => { const u = S.board === "caie" && window.papaFind ? window.papaFind(S.level, S.code) : "";
    return u ? `<p><a class="paper-pdf" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Open ${esc(S.subject)}${S.code ? " " + esc(S.code) : ""} papers on PapaCambridge ↗</a> <small class="muted">third-party site</small></p>` : ""; };
  const bName = id => (boards.find(b => b.id === id) || {}).name || id;
  let token = 0;

  const crumbs = () => {
    const parts = [["Boards", {}], S.board && [bName(S.board), { board: S.board }], S.level && [S.level, { board: S.board, level: S.level }],
      S.subject && [S.subject, { board: S.board, level: S.level, subject: S.subject }], S.year && [S.year, null]].filter(Boolean);
    return `<nav class="pb-crumbs" aria-label="Breadcrumb">${parts.map(([t, st], i) =>
      st && i < parts.length - 1 ? `<button type="button" data-go='${esc(JSON.stringify(st))}'>${esc(t)}</button>` : `<span>${esc(t)}</span>`).join(" › ")}</nav>`;
  };
  const tiles = items => `<div class="pb-tiles">${items.join("")}</div>`;
  const tile = (label, sub, go) => `<button type="button" class="pb-tile" data-go='${esc(JSON.stringify(go))}'><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</button>`;
  const draw = html => { root.innerHTML = crumbs() + html; };

  async function render() {
    const id = ++token, client = db(), caie = S.board === "caie";
    if (!S.board) return draw(tiles(boards.map(b => tile(b.name, b.desc, { board: b.id }))));
    if (!S.level) return draw(tiles((BOARD_LEVELS[S.board] || LEVELS).map(l => tile(l, "", { board: S.board, level: l }))));
    draw(`<p class="muted">Loading…</p>`);
    if (!S.subject) {
      const map = new Map();
      if (caie) { const id = S.level === "IGCSE" ? "igcse" : S.level === "O Level" ? "olevel" : "alevel";
        (window.PAPA?.levels.find(l => l.id === id)?.items || []).forEach(([n, c]) => map.set(n + "|" + c, { subject: n, syllabus_code: c, files: 0 })); }
      else (SUBJECTS[S.board] || GEN).forEach(n => map.set(n, { subject: n, syllabus_code: "", files: 0 }));
      if (client) {
        const { data } = await client.from("paper_subjects").select("subject,syllabus_code,files")
          .eq("board", S.board).eq("qualification", S.level).order("subject").limit(1000);
        (data || []).forEach(r => { const k = [...map.keys()].find(k => map.get(k).subject === r.subject && (!r.syllabus_code || map.get(k).syllabus_code === r.syllabus_code)) || r.subject;
          map.set(k, { ...map.get(k), ...r, syllabus_code: r.syllabus_code || map.get(k)?.syllabus_code }); });
      }
      if (id !== token) return;
      const rows = [...map.values()].sort((a, b) => a.subject.localeCompare(b.subject));
      return draw(rows.length ? tiles(rows.map(r => tile(r.subject + (r.syllabus_code ? ` (${r.syllabus_code})` : ""),
        r.files ? `${r.files} files saved` : "Find on official site", { ...S, subject: r.subject, code: r.syllabus_code || "" })))
        : `<div class="empty">No papers added for ${esc(bName(S.board))} ${esc(S.level)} yet.</div>`);
    }
    if (!S.year) {
      const years = {};
      for (let y = new Date().getFullYear(); y >= 2000; y--) years[y] = [];
      if (client) {
        const { data } = await client.from("paper_series").select("year,session,files")
          .eq("board", S.board).eq("qualification", S.level).eq("subject", S.subject).order("year", { ascending: false }).limit(1000);
        (data || []).forEach(r => (years[r.year] ||= []).push(r.session));
      }
      if (id !== token) return;
      return draw(papaBox() + tiles(Object.entries(years).sort((a, b) => b[0] - a[0]).map(([y, ss]) =>
        tile(y, ss.length ? ss.sort((a, b) => SESS.indexOf(a) - SESS.indexOf(b)).join(" · ") : "Search official site", { ...S, year: y }))));
    }
    let data = [];
    if (client) {
      const r = await client.from("papers").select("*").eq("board", S.board).eq("qualification", S.level)
        .eq("subject", S.subject).eq("year", +S.year).limit(1000);
      if (id !== token) return;
      if (r.error) return draw(`<div class="empty">${esc(r.error.message)}</div>`);
      data = r.data;
    }
    if (id !== token) return;
    const bySession = {};
    data.forEach(p => ((bySession[p.session] ||= {})[p.paper_code || p.title] ||= []).push(p));
    const cell = (list, types, label) => {
      const hits = list.filter(p => types.includes(p.doc_type));
      return `<td>${hits.map(p => { const u = safeUrl(p.url); return u ? `<a class="paper-pdf" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${label}</a>` : ""; }).join(" ") || "—"}</td>`;
    };
    const tables = Object.keys(bySession).sort((a, b) => SESS.indexOf(a) - SESS.indexOf(b)).map(sess =>
      `<h3 class="pb-session">${esc(sess)} ${esc(S.year)}</h3><div class="pb-scroll"><table class="pb-table"><thead><tr><th>Paper</th><th>QP</th><th>MS</th><th>SF</th><th>ER</th></tr></thead><tbody>` +
      Object.entries(bySession[sess]).sort((a, b) => String(a[0]).localeCompare(String(b[0]), undefined, { numeric: true })).map(([code, list]) =>
        `<tr><th scope="row">${esc(code)}</th>${cell(list, ["question_paper", "specimen"], "QP")}${cell(list, ["mark_scheme"], "MS")}${cell(list, ["insert", "answer_booklet", "other"], "SF")}${cell(list, ["examiner_report", "grade_thresholds"], "ER")}</tr>`).join("") +
      `</tbody></table></div>`).join("");
    const cfg = SEARCH[S.board], portalLinks = (typeof portals !== "undefined" ? portals.filter(p => p.board === S.board) : [])
      .map(p => `<a class="paper-pdf" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener noreferrer">${esc(p.name)}</a>`).join(" ");
    const term = cfg && (cfg.useCode ? S.code : `${(cfg.lvl || {})[S.level] || ""} ${S.subject}`.trim());
    const find = cfg && term ? `<h3 class="pb-session">Find on the official ${esc(bName(S.board))} site</h3>
      <p class="muted">These open a search limited to the board's own website for ${esc(S.subject)}${S.code ? " (" + esc(S.code) + ")" : ""}, ${esc(S.year)}. Pick the file from the results. ${esc(cfg.note || "Cambridge says it does not provide papers older than about five years, so older searches may return nothing.")}</p>
      ${portalLinks ? `<p>${portalLinks}</p>` : ""}
      ${caie && PAGE[S.code] && /AS|A Level/.test(S.level) ? `<p><a class="paper-pdf" href="${PP}${PAGE[S.code]}/past-papers/" target="_blank" rel="noopener noreferrer">Open Cambridge's official ${esc(S.subject)} past-papers page</a></p>` : ""}
      <div class="pb-scroll"><table class="pb-table"><thead><tr><th>Session</th><th>Question papers</th><th>Mark schemes</th><th>Other</th></tr></thead><tbody>` +
      cfg.sessions.map(([label, word]) => { const a = (w, l) => `<a class="paper-pdf" href="${esc(searchUrl(cfg, term, word, S.year, w))}" target="_blank" rel="noopener noreferrer">${l}</a>`;
        return `<tr><th scope="row">${esc(label)}</th><td>${a(cfg.noMonth ? "free-response questions" : "question paper", "Search QP")}</td><td>${a(cfg.noMonth ? "scoring guidelines" : "mark scheme", "Search MS")}</td><td>${a("examiner report OR insert OR sample responses", "Search SF / ER")}</td></tr>`; }).join("") + `</tbody></table></div>` : "";
    draw(papaBox() + `<p class="muted">✓ Every saved link points to the exam board's own website. QP = question paper · MS = mark scheme · SF = supporting files (inserts, answer booklets, source files) · ER = examiner report / grade thresholds.</p>` + tables + find);
  }

  root.addEventListener("click", e => {
    const b = e.target.closest("[data-go]"); if (!b) return;
    Object.assign(S, { board: "", level: "", subject: "", year: "", code: "" }, JSON.parse(b.dataset.go));
    render();
  });
  window.addEventListener("levelup-auth", render);
  render();
})();
