// Loads the Supabase browser SDK once, trying several CDNs in order.
// Exposes window.levelupSdk: a Promise that resolves to `window.supabase`
// or rejects if every CDN fails. Pages simply do: levelupSdk.then(...)
(() => {
  const VERSION = "2.120.1";
  const SOURCES = [
    `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@${VERSION}/dist/umd/supabase.js`,
    `https://unpkg.com/@supabase/supabase-js@${VERSION}/dist/umd/supabase.js`,
    `https://cdnjs.cloudflare.com/ajax/libs/supabase-js/${VERSION}/umd/supabase.min.js`
  ];

  const loadScript = src => new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    el.onload = () => (window.supabase && window.supabase.createClient ? resolve() : reject(new Error("SDK missing after load")));
    el.onerror = () => { el.remove(); reject(new Error("Failed to load " + src)); };
    document.head.appendChild(el);
  });

  window.levelupSdk = (async () => {
    if (window.supabase && window.supabase.createClient) return window.supabase;
    let lastError;
    for (const src of SOURCES) {
      try { await loadScript(src); return window.supabase; }
      catch (error) { lastError = error; }
    }
    throw lastError || new Error("The Supabase client could not be loaded.");
  })();
  // Avoid "unhandled rejection" noise; consumers handle failure themselves.
  window.levelupSdk.catch(() => {});
})();
