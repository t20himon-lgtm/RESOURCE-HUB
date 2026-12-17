// Sign-in, sign-up, password reset, Google login and profile editing (Supabase).
//
// Other scripts rely on three things this file provides:
//   window.levelupReady      Promise resolved after the first auth state is known
//   window.levelupAuthState  { user, profile, profileError, ready }
//   "levelup-auth" event     fired when the signed-in user or their profile changes
//   window.levelupDb         the Supabase client (null when login is not configured)
//   window.levelupAuth       { saveProfile(patch), openSignIn() }   (profile.js builds the customise dialog on top)
(() => {
  const $ = s => document.querySelector(s);
  const dlg = $("#authDialog"), msg = $("#authMsg"), form = $("#authForm");

  let resolveReady;
  window.levelupReady = new Promise(resolve => { resolveReady = resolve; });
  window.levelupAuthState = { user: null, profile: null, profileError: "", ready: false };
  window.levelupDb = null;

  let db = null, user = null, profile = null, profileError = "", mode = "in", lastEmitted = "";
  const home = location.origin + "/";
  const say = text => { msg.textContent = text; };
  const fallbackProfile = u => ({ id: u.id, display_name: u.user_metadata?.full_name || "", role: "member" });

  // Customisation fields. They live in Supabase when sql/schema.sql has been re-run; otherwise they are kept in
  // this browser so the feature still works (see saveProfile).
  const BASE_COLS = "id, display_name, role";
  const EXTRA_KEYS = ["bio", "avatar_color", "avatar_emoji", "study_level", "exam_board", "subjects", "exam_date", "accent"];
  const COLS = BASE_COLS + ", " + EXTRA_KEYS.join(", ");
  const missingColumn = error => /42703|PGRST204|schema cache|column .* does not exist/i.test(`${error?.code || ""} ${error?.message || ""}`);
  const localKey = id => `levelup_prefs_${id}`;
  const readLocal = id => { try { const v = JSON.parse(localStorage.getItem(localKey(id))); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
  const writeLocal = (id, v) => { try { localStorage.setItem(localKey(id), JSON.stringify(v)); } catch {} };
  let extras = true;   // false when the database has no customisation columns yet

  function setMode(next) {
    mode = next;
    $("#authTitle").textContent = { in: "Sign in", up: "Create account", new: "Set a new password" }[next];
    $("#authSubmit").textContent = { in: "Sign in", up: "Create account", new: "Save password" }[next];
    $("#authSwitch").textContent = next === "in" ? "New here? Create an account" : "Have an account? Sign in";
    $("#googleBtn").hidden = $("#authSwitch").hidden = $("#guestBtn").hidden = next === "new";
    $("#forgotBtn").hidden = next !== "in";
    $("#emailField").hidden = next === "new";
    $("#authEmail").required = next !== "new";
    $("#authPass").autocomplete = next === "in" ? "current-password" : "new-password";
    $("#authPass").minLength = next === "in" ? 1 : 8;
    say("");
  }

  // Updates the sidebar / top bar. Cheap, no network.
  function paint() {
    const name = user ? (profile?.display_name || user.user_metadata?.full_name || user.email) : "Guest learner";
    const role = user ? (profile?.role || "member") : null;
    $("#accountInitial").textContent = $("#sideAvatar").textContent = (name || "G")[0].toUpperCase();
    $("#accountLabel").textContent = user ? "Account" : "Sign in";
    $("#accountBtn").title = user ? "Open account profile" : "Sign in";
    $("#sideName").textContent = name;
    $("#sideStatus").textContent = user ? `${role === "admin" ? "Admin" : "Member"} · ${profile?.study_level || "signed in"}` : "Free access";
    $("#profileEditBtn").hidden = !user;
    window.dispatchEvent(new Event("levelup-paint"));   // profile.js adds the avatar colour / emoji
  }

  // Tells the rest of the page who is signed in. De-duplicated so token refreshes
  // and tab re-focus events do not re-render everything.
  function emit(force = false) {
    const signature = `${user?.id || ""}|${JSON.stringify(profile || {})}`;
    if (!force && window.levelupAuthState.ready && signature === lastEmitted) return;
    lastEmitted = signature;
    window.levelupUser = user;
    window.levelupAuthState = { user, profile, profileError, profileExtras: extras, ready: true };
    window.dispatchEvent(new CustomEvent("levelup-auth", { detail: { user, profile, profileError } }));
    resolveReady(window.levelupAuthState);
  }

  async function loadProfile(currentUser) {
    profileError = "";
    try {
      let result = await db.from("profiles").select(COLS).eq("id", currentUser.id).maybeSingle();
      if (result.error && missingColumn(result.error)) {
        extras = false;
        result = await db.from("profiles").select(BASE_COLS).eq("id", currentUser.id).maybeSingle();
      } else if (!result.error) extras = true;
      const { data, error } = result;
      if (error) throw error;
      if (!data) profileError = "No profile row exists for this account yet. Run sql/schema.sql in Supabase (it back-fills missing profiles).";
      profile = data || fallbackProfile(currentUser);
      if (!extras) profile = { ...profile, ...readLocal(currentUser.id) };
    } catch (error) {
      console.error("Profile lookup failed:", error.message);
      profileError = error.message || "Profile lookup failed.";
      profile = { ...fallbackProfile(currentUser), ...readLocal(currentUser.id) };
    }
  }

  // Saves display name + customisation. Returns { local } where local = true when the extras could only be kept in
  // this browser because the database columns do not exist yet.
  async function saveProfile(patch) {
    if (!user || !db) throw new Error("Sign in to edit your profile.");
    const display_name = patch.display_name;
    const extra = Object.fromEntries(EXTRA_KEYS.filter(k => k in patch).map(k => [k, patch[k]]));
    let local = !extras;
    if (extras) {
      const { data, error } = await db.from("profiles").upsert({ id: user.id, display_name, ...extra }, { onConflict: "id" }).select(COLS).single();
      if (!error) { profile = data; paint(); emit(); return { local: false }; }
      if (!missingColumn(error)) throw error;
      extras = false; local = true;
    }
    const { data, error } = await db.from("profiles").upsert({ id: user.id, display_name }, { onConflict: "id" }).select(BASE_COLS).single();
    if (error) throw error;
    writeLocal(user.id, extra);
    profile = { ...data, ...extra };
    paint(); emit(true);
    return { local };
  }
  window.levelupAuth = { saveProfile, openSignIn: () => openSignIn() };

  async function run(task) {
    if (!db) { say("Login isn’t set up yet. Add your Supabase URL and publishable key in Cloudflare Worker variables."); return false; }
    say("Please wait…");
    try {
      const { error } = await task();
      if (error) { say(error.message); return false; }
      return true;
    } catch { say("Couldn’t reach the login service. Check your connection and try again."); return false; }
  }

  function openSignIn() { form.reset(); setMode("in"); dlg.showModal(); if (!db) say("Login isn’t set up yet. Add your Supabase URL and publishable key in Cloudflare Worker variables."); }
  $("#accountBtn").onclick = () => { if (user) window.levelupOpenProfile?.(); else openSignIn(); };
  $("#guestBtn").onclick = () => dlg.close();
  $("#authClose").onclick = () => dlg.close();
  $("#authSwitch").onclick = () => setMode(mode === "in" ? "up" : "in");
  $("#googleBtn").onclick = () => run(() => db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: home } }));
  $("#forgotBtn").onclick = async () => {
    const email = $("#authEmail").value.trim();
    if (!email) return say("Enter your email first, then press Forgot password.");
    if (await run(() => db.auth.resetPasswordForEmail(email, { redirectTo: home }))) say("If that account exists, a password reset email will be sent.");
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const email = $("#authEmail").value.trim(), password = $("#authPass").value;
    let session = null;
    const ok = await run(async () => {
      if (mode === "new") return db.auth.updateUser({ password });
      if (mode === "in") return db.auth.signInWithPassword({ email, password });
      const result = await db.auth.signUp({ email, password, options: { emailRedirectTo: home } });
      session = result.data?.session || null;
      return result;
    });
    if (!ok) return;
    if (mode === "up" && !session) return say("Check your email to confirm your account, then sign in.");
    dlg.close(); say("");
  };

  $("#profileEditBtn").onclick = () => window.levelupOpenProfile?.();

  // First-time visitors get the sign-in dialog once; "Continue as guest" remembers the choice.
  dlg.addEventListener("close", () => { if (!user) try { localStorage.setItem("levelup_guest", "1"); } catch {} });
  function welcome() {
    let guest; try { guest = localStorage.getItem("levelup_guest"); } catch {}
    if (db && !user && !guest && !dlg.open) openSignIn();
  }

  async function init() {
    const { supabaseUrl, supabaseKey } = window.LEVELUP_CONFIG || {};
    if (!supabaseUrl || !supabaseKey) { paint(); emit(true); return; }
    try { await window.levelupSdk; }
    catch { say("The login library could not load. Check your connection and reload the page."); paint(); emit(true); return; }

    db = window.supabase.createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    window.levelupDb = db;

    db.auth.onAuthStateChange((event, session) => {
      user = session?.user || null;
      if (event === "PASSWORD_RECOVERY") { form.reset(); setMode("new"); if (!dlg.open) dlg.showModal(); }
      // Never await Supabase calls inside this callback (it can deadlock the client); defer instead.
      setTimeout(async () => {
        if (!user) { profile = null; profileError = ""; paint(); emit(); }
        else {
          paint();
          if (!profile || profile.id !== user.id || event === "USER_UPDATED" || event === "INITIAL_SESSION") await loadProfile(user);
          paint(); emit();
        }
        if (event === "INITIAL_SESSION") welcome();
      }, 0);
    });
  }

  setMode("in");
  paint();
  init();
})();
