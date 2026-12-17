(() => {
  // Cambridge past-paper finder: search > subject > year/series > papers (Question paper + Mark scheme side by side).
  // PapaCambridge is a third-party site; LevelUp only links to it and never stores the PDFs.
  const $ = s => document.querySelector(s);
  const root = $("#papaDir");
  const P = window.PAPA;
  if (!root || !P) return;
  const HOST = "https://pastpapers.papacambridge.com/";
  const url = slug => P.base + slug;
  const ok = u => typeof u === "string" && u.startsWith(HOST) ? u : "";   // only ever link to PapaCambridge
  const norm = t => String(t).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const e = s => (typeof esc === "function" ? esc(s) : String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const cache = new Map();

  const LABEL = { alevel: "AS & A Level", igcse: "IGCSE", olevel: "O Level", preu: "Pre-U" };
  const SHORT = { alevel: "A Level", igcse: "IGCSE", olevel: "O Level", preu: "Pre-U" };
  const levelById = id => P.levels.find(l => l.id === id);
  const ALL = [];   // flat list of every subject across levels
  P.levels.forEach(l => l.items.forEach(([name, code, slug, nc]) => ALL.push({ name, code, slug, nc: !!nc, level: l.id })));

  // Shortcuts students actually use; codes are matched against the list above.
  const POPULAR = [["alevel", "9709"], ["alevel", "9702"], ["alevel", "9701"], ["alevel", "9700"], ["alevel", "9618"], ["alevel", "9708"],
    ["alevel", "9609"], ["alevel", "9706"], ["alevel", "9231"], ["igcse", "0580"], ["igcse", "0625"], ["igcse", "0620"], ["igcse", "0478"], ["olevel", "4024"]];
  const ALIAS = { maths: "mathematics", math: "mathematics", cs: "computer science", comp: "computer science", compsci: "computer science",
    bio: "biology", chem: "chemistry", econ: "economics", eco: "economics", lit: "literature", eng: "english", ict: "information technology", pe: "physical education" };

  // ---- recent subjects (saved in this browser only) ----
  const RKEY = "levelup_recent_subjects";
  const recent = () => { try { const v = JSON.parse(localStorage.getItem(RKEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
  const remember = s => { try { localStorage.setItem(RKEY, JSON.stringify([{ level: s.level, slug: s.slug }, ...recent().filter(r => r.slug !== s.slug)].slice(0, 6))); } catch {} };
  const find = (lvl, code) => ALL.find(s => s.level === lvl && s.code.split(" & ").includes(code) && !s.nc);

  // ---- API ----
  async function api(slug) {
    if (cache.has(slug)) return cache.get(slug);
    const r = await fetch("/api/papa?slug=" + encodeURIComponent(slug));
    let d; try { d = await r.json(); } catch { throw new Error("The paper listing service isn't available here. It runs on the deployed site (or `npx wrangler dev`), not when index.html is opened as a file."); }
    if (!r.ok || d.error) throw new Error(d.error || "Couldn't load this listing.");
    cache.set(slug, d); return d;
  }

  // ---- parsing helpers (exported on window.PapaFinder for testing) ----
  const SERIES = [["Oct/Nov", /oct|nov|winter/i], ["May/Jun", /may|jun|summer/i], ["Feb/Mar", /feb|mar/i]];
  const seriesOf = l => (SERIES.find(([, re]) => re.test(l)) || [])[0] || "";
  const yearOf = l => { const m = /\b((?:19|20)\d{2})\b/.exec(l); return m ? +m[1] : 0; };
  const TYPES = { qp: "Question paper", ms: "Mark scheme", in: "Insert", ci: "Confidential instructions", sf: "Source files", sp: "Specimen paper", sm: "Specimen mark scheme", sy: "Syllabus", gt: "Grade thresholds", er: "Examiner report", other: "Other" };
  function typeOf(f) {
    const t = ((f.title || "") + " " + (f.file || "")).toLowerCase();
    // Cambridge names specimen files ..._sp_1.pdf (paper) and ..._sm_1.pdf (mark scheme).
    if (/specimen|_s[pm][_.]/.test(t)) return /mark scheme|_sm[_.]|_ms[_.]/.test(t) ? "sm" : "sp";
    if (/syllabus|_su?y[_.]|_su[_.]/.test(t)) return "sy";
    if (/confidential|_ci[_.]/.test(t)) return "ci";
    if (/question paper|_qp[_.]/.test(t)) return "qp";
    if (/mark scheme|_ms[_.]/.test(t)) return "ms";
    if (/insert|_in[_.]/.test(t)) return "in";
    if (/grade threshold|_gt[_.]/.test(t)) return "gt";
    if (/examiner report|_er[_.]/.test(t)) return "er";
    if (/_sf[_.]|source file|\.zip/.test(t)) return "sf";
    return "other";
  }
  // Paper/variant number: from the file name (9709_s24_qp_12.pdf) or the end of the title.
  function variantOf(f) {
    const file = (f.file || "").replace(/\.\w+$/, "");
    let m = /_(\d{1,2})$/.exec(file); if (m) return m[1];
    m = /(?:paper|component|variant)?\s*(\d{1,2})\s*$/i.exec((f.title || "").replace(/\.\w+$/, "").trim());
    return m ? m[1] : "";
  }
  const isSpecimen = s => /specimen|sample/i.test(`${s.label || ""} ${s.slug || ""}`);
  const sessionList = d => d.sessions.map(s => ({ ...s, year: yearOf(s.label), series: seriesOf(s.label), specimen: isSpecimen(s) }));
  const orderSeries = s => ["Oct/Nov", "May/Jun", "Feb/Mar", ""].indexOf(s);
  function groupSessions(list) {
    // Specimen papers get their own section; they are not an exam series.
    const specimen = list.filter(s => s.specimen).sort((a, b) => b.year - a.year);
    list = list.filter(s => !s.specimen);
    const dated = list.filter(s => s.year).sort((a, b) => b.year - a.year || orderSeries(a.series) - orderSeries(b.series));
    const years = [];
    dated.forEach(s => { let y = years.find(x => x.year === s.year); if (!y) years.push(y = { year: s.year, items: [] }); y.items.push(s); });
    return { years, other: list.filter(s => !s.year), flat: dated, specimen };
  }
  function groupFiles(files) {
    const rows = new Map(), whole = [];
    files.forEach(f => {
      const type = typeOf(f), v = variantOf(f);
      if (v && ["qp", "ms", "in", "ci", "sf", "sp", "sm"].includes(type)) { if (!rows.has(v)) rows.set(v, {}); (rows.get(v)[type] ||= []).push(f); }
      else whole.push({ f, type });
    });
    const sorted = [...rows.entries()].sort((a, b) => +a[0] - +b[0]);
    return { rows: sorted, whole };
  }
  window.PapaFinder = { seriesOf, yearOf, typeOf, variantOf, groupSessions, groupFiles, isSpecimen, sessionList };

  // ---- views ----
  const S = { level: "all", q: "", subject: null, session: null };
  let NEW = [];   // recent additions found by the daily sync (/api/updates)
  const ext = (href, label, cls = "pf-ext") => `<a class="${cls}" href="${e(href)}" target="_blank" rel="noopener noreferrer">${e(label)} ↗</a>`;
  const officialLink = s => {
    const code = String(s.code).split(" & ")[0];
    const href = (window.CAMBRIDGE_OFFICIAL_PAGES || {})[code] || (window.CAMBRIDGE_SUBJECT_DIRECTORIES || {})[LABEL[s.level]] || "https://www.cambridgeinternational.org/resource-centre/";
    return ext(href, (window.CAMBRIDGE_OFFICIAL_PAGES || {})[code] ? "Official Cambridge page" : "Official Cambridge subjects");
  };
  const crumbs = parts => `<nav class="pf-crumbs" aria-label="Breadcrumb">${parts.map(([t, go]) => go ? `<button type="button" data-go="${go}">${e(t)}</button>` : `<span aria-current="page">${e(t)}</span>`).join('<i>›</i>')}</nav>`;
  const subjTitle = s => `${s.name} <small>${e(s.code)} · ${e(SHORT[s.level])}</small>`;

  function matches(q) {
    const words = norm(q).split(" ").filter(Boolean).map(w => ALIAS[w] || w);
    if (!words.length) return [];
    const joined = words.join(" ");
    return ALL.filter(s => (S.level === "all" || s.level === S.level) && words.every(w => norm(s.name + " " + s.code + " " + LABEL[s.level]).includes(w)))
      .map(s => [s, s.code === joined ? 0 : s.code.startsWith(joined) ? 1 : norm(s.name).startsWith(joined) ? 2 : 3 + (s.nc ? 5 : 0) + (s.level === "alevel" ? 0 : 1)])
      .sort((a, b) => a[1] - b[1] || a[0].name.localeCompare(b[0].name)).map(x => x[0]);
  }
  const card = s => s.nc
    ? `<span class="pf-card off" title="PapaCambridge lists no files for this subject"><b>${e(s.name)}</b><small>${e(s.code)} · ${e(SHORT[s.level])} · no files listed</small></span>`
    : `<button type="button" class="pf-card" data-open="${e(s.slug)}"><b>${e(s.name)}</b><small>${e(s.code)} · ${e(SHORT[s.level])}</small></button>`;
  const byslug = slug => ALL.find(s => s.slug === slug);

  function drawHome(keepFocus) {
    view++;
    S.subject = S.session = null;
    const pop = POPULAR.map(([l, c]) => find(l, c)).filter(Boolean);
    const rec = recent().map(r => byslug(r.slug)).filter(s => s && !s.nc);
    const tabs = [["all", "All"], ...P.levels.map(l => [l.id, LABEL[l.id] || l.label])];
    root.innerHTML = `<div class="pf-search"><label class="search-wrap pf-big" for="pfQ">⌕ <input id="pfQ" type="search" autocomplete="off" autofocus placeholder="Type a subject or code: 9709, Physics, Computer Science…" aria-label="Search Cambridge subjects" value="${e(S.q)}"></label>
      <div class="pf-levels" role="group" aria-label="Qualification">${tabs.map(([id, t]) => `<button type="button" class="pf-chip${S.level === id ? " on" : ""}" aria-pressed="${S.level === id}" data-lvl="${id}">${e(t)}</button>`).join("")}</div></div>
      <div id="pfResults" aria-live="polite"></div>`;
    const input = $("#pfQ"), out = $("#pfResults");
    const fill = () => {
      S.q = input.value;
      if (S.q.trim()) {
        const rows = matches(S.q);
        out.innerHTML = rows.length ? `<p class="pf-count">${rows.length} subject${rows.length === 1 ? "" : "s"} found. Tap one to see its papers.</p><div class="pf-grid">${rows.slice(0, 60).map(card).join("")}</div>${rows.length > 60 ? `<p class="pf-count">Showing the first 60. Type more to narrow it down.</p>` : ""}`
          : `<div class="empty">No subject matches “${e(S.q)}”. Try the syllabus code (for example 9709) or a shorter word.</div>`;
        return;
      }
      if (S.level !== "all") {
        const L = levelById(S.level);
        out.innerHTML = `<p class="pf-count">${L.items.length} ${e(LABEL[S.level])} subjects, A to Z.</p><div class="pf-grid">${ALL.filter(s => s.level === S.level).sort((a, b) => a.name.localeCompare(b.name)).map(card).join("")}</div>`;
        return;
      }
      const fresh = NEW.filter(u => byslug(u.slug)).slice(0, 8);
      out.innerHTML = (fresh.length ? `<h3 class="pf-h">New on PapaCambridge <small class="pf-sub">found by the daily check</small></h3><div class="pf-newlist">${fresh.map(u => `<div class="pf-new"><button type="button" data-new="${NEW.indexOf(u)}">${e(u.text)}</button><small>${e(String(u.t || "").slice(0, 10))}</small><span class="pf-newlinks">${(u.links || []).filter(l => ok(l.view) || ok(l.dl)).map(l => `<a href="${e(ok(l.view) || ok(l.dl))}" target="_blank" rel="noopener noreferrer">${e(l.title)} ↗</a>`).join("")}${ok(u.url) ? `<a href="${e(u.url)}" target="_blank" rel="noopener noreferrer">Open on PapaCambridge ↗</a>` : ""}</span></div>`).join("")}</div>` : "")
        + (rec.length ? `<h3 class="pf-h">Recently opened</h3><div class="pf-grid">${rec.map(card).join("")}</div>` : "")
        + `<h3 class="pf-h">Popular subjects</h3><div class="pf-grid">${pop.map(card).join("")}</div>`
        + `<p class="pf-count">Or choose a qualification above to browse every subject. Each subject page has a <b>Specimen papers</b> section. ${ext(url(P.levels[0].page), "All subjects on PapaCambridge")}</p>`;
    };
    input.addEventListener("input", fill); fill();
    if (keepFocus !== false && window.matchMedia && !matchMedia("(pointer:coarse)").matches) input.focus({ preventScroll: true });
  }

  let view = 0;   // bumped on every screen change so late responses are ignored
  async function drawSubject() {
    const s = S.subject, id = ++view;
    S.session = null;
    root.innerHTML = crumbs([["Subjects", "home"], [`${s.name} ${s.code}`, ""]]) + `<h3 class="pf-title">${subjTitle(s)}</h3><p class="muted pf-load">Loading years…</p>`;
    try {
      const d = await api(s.slug), g = groupSessions(sessionList(d));
      if (id !== view) return;
      S.list = g.flat; S.spec = g.specimen;
      root.innerHTML = crumbs([["Subjects", "home"], [`${s.name} ${s.code}`, ""]]) + `<h3 class="pf-title">${subjTitle(s)}</h3>`
        + `<div class="pf-tools">${officialLink(s)} ${ext(url(s.slug), "Open on PapaCambridge")}</div>`
        + (g.specimen.length ? `<h4 class="pf-h">Specimen papers <small class="pf-sub">sample papers and mark schemes for the current syllabus</small></h4><div class="pf-years"><div class="pf-year"><b>Specimen</b><div>${g.specimen.map(it => `<button type="button" class="pf-chip" data-sess="${e(it.slug)}" data-label="${e(it.label)}">${e(it.year ? it.year + " specimen" : it.label.replace(/-/g, " "))}</button>`).join("")}<button type="button" class="pf-chip" data-allspec="1">Show all ↓</button></div></div></div><div id="pfSpec" aria-live="polite"></div>` : "")
        + (g.years.length ? `<h4 class="pf-h">Choose a year and exam series</h4><div class="pf-years">${g.years.map(y => `<div class="pf-year"><b>${y.year}</b><div>${y.items.map(it => `<button type="button" class="pf-chip" data-sess="${e(it.slug)}" data-label="${e(it.label)}">${e(it.series || it.label.replace(/-/g, " "))}</button>`).join("")}</div></div>`).join("")}</div>` : `<div class="empty">No dated sessions found.</div>`)
        + (g.other.length ? `<h4 class="pf-h">Syllabus and other resources</h4><div class="pf-years"><div class="pf-year"><b>More</b><div>${g.other.map(it => `<button type="button" class="pf-chip" data-sess="${e(it.slug)}" data-label="${e(it.label)}">${e(it.label.replace(/-/g, " "))}</button>`).join("")}</div></div></div>` : "");
    } catch (err) { if (id === view) fail(err, url(s.slug)); }
  }

  const btn = (f, kind) => {
    const v = ok(f.viewer), dl = ok(f.download);
    return `<span class="pf-file"><a class="pf-view" href="${e(v || dl)}" target="_blank" rel="noopener noreferrer" title="${e(f.title)}">${e(TYPES[kind])}</a>${dl ? `<a class="pf-dl" href="${e(dl)}" rel="noopener noreferrer" aria-label="Download ${e(TYPES[kind])}" title="Download">↓</a>` : ""}</span>`;
  };
  const ORDER = ["qp", "ms", "in", "ci", "sf", "sp", "sm"];
  const filesHtml = g => (g.rows.length ? `<div class="pf-papers">${g.rows.map(([v, t]) => `<div class="pf-row"><b class="pf-paper">Paper ${e(v)}</b><div class="pf-files">${ORDER.filter(k => t[k]).flatMap(k => t[k].map(f => btn(f, k))).join("")}</div></div>`).join("")}</div>` : "")
    + (g.whole.length ? `<h4 class="pf-h">Whole-session files</h4><div class="pf-papers"><div class="pf-row"><div class="pf-files">${g.whole.map(({ f, type }) => btn(f, type)).join("")}</div></div></div>` : "");

  // Loads every specimen session of the open subject (newest first, at most 8) into one list.
  async function drawAllSpecimens(box, list) {
    const id = view, picks = list.slice(0, 8);
    box.innerHTML = `<p class="muted pf-load">Loading specimen papers…</p>`;
    const parts = [];
    for (const sess of picks) {
      try {
        const g = groupFiles((await api(sess.slug)).files);
        if (id !== view) return;
        if (g.rows.length || g.whole.length) parts.push(`<h4 class="pf-h">${e(sess.label.replace(/-/g, " "))} ${ext(url(sess.slug), "PapaCambridge")}</h4>${filesHtml(g)}`);
      } catch { parts.push(`<h4 class="pf-h">${e(sess.label.replace(/-/g, " "))}</h4><div class="empty">Couldn't load this one. ${ext(url(sess.slug), "Open it on PapaCambridge")}</div>`); }
    }
    box.innerHTML = (parts.join("") || `<div class="empty">No specimen files are listed for this subject.</div>`)
      + (list.length > picks.length ? `<p class="fine-print">Showing the newest ${picks.length} of ${list.length} specimen sets. Use the chips above for the rest.</p>` : "");
  }

  async function drawSession() {
    const s = S.subject, sess = S.session, label = sess.label.replace(/-/g, " "), id = ++view;
    root.innerHTML = crumbs([["Subjects", "home"], [`${s.name} ${s.code}`, "subject"], [label, ""]]) + `<p class="muted pf-load">Loading papers…</p>`;
    try {
      const d = await api(sess.slug), g = groupFiles(d.files);
      if (id !== view) return;
      if (!g.rows.length && !g.whole.length) return root.innerHTML = crumbs([["Subjects", "home"], [`${s.name} ${s.code}`, "subject"], [label, ""]]) + `<div class="empty">No files listed for this session. ${ext(url(sess.slug), "Open it on PapaCambridge")}</div>`;
      const pool = (isSpecimen(sess) ? S.spec : S.list) || [];
      const i = pool.findIndex(x => x.slug === sess.slug), newer = i > 0 ? pool[i - 1] : null, older = i >= 0 && i < pool.length - 1 ? pool[i + 1] : null;
      const nav = (x, pre, post) => x ? `<button type="button" class="pf-chip" data-sess="${e(x.slug)}" data-label="${e(x.label)}">${pre}${e(x.label.replace(/-/g, " "))}${post}</button>` : "";
      root.innerHTML = crumbs([["Subjects", "home"], [`${s.name} ${s.code}`, "subject"], [label, ""]])
        + `<div class="pf-sessbar"><h3 class="pf-title">${e(s.name)} ${e(s.code)} <small>${e(label)}${isSpecimen(sess) ? " · specimen" : ""}</small></h3><div class="pf-nav">${nav(newer, "← ", "")}${nav(older, "", " →")}</div></div>`
        + filesHtml(g)
        + `<p class="fine-print">Files open on PapaCambridge (a third-party site). Tap the name to view a paper, or ↓ to download. ${ext(url(sess.slug), "Open this session on PapaCambridge")} ${officialLink(s)}</p>`;
    } catch (err) { if (id === view) fail(err, url(sess.slug)); }
  }

  function fail(err, href) {
    const s = S.subject;
    root.innerHTML = crumbs([["Subjects", "home"], ...(s ? [[`${s.name} ${s.code}`, S.session ? "subject" : ""]] : [])])
      + `<div class="empty">${e(err.message)}<br><br>${ext(href, "Open this page on PapaCambridge instead")} ${s ? officialLink(s) : ""}</div>`;
  }

  root.addEventListener("click", ev => {
    const t = ev.target.closest("button"); if (!t) return;
    if (t.dataset.lvl) { S.level = t.dataset.lvl; return drawHome(); }
    if (t.dataset.new !== undefined) {
      const u = NEW[+t.dataset.new], subj = u && byslug(u.slug); if (!subj) return;
      S.subject = subj; remember(subj);
      if (u.sess) { S.session = { slug: u.sess.slug, label: u.sess.label }; return drawSession(); }
      return drawSubject();
    }
    if (t.dataset.open) { S.subject = byslug(t.dataset.open); remember(S.subject); return drawSubject(); }
    if (t.dataset.allspec) { t.disabled = true; return drawAllSpecimens($("#pfSpec"), S.spec || []); }
    if (t.dataset.sess) { S.session = { slug: t.dataset.sess, label: t.dataset.label }; return drawSession(); }
    if (t.dataset.go === "home") return drawHome();
    if (t.dataset.go === "subject") return drawSubject();
  });
  drawHome(false);
  // Lets other parts of the site (the Overview "Your subjects" shortcuts) open the finder on a search.
  window.PapaFinder.search = q => { S.level = "all"; S.q = String(q || ""); drawHome(false); };

  // Fresh data from the daily sync (silently skipped if the sync isn't set up).
  const atHome = () => !S.subject && !S.session;
  fetch("/api/directory").then(r => r.json()).then(d => {
    if (!d || !d.levels) return;
    let added = 0;
    d.levels.forEach(L => { const mine = levelById(L.id); if (!mine) return;
      L.items.forEach(([name, code, slug, nc]) => { const have = ALL.find(s => s.slug === slug);
        if (!have) { mine.items.push([name, code, slug, nc]); ALL.push({ name, code, slug, nc: !!nc, level: L.id }); added++; }
        else if (have.nc && !nc) { have.nc = false; added++; } }); });
    if (added && atHome()) drawHome(false);
  }).catch(() => {});
  fetch("/api/updates").then(r => r.json()).then(d => {
    if (!d || !Array.isArray(d.updates) || !d.updates.length) return;
    NEW = d.updates; if (atHome() && !S.q.trim()) drawHome(false);
  }).catch(() => {});
})();
