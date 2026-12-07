// #70: our own Supabase Auth emails (owner-approved concept 2026-12-07). Pins: the link goes to OUR site's member page with
// the token hash (never Supabase's ConfirmationURL), each template uses the type auth.js accepts, the AZAL palette and logo,
// the 1-hour single-use note, and nothing a template engine could leave half-filled.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f) => readFileSync(new URL(`../supabase/templates/${f}`, import.meta.url), "utf8");
const LINK_TYPES = /const LINK_TYPES = (\[[^\]]+\])/.exec(readFileSync(new URL("../auth.js", import.meta.url), "utf8"))[1];

for (const [file, type, button] of [["confirmation.html", "email", "Confirm my email"], ["recovery.html", "recovery", "Choose a new password"]]) {
  test(`${file}: links to our site with the token hash, type ${type}`, () => {
    const h = read(file);
    assert.ok(!/ConfirmationURL|supabase\.co/i.test(h.replace(/<!--[\s\S]*?-->/g, "")), "no Supabase link in the email body");
    const hrefs = [...h.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(hrefs.length, 2, "button + fallback link");
    for (const u of hrefs) assert.equal(u, `{{ .SiteURL }}/member.html#token_hash={{ .TokenHash }}&amp;type=${type}`);
    assert.ok(JSON.parse(LINK_TYPES).includes(type), "auth.js accepts this type");
    assert.match(h, new RegExp(`>${button}</a>`));
    assert.match(h, /works once and expires in 1 hour/);
    assert.match(h, /src="\{\{ \.SiteURL \}\}\/assets\/email\/azal-logo-email\.png"/);
    for (const c of ["#42220E", "#914820", "#F8F1E7"]) assert.ok(h.includes(c), c);
    assert.ok(!/\{\{(?! \.SiteURL \}\}| \.TokenHash \}\})/.test(h), "only SiteURL and TokenHash variables");
  });
}
