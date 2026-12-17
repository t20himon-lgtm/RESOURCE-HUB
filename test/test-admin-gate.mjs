// Members and guests must never get any admin UI. Run: node test/test-admin-gate.mjs
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

// 1. The static page and the always-loaded scripts contain no admin UI at all.
const index = readFileSync("public/index.html", "utf8");
for (const needle of ['id="page-admin"', 'data-page="admin"', "pdbAdmin", "sync dashboard", "Admin review", "Member / Admin"])
  assert.equal(index.includes(needle), false, `index.html must not contain "${needle}"`);
for (const file of ["public/app.js", "public/paperdb.js", "public/profile.js", "public/auth.js"]) {
  const code = readFileSync(file, "utf8");
  for (const needle of ["reviewList", "pdbForm", "pdbImport", "Open PapaCambridge sync dashboard"])
    assert.equal(code.includes(needle), false, `${file} must not contain "${needle}"`);
}

// 2. admin-tools.js only mounts for an admin, and removes everything again on sign-out / demotion.
const inserted = [], removed = [];
const node = () => ({ classList: { contains: () => false }, insertAdjacentHTML: (where, html) => inserted.push(html), remove: () => removed.push(1), innerHTML: "", hidden: false });
const ctx = {
  document: { querySelector: () => node(), addEventListener() {}, removeEventListener() {} },
  location: { hash: "" }, titles: {}, showPage() {}, boards: [], portals: [], esc: String, safeUrl: String, toast() {},
  window: {}, console
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync("public/admin-tools.js", "utf8"), ctx);
const A = ctx.LevelupAdmin;
assert.ok(A, "LevelupAdmin should be defined");

A.sync({ user: { id: "u1" }, profile: { role: "member" } });
A.sync({ user: null, profile: null });
assert.equal(inserted.length, 0, "members and guests get nothing injected");
assert.equal(Object.keys(ctx.titles).length, 0);

A.sync({ user: { id: "u2" }, profile: { role: "admin" } });
assert.equal(inserted.length, 3, "admin gets the menu item, the page and the paper tools");
assert.equal(typeof ctx.titles.admin, "string");

A.sync({ user: { id: "u2" }, profile: { role: "member" } });   // demoted or switched account
assert.equal(removed.length >= 3, true, "admin UI is removed again");
assert.equal("admin" in ctx.titles, false);

console.log("Admin gate tests passed: members never receive admin UI.");
