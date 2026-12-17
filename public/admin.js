// Admin dashboard: Supabase sign-in + Admin-role gate, sync status, and protected manual sync batches.
// The browser check is only a convenience. The Worker re-verifies the session and role on every batch,
// and Supabase Row Level Security protects the data itself.
(() => {
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

  let client = null;
  let handledUser = "";       // avoids re-running the role check for token refreshes
  let busy = false, stopRequested = false, refreshing = false;

  // ---------------------------------------------------------------- helpers
  const setMessage = (text, kind = "") => { $("message").textContent = text; $("message").className = `status ${kind}`; };

  function showGate({ title, message, form = false, signOut = false }) {
    $("dashboard").hidden = true;
    $("gate").hidden = false;
    $("gateTitle").textContent = title;
    $("gateMessage").textContent = message;
    $("signinForm").hidden = !form;
    $("gateSignOut").hidden = !signOut;
  }

  async function api(path, { method = "GET", token = "", timeout = 20000 } = {}) {
    let response;
    try {
      response = await fetch(path, {
        method, cache: "no-store",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        signal: AbortSignal.timeout(timeout)
      });
    } catch (error) {
      if (error?.name === "TimeoutError" || error?.name === "AbortError") throw new Error("The request took too long. Try again in a moment.");
      throw new Error("Could not reach the server. Check your connection.");
    }
    let data;
    try { data = await response.json(); }
    catch { throw new Error(`Server returned HTTP ${response.status} with an unreadable response.`); }
    if (!response.ok && response.status !== 207) throw new Error(data.error || `Request failed (${response.status}).`);
    return data;
  }

  // ---------------------------------------------------------------- dashboard rendering
  function renderFeed(items = []) {
    $("count").textContent = items.length;
    $("feedCount").textContent = `Showing ${items.length} update${items.length === 1 ? "" : "s"}`;
    if (!items.length) {
      $("feed").innerHTML = '<div class="empty">No new items have been recorded yet. The first pass creates a baseline.</div>';
      return;
    }
    $("feed").innerHTML = items.map(item => {
      const links = (Array.isArray(item.links) ? item.links : []).filter(link => {
        try { return new URL(link.view).protocol === "https:"; } catch { return false; }
      });
      let sourceUrl = "";
      try { const parsed = new URL(item.url); if (parsed.protocol === "https:") sourceUrl = parsed.href; } catch {}
      const when = item.t ? new Date(item.t).toLocaleString() : "";
      return `<article class="item">
        <div class="item-head"><span class="tag">${esc(item.kind || "update")}${item.older ? " · older session" : ""}</span><span class="small">${esc(when)}</span></div>
        <p>${esc(item.text || "New resource discovered")}</p>
        ${sourceUrl ? `<a href="${esc(sourceUrl)}" target="_blank" rel="noopener noreferrer">Open source ↗</a>` : ""}
        ${links.map(link => `<p><a href="${esc(new URL(link.view).href)}" target="_blank" rel="noopener noreferrer">${esc(link.title || "View file")} ↗</a></p>`).join("")}
      </article>`;
    }).join("");
  }

  function renderHealth(health) {
    const chip = (ok, label) => `<span class="chip ${ok ? "ok" : "fail"}">${ok ? "✓" : "✗"} ${label}</span>`;
    $("health").innerHTML = health
      ? chip(health.kv, "KV storage (PAPA_KV)") + chip(health.supabaseUrl, "SUPABASE_URL") + chip(health.supabaseKey, "SUPABASE_ANON_KEY")
      : '<span class="chip fail">Health check unavailable</span>';
  }

  async function refresh(quiet = false) {
    if (refreshing) return;
    refreshing = true;
    try {
      const [data, health] = await Promise.all([api("/api/updates"), api("/api/health").catch(() => null)]);
      renderHealth(health);
      $("enabled").textContent = data.enabled ? "Connected" : "Not configured";
      $("enabled").className = data.enabled ? "good" : "bad";
      const state = data.state || {};
      const total = Math.max(0, Number(state.total) || 0);
      const cursor = Math.max(0, Number(state.cursor) || 0);
      const percent = total ? Math.min(100, Math.round(cursor / total * 100)) : 0;
      $("total").textContent = total || "—";
      $("cursor").textContent = `${cursor} / ${total || "—"}`;
      $("percent").textContent = total ? `${percent}%` : "—";
      $("progress").style.width = `${percent}%`;
      $("lastRun").textContent = state.lastRun ? new Date(state.lastRun).toLocaleString() : "Not run yet";
      $("passDay").textContent = state.passDay || "—";
      $("lastError").textContent = state.lastError || "None reported";
      $("lastError").className = `status ${state.lastError ? "bad" : "good"}`;
      const deep = state.deep || {};
      $("deep").textContent = `Subject index ${Number(deep.i) || 0} · session index ${Number(deep.j) || 0} · cycle ${Number(deep.cycle) || 0}`;
      renderFeed(data.updates || []);
      if (!quiet && !busy) setMessage(data.enabled ? "Status loaded." : "PAPA_KV is not bound to this Worker, so sync storage is unavailable.", data.enabled ? "good" : "bad");
    } catch (error) {
      if (!quiet) setMessage(error.message || "Could not load dashboard status.", "bad");
    } finally { refreshing = false; }
  }

  // ---------------------------------------------------------------- sync batches
  function setBusy(on) {
    busy = on;
    $("run").disabled = $("runAll").disabled = $("refresh").disabled = on;
    $("stop").hidden = !on || !stopRequestedAllowed;
  }
  let stopRequestedAllowed = false;

  async function freshToken() {
    const { data, error } = await client.auth.getSession();   // auto-refreshes an expiring token
    if (error) throw error;
    if (!data?.session) throw new Error("Your session expired. Reload the page and sign in again.");
    return data.session.access_token;
  }

  async function runOneBatch() {
    return api("/api/sync", { method: "POST", token: await freshToken(), timeout: 120000 });
  }

  async function runBatches(maxBatches) {
    if (busy) return;
    stopRequested = false;
    stopRequestedAllowed = maxBatches > 1;
    setBusy(true);
    const totals = { checked: 0, newItems: 0, errors: 0 };
    try {
      for (let i = 1; i <= maxBatches; i++) {
        setMessage(maxBatches > 1 ? `Running batch ${i} of up to ${maxBatches}… (this can take a minute each)` : "Running sync batch… (this can take up to a minute)");
        const result = await runOneBatch();
        const errors = Array.isArray(result.errors) ? result.errors : [];
        totals.checked += Number(result.checked) || 0;
        totals.newItems += Number(result.newItems) || 0;
        totals.errors += errors.length;
        if (errors.length) $("lastError").textContent = errors.join(" · ");
        if (result.passDone || result.idle || stopRequested) break;
        if (!result.checked && !result.deepChecked) break;     // no progress: stop instead of spinning
      }
      setMessage(`${stopRequested ? "Stopped" : "Done"} · subjects checked ${totals.checked} · new items ${totals.newItems} · errors ${totals.errors}`, totals.errors ? "warning" : "good");
    } catch (error) {
      setMessage(error.message || "The sync batch failed.", "bad");
    } finally {
      setBusy(false);
      await refresh(true);   // quiet: keep the batch summary visible
    }
  }

  // ---------------------------------------------------------------- access control
  async function handleSession(session) {
    if (!session?.user) {
      handledUser = "";
      showGate({ title: "Admin sign-in", message: "Sign in with an administrator account to continue.", form: true });
      return;
    }
    if (handledUser === session.user.id && !$("dashboard").hidden) return;   // already showing the dashboard
    handledUser = session.user.id;
    showGate({ title: "Checking admin access…", message: "Verifying your role." });
    try {
      const { data: profile, error } = await client.from("profiles").select("role").eq("id", session.user.id).maybeSingle();
      if (error) throw new Error(`Could not read your profile: ${error.message}. Run sql/schema.sql in the Supabase SQL editor.`);
      if (!profile) {
        showGate({ title: "No profile found", message: "This account has no profile row yet. Run sql/schema.sql in Supabase (it back-fills missing profiles), then promote your account with sql/make-admin.sql.", signOut: true });
        return;
      }
      if (profile.role !== "admin") {
        showGate({ title: "Admin access required", message: `${session.user.email || "This account"} is a ${profile.role}. Promote it with sql/make-admin.sql in the Supabase SQL editor, or sign in with another account.`, signOut: true });
        return;
      }
      $("whoami").textContent = session.user.email || "Administrator";
      $("gate").hidden = true;
      $("dashboard").hidden = false;
      refresh();
    } catch (error) {
      handledUser = "";
      showGate({ title: "Could not verify access", message: error.message || "Unknown error.", form: true, signOut: true });
    }
  }

  async function init() {
    $("refresh").addEventListener("click", () => refresh());
    $("run").addEventListener("click", () => runBatches(1));
    $("runAll").addEventListener("click", () => runBatches(8));
    $("stop").addEventListener("click", () => { stopRequested = true; setMessage("Stopping after the current batch…", "warning"); });
    $("signOut").addEventListener("click", () => client?.auth.signOut());
    $("gateSignOut").addEventListener("click", () => client?.auth.signOut());

    const config = window.LEVELUP_CONFIG || {};
    if (!config.supabaseUrl || !config.supabaseKey) {
      showGate({ title: "Login is not configured", message: "Add SUPABASE_URL and SUPABASE_ANON_KEY (publishable/anon key only) under Cloudflare Worker > Settings > Variables and Secrets, then redeploy." });
      return;
    }
    try { await window.levelupSdk; }
    catch { showGate({ title: "Could not load the login library", message: "The Supabase client failed to load from every CDN. Check your connection or any ad/privacy blockers, then reload." }); return; }

    client = window.supabase.createClient(config.supabaseUrl, config.supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    $("signinForm").addEventListener("submit", async event => {
      event.preventDefault();
      const button = $("signinBtn");
      button.disabled = true;
      $("gateMessage").textContent = "Signing in…";
      try {
        const { error } = await client.auth.signInWithPassword({ email: $("email").value.trim(), password: $("password").value });
        if (error) throw error;
        $("password").value = "";
      } catch (error) {
        $("gateMessage").textContent = error.message || "Sign-in failed.";
      } finally { button.disabled = false; }
    });

    // INITIAL_SESSION, SIGNED_IN and SIGNED_OUT all arrive here. Defer Supabase calls out of the callback.
    client.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED") return;
      setTimeout(() => handleSession(session), 0);
    });
  }

  init();
})();
