// Sign-in, sign-up, password reset, Google login and profile editing (Supabase).
//
// Other scripts rely on three things this file provides:
//   window.levelupReady      Promise resolved after the first auth state is known
//   window.levelupAuthState  { user, profile, profileError, ready }
//   "levelup-auth" event     fired when the signed-in user or their profile changes
//   window.levelupDb         the Supabase client (null when login is not configured)
(() => {
  const $ = s => document.querySelector(s);
  const dlg = $("#authDialog"), msg = $("#authMsg"), form = $("#authForm");
  const profileDlg = $("#profileDialog"), profileForm = $("#profileForm");

  let resolveReady;
  window.levelupReady = new Promise(resolve => { resolveReady = resolve; });
  window.levelupAuthState = { user: null, profile: null, profileError: "", ready: false };
  window.levelupDb = null;

  let db = null, user = null, profile = null, profileError = "", mode = "in", lastEmitted = "";
  const home = location.origin + "/";
  const say = text => { msg.textContent = text; };
  const profileSay = text => { $("#profileMsg").textContent = text; };
  const fallbackProfile = u => ({ id: u.id, display_name: u.user_metadata?.full_name || "", role: "member" });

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
    $("#sideStatus").textContent = user ? `${role === "admin" ? "Admin" : "Member"} · signed in` : "Free access";
    $("#profileEditBtn").hidden = !user;
  }

  // Tells the rest of the page who is signed in. De-duplicated so token refreshes
  // and tab re-focus events do not re-render everything.
  function emit(force = false) {
    const signature = `${user?.id || ""}|${profile?.role || ""}|${profile?.display_name || ""}`;
    if (!force && window.levelupAuthState.ready && signature === lastEmitted) return;
    lastEmitted = signature;
    window.levelupUser = user;
    window.levelupAuthState = { user, profile, profileError, ready: true };
    window.dispatchEvent(new CustomEvent("levelup-auth", { detail: { user, profile, profileError } }));
    resolveReady(window.levelupAuthState);
  }

  async function loadProfile(currentUser) {
    profileError = "";
    try {
      const { data, error } = await db.from("profiles").select("id, display_name, role").eq("id", currentUser.id).maybeSingle();
      if (error) throw error;
      if (!data) profileError = "No profile row exists for this account yet. Run sql/schema.sql in Supabase (it back-fills missing profiles).";
      profile = data || fallbackProfile(currentUser);
    } catch (error) {
      console.error("Profile lookup failed:", error.message);
      profileError = error.message || "Profile lookup failed.";
      profile = fallbackProfile(currentUser);
    }
  }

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
  async function openProfile() {
    if (!user || !profileDlg) return;
    await loadProfile(user); paint();
    $("#profileEmail").value = user.email || "";
    $("#profileDisplayName").value = profile?.display_name || user.user_metadata?.full_name || "";
    $("#profileRole").value = profile?.role === "admin" ? "Admin" : "Member";
    profileSay("");
    profileDlg.showModal();
  }

  $("#accountBtn").onclick = () => { if (user) openProfile(); else openSignIn(); };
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

  $("#profileEditBtn").onclick = openProfile;
  $("#profileClose").onclick = () => profileDlg.close();
  $("#profileSignOut").onclick = async () => {
    const { error } = await db.auth.signOut();
    if (error) profileSay(error.message); else { profileDlg.close(); toast("Signed out"); }
  };
  profileForm.onsubmit = async event => {
    event.preventDefault();
    if (!user || !db) return;
    const display_name = $("#profileDisplayName").value.trim();
    if (display_name.length < 2 || display_name.length > 60) return profileSay("Display name must be between 2 and 60 characters.");
    const save = $("#profileSave"); save.disabled = true; profileSay("Saving…");
    try {
      // Only display_name is sent. Role is server-managed and cannot be edited here.
      const { data, error } = await db.from("profiles").upsert({ id: user.id, display_name }, { onConflict: "id" }).select("id, display_name, role").single();
      if (error) throw error;
      profile = data; paint(); emit(); profileSay("Profile updated successfully.");
    } catch (error) {
      profileSay(error.message || "Could not save profile. Run sql/schema.sql in Supabase first.");
    } finally { save.disabled = false; }
  };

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
