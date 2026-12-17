// Profile customisation: avatar colour/emoji, bio, study level, board, subjects, exam date and accent colour.
// Data comes from auth.js (window.levelupAuthState) and is saved through window.levelupAuth.saveProfile().
(() => {
  const $ = s => document.querySelector(s);
  const dlg = $("#profileDialog"), form = $("#profileForm");
  if (!dlg || !form) return;

  const DEFAULT_ACCENT = "#9a83ff";
  const AVATAR_COLORS = ["#5c6be7", "#9a83ff", "#e0679a", "#f0b46d", "#72d6ae", "#65c9ee", "#e86a5f", "#8a96ad"];
  const ACCENTS = ["#9a83ff", "#65c9ee", "#72d6ae", "#f0b46d", "#ef7aa8", "#7c8cff", "#f2736b"];
  const EMOJIS = ["📚", "🎓", "🧠", "🚀", "🦉", "🔬", "➗", "💻", "🌍", "✏️", "🎯", "⚡", "🌱", "🎨", "🦊", "🐼"];
  const LEVELS = ["IGCSE", "O Level", "AS Level", "A Level", "IB Diploma", "AP"];
  const MAX_SUBJECTS = 6;

  const hex = v => /^#[0-9a-f]{6}$/i.test(v || "") ? v : "";
  const state = () => window.levelupAuthState || {};
  const prefsOf = p => ({
    bio: p?.bio || "", avatar_color: hex(p?.avatar_color), avatar_emoji: p?.avatar_emoji || "",
    study_level: LEVELS.includes(p?.study_level) ? p.study_level : "",
    exam_board: boards.some(b => b.id === p?.exam_board) ? p.exam_board : "",
    subjects: Array.isArray(p?.subjects) ? p.subjects.filter(s => typeof s === "string").slice(0, MAX_SUBJECTS) : [],
    exam_date: /^\d{4}-\d{2}-\d{2}$/.test(p?.exam_date || "") ? p.exam_date : "", accent: hex(p?.accent)
  });

  // ---------------------------------------------------------------- accent colour
  function applyAccent(color) {
    const value = hex(color) || DEFAULT_ACCENT;
    document.documentElement.style.setProperty("--accent", value);
    try { hex(color) ? localStorage.setItem("levelup_last_accent", value) : localStorage.removeItem("levelup_last_accent"); } catch {}
  }
  try { const last = localStorage.getItem("levelup_last_accent"); if (hex(last)) document.documentElement.style.setProperty("--accent", last); } catch {}  // no flash on reload

  // ---------------------------------------------------------------- helpers
  const firstName = name => String(name || "").trim().split(/\s+/)[0] || "there";
  function daysUntil(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const target = new Date(y, m - 1, d), now = new Date();
    return Math.ceil((target - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
  }
  const countdown = iso => {
    if (!iso) return "";
    const n = daysUntil(iso);
    if (Number.isNaN(n)) return "";
    if (n < 0) return "Exam date has passed";
    if (n === 0) return "Your exam is today. Good luck!";
    return `${n} day${n === 1 ? "" : "s"} until your exams`;
  };

  // ---------------------------------------------------------------- avatar + overview strip
  function paintAvatar(el, p) {
    if (!el) return;
    if (p.avatar_emoji) el.textContent = p.avatar_emoji;
    el.style.background = p.avatar_color || "";
    el.style.color = p.avatar_color ? "#fff" : "";
  }

  function openSubject(name) {
    location.hash = "papers";
    document.querySelector('#page-papers .hub-tabs [data-tab="caie"]')?.click();
    window.PapaFinder?.search?.(name);
    $("#papaDir")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderStrip(user, profile, p) {
    const strip = $("#meStrip"); if (!strip) return;
    if (!user) { strip.hidden = true; strip.innerHTML = ""; return; }
    const name = profile?.display_name || user.user_metadata?.full_name || user.email || "";
    const sub = [p.study_level, boards.find(b => b.id === p.exam_board)?.name].filter(Boolean).join(" · ");
    const left = countdown(p.exam_date);
    strip.hidden = false;
    strip.innerHTML = `<div class="me-top">
        <div class="avatar me-avatar" id="meAvatar">${esc((name || "G")[0].toUpperCase())}</div>
        <div class="me-text"><b>Welcome back, ${esc(firstName(name))}</b><small>${esc(p.bio || sub || "Add a bio, your subjects and exam date to personalise this space.")}</small></div>
        ${left ? `<span class="me-count">${esc(left)}</span>` : ""}
        <button type="button" class="secondary-btn" id="meEdit">Customise</button>
      </div>
      ${p.subjects.length ? `<div class="me-subjects" aria-label="Your subjects"><span>Your subjects</span>${p.subjects.map(s => `<button type="button" class="pf-chip" data-mysub="${esc(s)}">${esc(s)}</button>`).join("")}</div>` : ""}`;
    paintAvatar($("#meAvatar"), p);
  }
  $("#meStrip")?.addEventListener("click", e => {
    const chip = e.target.closest("[data-mysub]");
    if (chip) return openSubject(chip.dataset.mysub);
    if (e.target.closest("#meEdit")) openDialog();
  });

  function decorate() {
    const { user, profile } = state();
    const p = user ? prefsOf(profile) : prefsOf(null);
    if (user) { paintAvatar($("#sideAvatar"), p); paintAvatar($("#accountInitial"), p); }
    else for (const id of ["#sideAvatar", "#accountInitial"]) { const el = $(id); if (el) { el.style.background = ""; el.style.color = ""; } }
    if (!dlg.open) applyAccent(user ? p.accent : "");
    renderStrip(user, profile, p);
  }
  window.addEventListener("levelup-auth", decorate);
  window.addEventListener("levelup-paint", decorate);

  // ---------------------------------------------------------------- dialog
  let draft = prefsOf(null);
  const say = t => { $("#profileMsg").textContent = t; };

  const swatch = (list, current, attr) => list.map(c =>
    `<button type="button" class="pr-swatch${c === current ? " on" : ""}" style="--c:${c}" data-${attr}="${c}" aria-label="${c}" aria-pressed="${c === current}"></button>`).join("");

  function renderChoices() {
    $("#prColors").innerHTML = swatch(AVATAR_COLORS, draft.avatar_color, "color");
    $("#prAccents").innerHTML = swatch(ACCENTS, draft.accent, "accent");
    $("#prEmojis").innerHTML = EMOJIS.map(e => `<button type="button" class="pr-emoji${e === draft.avatar_emoji ? " on" : ""}" data-emoji="${e}" aria-pressed="${e === draft.avatar_emoji}">${e}</button>`).join("");
    $("#prSubjects").innerHTML = subjects.map(s => `<button type="button" class="pf-chip${draft.subjects.includes(s) ? " on" : ""}" data-subject="${esc(s)}" aria-pressed="${draft.subjects.includes(s)}">${esc(s)}</button>`).join("");
    $("#prSubCount").textContent = `${draft.subjects.length}/${MAX_SUBJECTS}`;
  }

  function renderPreview() {
    const { user, profile } = state();
    const name = $("#profileDisplayName").value.trim() || profile?.display_name || user?.email || "G";
    const av = $("#prAvatar");
    av.textContent = draft.avatar_emoji || name[0].toUpperCase();
    av.style.background = draft.avatar_color || "";
    $("#prMeta").textContent = [profile?.role === "admin" ? "Admin" : "Member", draft.study_level, boards.find(b => b.id === draft.exam_board)?.name].filter(Boolean).join(" · ");
    applyAccent(draft.accent);   // live preview; decorate() restores the saved colour if the dialog is cancelled
  }

  function selectTab(name) {
    dlg.querySelectorAll("[data-ptab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.ptab === name)));
    dlg.querySelectorAll("[data-pane]").forEach(pane => { pane.hidden = pane.dataset.pane !== name; });
  }

  function openDialog() {
    const { user, profile } = state();
    if (!user) return window.levelupAuth?.openSignIn();
    draft = prefsOf(profile);
    $("#profileEmail").value = user.email || "";
    $("#profileDisplayName").value = profile?.display_name || user.user_metadata?.full_name || "";
    $("#profileBio").value = draft.bio; $("#prBioCount").textContent = `${draft.bio.length}/160`;
    $("#profileLevel").value = draft.study_level; $("#profileBoard").value = draft.exam_board;
    $("#profileExamDate").value = draft.exam_date;
    selectTab("about"); renderChoices(); renderPreview(); say("");
    if (!dlg.open) dlg.showModal();
  }
  window.levelupOpenProfile = openDialog;

  $("#profileLevel").innerHTML += LEVELS.map(l => `<option>${l}</option>`).join("");
  $("#profileBoard").innerHTML += boards.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join("");

  dlg.addEventListener("click", e => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.ptab) return selectTab(t.dataset.ptab);
    if (t.dataset.color !== undefined) draft.avatar_color = draft.avatar_color === t.dataset.color ? "" : t.dataset.color;
    else if (t.dataset.accent !== undefined) draft.accent = draft.accent === t.dataset.accent ? "" : t.dataset.accent;
    else if (t.dataset.emoji !== undefined) draft.avatar_emoji = draft.avatar_emoji === t.dataset.emoji ? "" : t.dataset.emoji;
    else if (t.dataset.subject !== undefined) {
      const s = t.dataset.subject;
      if (draft.subjects.includes(s)) draft.subjects = draft.subjects.filter(x => x !== s);
      else if (draft.subjects.length >= MAX_SUBJECTS) return say(`Choose up to ${MAX_SUBJECTS} subjects.`);
      else draft.subjects = [...draft.subjects, s];
    } else if (t.id === "profileResetLook") draft.avatar_color = draft.avatar_emoji = draft.accent = "";
    else return;
    say(""); renderChoices(); renderPreview();
  });
  $("#profileBio").addEventListener("input", e => { $("#prBioCount").textContent = `${e.target.value.length}/160`; });
  $("#profileDisplayName").addEventListener("input", renderPreview);
  $("#profileLevel").addEventListener("change", e => { draft.study_level = e.target.value; renderPreview(); });
  $("#profileBoard").addEventListener("change", e => { draft.exam_board = e.target.value; renderPreview(); });
  $("#profileClose").onclick = () => dlg.close();
  dlg.addEventListener("close", decorate);   // drops any unsaved accent preview

  $("#profileSignOut").onclick = async () => {
    const { error } = await (window.levelupDb?.auth.signOut() ?? Promise.resolve({}));
    if (error) say(error.message); else { dlg.close(); toast("Signed out"); }
  };

  form.onsubmit = async event => {
    event.preventDefault();
    const display_name = $("#profileDisplayName").value.trim();
    if (display_name.length < 2 || display_name.length > 60) { selectTab("about"); return say("Display name must be between 2 and 60 characters."); }
    const bio = $("#profileBio").value.trim().slice(0, 160);
    const date = $("#profileExamDate").value;
    if (date && Number.isNaN(daysUntil(date))) { selectTab("study"); return say("Choose a valid exam date."); }
    const save = $("#profileSave"); save.disabled = true; say("Saving…");
    try {
      // Only profile fields are sent. The role is server-managed and can never be set from the browser.
      const result = await window.levelupAuth.saveProfile({
        display_name, bio: bio || null, avatar_color: draft.avatar_color || null, avatar_emoji: draft.avatar_emoji || null,
        study_level: draft.study_level || null, exam_board: draft.exam_board || null, subjects: draft.subjects,
        exam_date: date || null, accent: draft.accent || null
      });
      say(result.local
        ? "Saved on this device. Re-run sql/schema.sql in Supabase to sync your profile across devices."
        : "Profile updated successfully.");
      decorate();
    } catch (error) {
      say(error.message || "Could not save profile.");
    } finally { save.disabled = false; }
  };

  decorate();
})();
