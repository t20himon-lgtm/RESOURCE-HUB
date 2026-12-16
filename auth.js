(() => {
  const $ = s => document.querySelector(s);
  const dlg = $("#authDialog"), msg = $("#authMsg"), form = $("#authForm");
  const { supabaseUrl, supabaseKey } = window.LEVELUP_CONFIG || {};
  const db = supabaseUrl && supabaseKey && window.supabase ? window.supabase.createClient(supabaseUrl, supabaseKey) : null;
  const home = location.origin + location.pathname;
  let user = null, mode = "in";
  window.levelupDb = db;
  const say = t => { msg.textContent = t; };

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
    window.dispatchEvent(new CustomEvent("levelup-auth", { detail: { user } }));
    const name = user ? (user.user_metadata?.full_name || user.email) : "Guest";
    const initial = name[0].toUpperCase();
    $("#accountInitial").textContent = $("#sideAvatar").textContent = initial;
    $("#accountLabel").textContent = user ? "Sign out" : "Sign in";
    $("#accountBtn").title = user ? "Signed in as " + user.email + ". Click to sign out." : "Sign in";
    $("#sideName").textContent = user ? name : "Guest learner";
    $("#sideStatus").textContent = user ? "Signed in" : "Free access";
  }

  const ready = () => db || (say("Login isn’t set up yet. Add your Supabase URL and key in config.js."), false);

  async function run(task) {
    if (!ready()) return;
    say("Please wait…");
    try {
      const { error } = await task();
      if (error) say(error.message);
      return !error;
    } catch { say("Couldn’t reach the login service. Check your connection and try again."); }
  }

  $("#accountBtn").onclick = async () => {
    if (user) { const { error } = await db.auth.signOut(); toast(error ? error.message : "Signed out"); return; }
    openSignIn();
  };
  const openSignIn = () => { form.reset(); setMode("in"); dlg.showModal(); ready(); };
  dlg.addEventListener("close", () => { if (!user) try { localStorage.setItem("levelup_guest", "1"); } catch {} });
  function welcome() {
    let guest;
    try { guest = localStorage.getItem("levelup_guest"); } catch {}
    if (!user && !guest && !dlg.open) openSignIn();
  }
  $("#guestBtn").onclick = () => dlg.close();
  $("#authClose").onclick = () => dlg.close();
  $("#authSwitch").onclick = () => setMode(mode === "in" ? "up" : "in");
  $("#googleBtn").onclick = () => run(() => db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: home } }));
  $("#forgotBtn").onclick = async () => {
    const email = $("#authEmail").value.trim();
    if (!email) return say("Enter your email first, then press Forgot password.");
    if (await run(() => db.auth.resetPasswordForEmail(email, { redirectTo: home }))) say("Check your email for a reset link.");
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
    toast(mode === "new" ? "Password saved" : "Signed in");
  };

  db?.auth.onAuthStateChange((event, session) => {
    user = session?.user || null;
    render();
    if (event === "INITIAL_SESSION") welcome();
    if (event === "PASSWORD_RECOVERY") { form.reset(); setMode("new"); if (!dlg.open) dlg.showModal(); }
  });
  if (!db) welcome();
})();
