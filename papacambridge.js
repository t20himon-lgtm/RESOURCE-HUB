(() => {
  // Subject > year > paper type > papers, each paper opening PapaCambridge's viewer (View PDF) or its download link.
  // PapaCambridge is a third-party site; LevelUp only links to it and never stores the PDFs.
  const $ = s => document.querySelector(s);
  const root = $("#papaDir");
  const P = window.PAPA;
  if (!root || !P) return;
  const HOST = "https://pastpapers.papacambridge.com/";
  const url = slug => P.base + slug;
  const ok = u => typeof u === "string" && u.startsWith(HOST) ? u : "";   // only ever link to PapaCambridge
  const norm = t => t.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const S = { board: "caie", level: P.levels[0].id, subject: null, session: null, type: "" };
  // CAIE has the full drill-down. PapaCambridge now runs the other boards from Papafy, so those link to the board's own page there.
  const BOARDS = [["caie", "Cambridge (CAIE)"], ["aqa", "AQA", "https://papafy.com/aqa/past-papers"], ["edexcel", "Pearson Edexcel", "https://papafy.com/edexcel"],
    ["ocr", "OCR", "https://papafy.com/ocr"], ["wjec", "WJEC", "https://papafy.com/wjec"], ["ccea", "CCEA", "https://papafy.com/ccea"],
    ["ib", "IB", "https://papafy.com/ib"], ["sqa", "SQA", "https://papafy.com/sqa"]];
  const cache = new Map();

  window.papaFind = (lvl, code) => {
    const id = /AS|A Level/.test(lvl) ? "alevel" : lvl === "IGCSE" ? "igcse" : lvl === "O Level" ? "olevel" : "";
    const L = P.levels.find(l => l.id === id);
    const hit = L && code && L.items.find(i => !i[3] && i[1].split(" & ").includes(String(code)));
    return hit ? url(hit[2]) : "";
  };

  async function api(slug) {
    if (cache.has(slug)) return cache.get(slug);
    const r = await fetch("/api/papa?slug=" + encodeURIComponent(slug));
    let d; try { d = await r.json(); } catch { throw new Error("The paper listing service isn't available here (it runs on the deployed Worker or `wrangler dev`)."); }
    if (!r.ok || d.error) throw new Error(d.error || "Couldn't load the listing.");
    cache.set(slug, d); return d;
  }

  // Paper types, detected from the title PapaCambridge shows and the file name (qp, ms, in, gt, er, sf ...).
  const TYPES = [["qp", "Question papers"], ["ms", "Mark schemes"], ["in", "Inserts"], ["gt", "Grade thresholds"], ["er", "Examiner reports"], ["sf", "Source files"], ["other", "Other"]];
  function typeOf(f) {
    const t = (f.title + " " + f.file).toLowerCase();
    if (/question paper|_qp[_.]/.test(t)) return "qp";
    if (/mark scheme|_ms[_.]/.test(t)) return "ms";
    if (/insert|_in[_.]/.test(t)) return "in";
    if (/grade threshold|_gt[_.]/.test(t)) return "gt";
    if (/examiner report|_er[_.]/.test(t)) return "er";
    if (/_sf[_.]|source file|\.zip/.test(t)) return "sf";
    return "other";
  }
  const num = f => { const m = /(\d+)(?=\D*$)/.exec(f.title.replace(/\.\w+$/, "")); return m ? +m[1] : 0; };

  const head = (crumbs, extra = "") => `<nav class="pb-crumbs" aria-label="Breadcrumb">${crumbs.map(([t, go], i) =>
    go ? `<button type="button" data-go="${go}">${esc(t)}</button>` : `<span>${esc(t)}</span>`).join(" › ")}</nav>${extra}`;
  const ext = (href, label) => `<a class="pc-all" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
  const levelOf = () => P.levels.find(l => l.id === S.level);
  const subjName = () => `${S.subject.name} ${S.subject.code}`;

  // Pre-U has no bundled list: its subjects are read live from PapaCambridge's Pre-U page.
  const liveItems = d => d.sessions.map(x => {
    const m = /^(.*?)[\s\-–]*\(?(\d{4}(?:\s*(?:and|&|,|;)\s*\d{4})*)\)?\s*$/.exec(x.label);
    return [(m ? m[1] : x.label).replace(/[\s\-–]+$/, "") || x.label, m ? m[2].replace(/\s*(and|,|;)\s*/g, " & ") : "", x.slug, 0];
  });

  function boardRow() {
    return `<div class="pc-tabs pc-boards" role="tablist" aria-label="Examination board">${BOARDS.map(([id, name]) =>
      `<button type="button" role="tab" class="pc-tab${id === S.board ? " on" : ""}" aria-selected="${id === S.board}" data-board="${id}">${esc(name)}</button>`).join("")}</div>`;
  }

  async function drawList() {
    if (S.board !== "caie") {
      const b = BOARDS.find(x => x[0] === S.board);
      root.innerHTML = boardRow() + `<div class="empty">${esc(b[1])} past papers are on PapaCambridge's Papafy site, not in the Cambridge listing used above.<br>${ext(b[2], "Open " + b[1] + " past papers")}</div>`;
      return;
    }
    const L = levelOf();
    root.innerHTML = boardRow() + `<div class="pc-tabs" role="tablist" aria-label="Qualification">${P.levels.map(l =>
      `<button type="button" role="tab" class="pc-tab${l.id === S.level ? " on" : ""}" aria-selected="${l.id === S.level}" data-lvl="${l.id}">${esc(l.label)}${l.items.length ? ` <small>${l.items.length}</small>` : ""}</button>`).join("")}</div>
      <label class="search-wrap" for="papaSearch">⌕ <input id="papaSearch" type="search" autocomplete="off" placeholder="Search a subject or code, e.g. 9709, Physics, Computer Science" aria-label="Search subjects"></label>
      <div class="library-meta"><span id="papaCount" aria-live="polite"></span><span><b>Pick a subject, then a year</b></span></div>
      <div class="pc-grid" id="papaGrid"></div>`;
    const input = $("#papaSearch"), grid = $("#papaGrid"), count = $("#papaCount");
    if (!L.items.length) {
      grid.innerHTML = `<p class="muted">Loading ${esc(L.label)} subjects…</p>`;
      try { L.items = liveItems(await api(L.page)); if (S.level === L.id && S.board === "caie") return drawList(); }
      catch (e) { grid.innerHTML = `<div class="empty">${esc(e.message)}<br>${ext(url(L.page), "Open " + L.label + " on PapaCambridge")}</div>`; return; }
    }
    const fill = () => {
      const q = norm(input.value), rows = L.items.map((it, i) => [it, i]).filter(([i]) => !q || norm(i[0] + " " + i[1]).includes(q));
      count.textContent = `${rows.length} of ${L.items.length} ${L.label} subjects`;
      grid.innerHTML = ext(url(L.page), `All ${L.label} subjects on PapaCambridge`) + rows.map(([[name, code, slug, nc], i]) => nc
        ? `<span class="pc-link pc-off" title="PapaCambridge lists no files for this subject"><b>${esc(name)}</b><small>${esc(code)} · no files</small></span>`
        : `<button type="button" class="pc-link" data-subj="${i}"><b>${esc(name)}</b><small>${esc(code)}</small></button>`).join("")
        + (!rows.length ? `<div class="empty">No ${esc(L.label)} subject matches “${esc(input.value)}”.</div>` : "");
    };
    input.addEventListener("input", fill); fill();
  }

  async function drawSubject() {
    const { slug } = S.subject;
    root.innerHTML = head([["All subjects", "list"], [subjName(), ""]]) + `<p class="muted">Loading years…</p>`;
    try {
      const d = await api(slug);
      const yrs = d.sessions.filter(s => /^\d{4}/.test(s.label) || /^(may|june|oct|nov|march|feb)/i.test(s.label));
      const more = d.sessions.filter(s => !yrs.includes(s));
      root.innerHTML = head([["All subjects", "list"], [subjName(), ""]], `<h3 class="pb-session">${esc(subjName())} · choose a year</h3>`)
        + `<div class="pb-tiles">${yrs.map(s => `<button type="button" class="pb-tile" data-sess="${esc(s.slug)}" data-label="${esc(s.label)}"><b>${esc(s.label.replace(/-/g, " "))}</b></button>`).join("")}</div>`
        + `<p class="pc-extra">${ext(url(slug), "Open this subject on PapaCambridge")} ${more.map(s => ext(url(s.slug), s.label)).join(" ")}</p>`;
    } catch (e) { fail(e, url(slug)); }
  }

  async function drawSession() {
    const { slug, label } = S.session;
    root.innerHTML = head([["All subjects", "list"], [subjName(), "subject"], [label.replace(/-/g, " "), ""]]) + `<p class="muted">Loading papers…</p>`;
    try {
      const d = await api(slug);
      const by = {}; d.files.forEach(f => (by[typeOf(f)] ||= []).push(f));
      const have = TYPES.filter(([k]) => by[k]);
      if (!have.length) return root.innerHTML = head([["All subjects", "list"], [subjName(), "subject"], [label, ""]]) + `<div class="empty">No files listed for this session. ${ext(url(slug), "Open it on PapaCambridge")}</div>`;
      if (!have.some(([k]) => k === S.type)) S.type = have[0][0];
      const rows = (by[S.type] || []).slice().sort((a, b) => num(a) - num(b) || a.title.localeCompare(b.title));
      root.innerHTML = head([["All subjects", "list"], [subjName(), "subject"], [label.replace(/-/g, " "), ""]],
        `<div class="pc-tabs" role="tablist">${have.map(([k, n]) => `<button type="button" role="tab" class="pc-tab${k === S.type ? " on" : ""}" aria-selected="${k === S.type}" data-type="${k}">${n} <small>${by[k].length}</small></button>`).join("")}</div>`)
        + `<div class="pc-files">${rows.map(f => { const v = ok(f.viewer), dl = ok(f.download);
          return `<div class="pdb-row"><div class="pdb-info"><b>${esc(f.title)}</b><small>${esc(f.file || "")}</small></div>
            ${v ? `<a class="paper-pdf" href="${esc(v)}" target="_blank" rel="noopener noreferrer">View PDF ↗</a>` : ""}
            ${dl ? `<a class="paper-pdf" href="${esc(dl)}" rel="noopener noreferrer">Download ↓</a>` : ""}</div>`; }).join("")}</div>`
        + `<p class="fine-print">Files open on PapaCambridge (a third-party site). ${ext(url(slug), "Open this session on PapaCambridge")}</p>`;
    } catch (e) { fail(e, url(slug)); }
  }

  function fail(e, href) {
    root.innerHTML = head([["All subjects", "list"], [S.subject ? subjName() : "", S.session ? "subject" : ""]].filter(c => c[0]))
      + `<div class="empty">${esc(e.message)}<br>${ext(href, "Open this page on PapaCambridge instead")}</div>`;
  }

  root.addEventListener("click", e => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.board) { S.board = t.dataset.board; return drawList(); }
    if (t.dataset.lvl) { S.level = t.dataset.lvl; return drawList(); }
    if (t.dataset.subj !== undefined) { const [name, code, slug] = levelOf().items[+t.dataset.subj]; S.subject = { name, code, slug }; return drawSubject(); }
    if (t.dataset.sess) { S.session = { slug: t.dataset.sess, label: t.dataset.label }; S.type = S.type || "qp"; return drawSession(); }
    if (t.dataset.type) { S.type = t.dataset.type; return drawSession(); }
    if (t.dataset.go === "list") return drawList();
    if (t.dataset.go === "subject") return drawSubject();
  });
  drawList();
})();
