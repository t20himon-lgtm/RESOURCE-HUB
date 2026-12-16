// Parses PapaCambridge listing pages into JSON. Used by worker.js (/api/papa) and unit-testable on its own.
export const PC = "https://pastpapers.papacambridge.com";
const ent = s => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ");
const text = h => ent(h.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

export function parsePage(html, slug) {
  const pageUrl = `${PC}/papers/caie/${slug}`;
  const baseTag = /<base\b[^>]*\bhref=["']([^"']+)["']/i.exec(html);
  let base = pageUrl; try { if (baseTag) base = new URL(baseTag[1], pageUrl).href; } catch {}
  const abs = h => { try { const u = new URL(ent(h), base); return u.origin === PC ? u : null; } catch { return null; } };
  const title = text((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [, ""])[1]);
  const sessions = [], files = [], seenS = new Set(), seenF = new Set();
  let cur = null;
  const re = /<a\b[^>]*?\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const u = abs(m[1]); if (!u) continue;
    const label = text(m[2]), p = u.pathname;
    if (p.startsWith("/viewer/caie/")) {
      if (/^(view file|download file|fullscreen|download|view in full)$/i.test(label) || seenF.has(u.href)) { continue; }
      seenF.add(u.href); cur = { title: label, viewer: u.href, download: "", file: "" }; files.push(cur);
    } else if (/download_file\.php$/i.test(p)) {
      const f = u.searchParams.get("files") || "";
      if (cur && !cur.download && f.startsWith(PC + "/")) { cur.download = u.href; cur.file = decodeURIComponent(f.split("/").pop() || ""); }
    } else if (p.startsWith(`/papers/caie/${slug}-`) && label && !seenS.has(p)) {
      seenS.add(p); sessions.push({ label, slug: p.slice("/papers/caie/".length) });
    }
  }
  return { slug, title, sessions, files: files.filter(f => f.download || f.viewer) };
}
