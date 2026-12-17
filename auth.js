const initializeAuth = () => {
  const $ = s => document.querySelector(s);
  const dlg = $("#authDialog"), msg = $("#authMsg"), form = $("#authForm");
  const profileDlg = $("#profileDialog"), profileForm = $("#profileForm");
  const { supabaseUrl, supabaseKey } = window.LEVELUP_CONFIG || {};
  const db = supabaseUrl && supabaseKey && window.supabase ? window.supabase.createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  }) : null;
  const home = location.origin + location.pathname;
  let user = null, profile = null, mode = "in";
  window.levelupDb = db;
  const say = t => { msg.textContent = t; };
  const profileSay = t => { $("#profileMsg").textContent = t; };

  function setMode(m) {
    mode = m;
    $("#authTitle").textContent = { in: "Sign in", up: "Create account", new: "Set a new password" }[m];
    $("#authSubmit").textContent = { in: "Sign in", up: "Create account", new: "Save password" }[m];
    $("#authSwitch").textContent = m === "in" ? "New here? Create an account" : "Have an account? Sign in";
    $("#googleBtn").hidden = $("#authSwitch").hidden = $("#guestBtn").hidden = m === "new";
    $("#forgotBtn").hidden = m !== "in";
    $("#emailField").hidden = m === "new";
    $("#authEmail").required = m !== "new";
    $("#authPass").autocomplete = m === "in" ? "current-password" : "new-password";
    $("#authPass").minLength = m === "in" ? 1 : 8;
    say("");
  }

  function render() {
    window.levelupUser = user;
    window.dispatchEvent(new CustomEvent("levelup-auth", { detail: { user, profile } }));
    const name = user ? (profile?.display_name || user.user_metadata?.full_name || user.email) : "Guest learner";
    const role = user ? (profile?.role || "member") : null;
    const initial = (name || "G")[0].toUpperCase();
    $("#accountInitial").textContent = $("#sideAvatar").textContent = initial;
    $("#accountLabel").textContent = user ? "Account" : "Sign in";
    $("#accountBtn").title = user ? "Open account profile" : "Sign in";
    $("#sideName").textContent = name;
    $("#sideStatus").textContent = user ? `${role === "admin" ? "Admin" : "Member"} · signed in` : "Free access";
    $("#profileEditBtn").hidden = !user;
  }

  async function loadProfile(currentUser) {
    if (!db || !currentUser) { profile = null; render(); return; }
    try {
      const { data, error } = await db.from("profiles").select("id, display_name, role").eq("id", currentUser.id).maybeSingle();
      if (error) throw error;
      profile = data || { id: currentUser.id, display_name: currentUser.user_metadata?.full_name || "", role: "member" };
    } catch (e) {
      console.error("Profile lookup failed:", e.message);
      profile = { id: currentUser.id, display_name: currentUser.user_metadata?.full_name || "", role: "member" };
    }
    render();
  }

  const ready = () => db || (say("Login isn’t set up yet. Add your Supabase URL and publishable/anon key in Cloudflare Worker variables."), false);
  async function run(task) {
    if (!ready()) return false;
    say("Please wait…");
    try {
      const { error } = await task();
      if (error) { say(error.message); return false; }
      return true;
    } catch { say("Couldn’t reach the login service. Check your connection and try again."); return false; }
  }

  const openSignIn = () => { form.reset(); setMode("in"); dlg.showModal(); ready(); };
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
  form.onsubmit = async e => {
    e.preventDefault();
    const email = $("#authEmail").value.trim(), password = $("#authPass").value;
    let session;
    const ok = await run(async () => {
      if (mode === "new") return db.auth.updateUser({ password });
      if (mode === "in") return db.auth.signInWithPassword({ email, password });
      const res = await db.auth.signUp({ email, password, options: { emailRedirectTo: home } });
      session = res.data.session;
      return res;
    });
    if (!ok) return;
    if (mode === "up" && !session) return say("Check your email to confirm your account, then sign in.");
    dlg.close();
    say("");
  };

  async function openProfile() {
    if (!user || !profileDlg) return;
    await loadProfile(user);
    $("#profileEmail").value = user.email || "";
    $("#profileDisplayName").value = profile?.display_name || user.user_metadata?.full_name || "";
    $("#profileRole").value = profile?.role === "admin" ? "Admin" : "Member";
    profileSay("");
    profileDlg.showModal();
  }
  $("#profileEditBtn").onclick = openProfile;
  $("#profileClose").onclick = () => profileDlg.close();
  $("#profileSignOut").onclick = async () => {
    const { error } = await db.auth.signOut();
    if (error) profileSay(error.message); else { profileDlg.close(); toast("Signed out"); }
  };
  profileForm.onsubmit = async e => {
    e.preventDefault();
    if (!user) return;
    const display_name = $("#profileDisplayName").value.trim();
    if (display_name.length < 2 || display_name.length > 60) return profileSay("Display name must be between 2 and 60 characters.");
    const save = $("#profileSave"); save.disabled = true; profileSay("Saving…");
    try {
      // Only display_name is sent. Role is server-managed and cannot be edited here.
      const { data, error } = await db.from("profiles").upsert({ id: user.id, display_name }, { onConflict: "id" }).select("id, display_name, role").single();
      if (error) throw error;
      profile = data; render(); profileSay("Profile updated successfully.");
    } catch (e) {
      profileSay(e.message || "Could not save profile. Run the supplied Supabase security SQL first.");
    } finally { save.disabled = false; }
  };

  dlg.addEventListener("close", () => { if (!user) try { localStorage.setItem("levelup_guest", "1"); } catch {} });
  function welcome() {
    let guest; try { guest = localStorage.getItem("levelup_guest"); } catch {}
    if (!user && !guest && !dlg.open) openSignIn();
  }
  db?.auth.onAuthStateChange((event, session) => {
    user = session?.user || null;
    if (!user) { profile = null; render(); }
    else { render(); setTimeout(() => loadProfile(user), 0); }
    if (event === "INITIAL_SESSION") welcome();
    if (event === "PASSWORD_RECOVERY") { form.reset(); setMode("new"); if (!dlg.open) dlg.showModal(); }
  });
  if (!db) { render(); welcome(); }
};

if (window.supabase?.createClient) initializeAuth();
else {
  window.addEventListener("levelup-supabase-ready", initializeAuth, { once: true });
  window.addEventListener("levelup-supabase-failed", () => {
    const message = document.querySelector("#authMsg");
    if (message) message.textContent = "The login library could not load. Check your connection and reload the page.";
  }, { once: true });
}
