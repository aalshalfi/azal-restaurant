import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";

const root = new URL("../", import.meta.url);
const pages = readdirSync(root).filter((f) => f.endsWith(".html")).sort();

function localAssets(html) {
  const out = [];
  for (const m of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
    const url = m[1];
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(url)) continue;
    const [path, query = ""] = url.split("?");
    if (!/\.(?:js|css)$/.test(path)) continue;
    out.push({ url, path, version: (query.match(/(?:^|&)v=([\w-]+)/) || [])[1] });
  }
  return out;
}

test("there are html pages to check", () => {
  assert.ok(pages.length >= 9, pages.join(","));
});

test("every local .js/.css reference on every page carries a ?v= version", () => {
  for (const p of pages) {
    const assets = localAssets(readFileSync(new URL(p, root), "utf8"));
    assert.ok(assets.length > 0, `${p} has no local assets`);
    for (const a of assets) assert.ok(a.version, `${p}: ${a.url} has no ?v= version`);
  }
});

test("every local asset points at a file that exists", () => {
  for (const p of pages)
    for (const a of localAssets(readFileSync(new URL(p, root), "utf8")))
      assert.ok(existsSync(new URL(a.path, root)), `${p}: ${a.path} is missing`);
});

test("all pages and all assets share one release version", () => {
  const seen = [];
  for (const p of pages)
    for (const a of localAssets(readFileSync(new URL(p, root), "utf8"))) seen.push({ page: p, ...a });
  const counts = new Map();
  for (const a of seen) counts.set(a.version, (counts.get(a.version) || 0) + 1);
  const release = [...counts.entries()].sort((x, y) => y[1] - x[1])[0][0];
  for (const a of seen) {
    assert.equal(a.version, release, `${a.page}: ${a.url} is not on release ${release}`);
  }
});

test("the same asset has the same version wherever it is used", () => {
  const byAsset = new Map();
  for (const p of pages)
    for (const a of localAssets(readFileSync(new URL(p, root), "utf8"))) {
      if (!byAsset.has(a.path)) byAsset.set(a.path, new Set());
      byAsset.get(a.path).add(a.version);
    }
  for (const [path, versions] of byAsset) assert.equal(versions.size, 1, `${path} has versions ${[...versions]}`);
});
