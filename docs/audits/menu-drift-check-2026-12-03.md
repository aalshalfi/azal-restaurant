# Fallback menu drift check — 2026-12-03

**Report only. Nothing was changed.** Base: `origin/main` @ `458515e`.

## Headline

**No drift.** The shipped fallback menu (`menu.json` and `menu-data.js`) matches the real menu seed (`supabase/seed/azal-menu-real.sql`, plus `azal-menu-options.sql` for options) on every compared field: 45 items, 7 sections, 0 differences. `menu.json` and the document inside `menu-data.js` are identical.

Two things matter more than the zero:

1. **The "fallback" is not only a fallback.** It is the source the storefront renders from on every normal load. The database only overrides price and availability afterwards (see "Which source is authoritative").
2. **The zero only covers the repo.** Live database edits (admin menu manager, `0024`) are not visible here. Some of them cannot reach the storefront at all without a rebuild (see "Drift the repo cannot show").

## Method

- Independent comparison script (Python 3, Python regex + a string-aware SQL value scanner). It does **not** reuse `tools/build-menu.mjs`'s parser, so a shared parser bug cannot hide drift. The script is in the appendix.
- Compared per dish (matched by slug): `id`, section (category slug), `name` × en/fr/ar, `description` × 3, pronunciation × 3, story × 3, badge × 3, image path, price in cents, available flag, sort order; per section: name × 3 and sort order; per dish option groups (name × 3, required/min/max) and choices (name × 3, price delta, max quantity). Seed side: `insert into public.menu_items`, `branch_menu_items` (branch `ottawa`), `menu_categories`, option groups, options and `branch_option_prices`.
- Checked the generator and tests too: `node tools/build-menu.mjs --check` → "menu.json and menu-data.js match the seed"; `node --test tests/menu-source.test.mjs tests/menu-options.test.mjs` → 9/9 pass. CI runs `node --test tests/*.test.mjs`, which includes both.
- **The comparer was mutation-tested.** I copied the files and injected five changes (a price +1¢, an availability flag, a section move, an FR name edit, a deleted dish). It reported all 5 and nothing else. Run on the real files it reports 0.

## Result in numbers

| | Seed | Fallback |
|---|---|---|
| Sections | 7 | 7 |
| Items | 45 (`active = true` on all 45) | 45 |
| Items per section | appetizers 12, mains 11, breakfast 7, beverages 6, desserts 4, burritos 3, special-offers 2 | identical |
| Ottawa price rows | 45 | 45 prices equal |
| `available` | 45 × true | 45 × true |
| Option groups / choices | 41 / 113 (every choice has an Ottawa price) | 41 / 113, equal |
| Differences | | **0** |

## Drift, side by side

| Dish / section | Field | Seed | Fallback |
|---|---|---|---|
| — | — | — | — |

(No rows: there is no drift to list.)

## Not drift, but worth knowing

- The five provisional-only dishes (`lamb-haneeth`, `yemeni-fahsa`, `yemeni-saltah`, `sahawiq-fresh-bread`, `fresh-mango-juice`) are correctly absent from the fallback: the real seed retires them (`active = false`, `available = false`).
- The older `azal-menu-provisional.sql` still sits in `supabase/seed/` and disagrees with the real menu on shared dishes. It is not what the site ships, but running it by mistake would put old prices back:

| Dish | Provisional price | Real seed / fallback |
|---|---|---|
| `lamb-mandi` | $24.99 | $27.55 |
| `chicken-mandi` | $18.99 | $15.55 |
| `hummus` | $7.99 | $8.35 |
| `adeni-chai` | $3.99 | $4.75 |

  The real seed's own header says it should be run after, and that it retires the provisional-only rows. `staging-sample-menu.sql` (9 illustrative dishes, ids `a2a10000-…`) is a third, retired dataset.
- `menu.json` carries `"provisionalPrices": false`.

## Which source is authoritative on a normal load

| What | Authority | Evidence |
|---|---|---|
| Dish list, names, descriptions, stories, sections, images, options, sort order | **The shipped file** (`menu-data.js`, equal to `menu.json`). The database never changes these on the storefront. | `menu-source.js` `load()` primes from `window.AZAL_MENU_DOC` first; `refresh()` "never adds a dish" and only rewrites price and availability (lines ~118–121). |
| Price shown, sold-out flag, "orders paused" | **The database**, when reachable, read from `branch_menu_items` (and `branches` for the pause) by `refresh()`. Otherwise the shipped values. | `menu-source.js` `refresh()`; called on load, tab return, every minute, and when the cart opens. Skipped on localhost unless `AZAL_MENU_LIVE`. |
| What is actually charged and whether a dish can be ordered | **The database**, `place_order`: it prices from `branch_menu_items.price_cents` and refuses a dish unless `available and active`. | `0023` ~line 369–374 (`item_unavailable`); `menu-source.js` header. |
| First paint on a deployed page | Held until the live read finishes or 2.5 s pass, then the shipped menu shows. | `script.js` ~line 761 (`menuHeld`). |

When the database is unreachable: `refresh()` fails silently, the page shows the shipped prices as if live (with every dish "available"), and ordering fails at placement because `place_order` is the guard. The code does not tell the guest that the shown prices are possibly stale.

## Drift the repo cannot show (code reading, not reproduced)

These follow from the code. I did not run them against a database.

1. **Renames and description edits.** `azal_admin_menu_update_item` (`0024`, admin only) writes new names/descriptions into `menu_items`. The storefront never reads them back; it keeps the shipped text until `menu-data.js` is regenerated from the seed. The seed would then also have to be edited by hand, because the generator reads the seed, not the database.
2. **Retire a dish.** `azal_admin_menu_set_active` sets `menu_items.active` only. `refresh()` reads `branch_menu_items.available`, not `active`. A retired dish therefore keeps showing and looks orderable until checkout, where `place_order` refuses it (`item_unavailable`).
3. **New dishes** never appear without a release (by design, per the code comment).
4. **Option edits** (names, prices, extras) are not refreshed at all: `refresh()` reads no option tables. `place_order` reprices options from the database and refuses choices it does not offer, so a stale option price shows on the page but is not what gets charged.
5. `supabase/production-applied.txt` records an apply check on 2026-12-01: 45 items / 7 categories / 45 Ottawa available / 41 option groups, "the five runbook prices exact". That matches this report's counts, but it is a count check, not field-by-field.

## NOT verified

- Anything about the **live** production or staging database: current prices, availability, active flags, names. I had no database or credentials. This report says nothing about whether the live menu equals the seed.
- What `menu-data.js` the live site actually serves (cache, an older deploy). Only the repo file was compared.
- `MENU-DATA.md` (the owner's content source) against the seed: out of scope; the seed header says it was built from it.
- Section 4's "Drift the repo cannot show" is from reading code, not from running an admin edit.
- Browser rendering of the menu page.

## Appendix — comparer (scratch, not committed under `tests/`)

```python
import re, json, subprocess, sys, collections
import os
R = "<repo>/"
def tuples(sql, header_re):
    """Yield (columns, values) for each `insert into <header>` ... values ( ... ) with a string-aware scan."""
    for m in re.finditer(header_re, sql):
        i = m.end(); cols = [c.strip() for c in m.group(1).split(",")]
        j = sql.index("values", i) + 6
        while sql[j] != "(": j += 1
        vals, k, depth, cur, instr = [], j + 1, 1, "", False
        # depth-aware split, quotes doubled
        parts = []; buf = ""
        while True:
            ch = sql[k]
            if instr:
                if ch == "'" and sql[k+1] == "'": buf += "'"; k += 2; continue
                if ch == "'": instr = False; k += 1; continue
                buf += ch; k += 1; continue
            if ch == "'": instr = True; buf += "\x00"; k += 1; continue
            if ch == "(": depth += 1; buf += ch
            elif ch == ")":
                depth -= 1
                if depth == 0: parts.append(buf); break
                buf += ch
            elif ch == "," and depth == 1: parts.append(buf); buf = ""
            else: buf += ch
            k += 1
        out = []
        for p in parts:
            p = p.strip()
            if p.startswith("\x00"): out.append(p[1:])
            else: out.append(p)
        yield dict(zip(cols, out)), out
seed = open(R + "supabase/seed/azal-menu-real.sql", encoding="utf8").read()
cats = {}
for row, v in tuples(seed, r"insert into public\.menu_categories \(([^)]*)\)"):
    cats[v[0]] = dict(slug=v[0], en=v[1], fr=v[2], ar=v[3], sort=int(v[4]), active=v[5])
items = {}
for row, v in tuples(seed, r"insert into public\.menu_items \(([^)]*)\)"):
    cat = re.search(r"slug = \x00?([a-z-]+)", row["category_id"]).group(1)
    items[row["slug"]] = dict(id=row["id"], category=cat, **{k: row[k] for k in row if k not in ("id", "category_id", "slug")})
prices = {}
for m in re.finditer(r"insert into public\.branch_menu_items[^\n]*\nvalues \('ottawa', \(select id from public\.menu_items where slug = '([^']+)'\), (\d+), (\w+), (\d+)\)", seed):
    prices[m.group(1)] = dict(price=int(m.group(2)), available=m.group(3), sort=int(m.group(4)))
retired = ("lamb-haneeth", "yemeni-fahsa", "yemeni-saltah", "sahawiq-fresh-bread", "fresh-mango-juice")
json.dump({"cats": cats, "items": items, "prices": prices}, open("/tmp/menu/seed.json", "w"))
print("seed:", len(cats), "categories,", len(items), "items,", len(prices), "price rows; active flags:", collections.Counter(i["active"] for i in items.values()), "available:", collections.Counter(p["available"] for p in prices.values()))
def fl(text):
    out=[];buf="";q=False;i=0
    while i<len(text):
        ch=text[i]
        if q:
            if ch=="'" and text[i+1:i+2]=="'": buf+="'";i+=2;continue
            if ch=="'": q=False;i+=1;continue
            buf+=ch;i+=1;continue
        if ch=="'": q=True;i+=1;continue
        if ch==",": out.append(buf.strip());buf="";i+=1;continue
        buf+=ch;i+=1
    out.append(buf.strip());return out
# options seed
opt = open(R + "supabase/seed/azal-menu-options.sql", encoding="utf8").read()
groups = {}; choices = {}
for m in re.finditer(r"insert into public\.menu_item_option_groups \([^\n]*\)\nselect ([^\n]*)\nfrom public\.menu_items mi where mi\.slug = '([^']+)'", opt):
    f = fl(m.group(1))
    groups[f[0]] = dict(slug=m.group(2), en=f[2], fr=f[3], ar=f[4], required=f[5], min=int(f[6]), max=int(f[7]), sort=int(f[8]))
for m in re.finditer(r"insert into public\.menu_item_options \([^\n]*\)\nselect ([^\n]*)\nfrom public\.menu_item_option_groups g where g\.id = '([^']+)'", opt):
    f = fl(m.group(1))
    choices[f[0]] = dict(group=m.group(2), en=f[2], fr=f[3], ar=f[4], maxq=int(f[5]), active=f[6], sort=int(f[7]))
for m in re.finditer(r"select 'ottawa', o\.id, (-?\d+) from public\.menu_item_options o where o\.id = '([^']+)'", opt):
    choices[m.group(2)]["delta"] = int(m.group(1))
print("options seed:", len(groups), "groups,", len(choices), "choices, no-price:", sum(1 for c in choices.values() if "delta" not in c))
# shipped files
js = open(R + "menu-data.js", encoding="utf8").read()
doc_js = json.loads(js[js.index("{"): js.rindex("}") + 1])
doc_json = json.load(open(R + "menu.json", encoding="utf8"))
print("menu.json == menu-data.js document:", doc_js == doc_json)
diffs = []
def d(scope, field, a, b): diffs.append((scope, field, a, b))
sc = {c["slug"]: c for c in doc_json["categories"]}
for s, c in cats.items():
    if s not in sc: d("category " + s, "presence", "in seed", "missing in fallback"); continue
    for lg in ("en", "fr", "ar"):
        if c[lg] != sc[s]["name"][lg]: d("category " + s, "name." + lg, c[lg], sc[s]["name"][lg])
    if c["sort"] != sc[s]["sortOrder"]: d("category " + s, "sortOrder", c["sort"], sc[s]["sortOrder"])
for s in sc:
    if s not in cats: d("category " + s, "presence", "missing in seed", "in fallback")
fi = {i["slug"]: i for i in doc_json["items"]}
for s, it in items.items():
    if s in retired: continue
    if s not in fi: d("item " + s, "presence", "in seed", "missing in fallback"); continue
    f = fi[s]; p = prices[s]
    if it["id"] != f["id"]: d(s, "id", it["id"], f["id"])
    if it["category"] != f["category"]: d(s, "section", it["category"], f["category"])
    for lg in ("en", "fr", "ar"):
        for fld, key in (("name", "name"), ("description", "description"), ("pronunciation", "say"), ("story", "story"), ("badge", "badge")):
            if it[f"{fld}_{lg}"] != f[key][lg]: d(s, f"{key}.{lg}", it[f"{fld}_{lg}"], f[key][lg])
    if it["image_url"] != f["image"]: d(s, "image", it["image_url"], f["image"])
    if p["price"] != f["priceCents"]: d(s, "priceCents", p["price"], f["priceCents"])
    if (p["available"] == "true") != f["available"]: d(s, "available", p["available"], f["available"])
    if p["sort"] != f["sortOrder"]: d(s, "sortOrder", p["sort"], f["sortOrder"])
    if it["active"] != "true": d(s, "active(seed)", it["active"], "fallback has item")
for s in fi:
    if s not in items: d("item " + s, "presence", "missing in seed", "in fallback")
# options
fopt = {s: f.get("options", []) for s, f in fi.items()}
seed_groups = collections.defaultdict(list)
for gid, g in groups.items(): seed_groups[g["slug"]].append((gid, g))
for s in set(list(seed_groups) + [k for k, v in fopt.items() if v]):
    sg = sorted(seed_groups.get(s, []), key=lambda x: x[1]["sort"]); fg = fopt.get(s, [])
    if len(sg) != len(fg): d("options " + s, "group count", len(sg), len(fg)); continue
    for (gid, g), h in zip(sg, fg):
        for lg in ("en", "fr", "ar"):
            if g[lg] != h["name"][lg]: d("options " + s, "group.name." + lg, g[lg], h["name"][lg])
        if (g["required"] == "true") != h["required"] or g["min"] != h["min"] or g["max"] != h["max"]: d("options " + s, "group rules " + g["en"], (g["required"], g["min"], g["max"]), (h["required"], h["min"], h["max"]))
        sc_ = sorted([(cid, c) for cid, c in choices.items() if c["group"] == gid and c["active"] == "true"], key=lambda x: x[1]["sort"])
        if len(sc_) != len(h["choices"]): d("options " + s, "choice count " + g["en"], len(sc_), len(h["choices"])); continue
        for (cid, c), k in zip(sc_, h["choices"]):
            for lg in ("en", "fr", "ar"):
                if c[lg] != k["name"][lg]: d("options " + s, f"choice.name.{lg} {g['en']}", c[lg], k["name"][lg])
            if c.get("delta") != k["deltaCents"]: d("options " + s, f"choice.delta {c['en']}", c.get("delta"), k["deltaCents"])
            if c["maxq"] != k["maxQty"]: d("options " + s, f"choice.maxQty {c['en']}", c["maxq"], k["maxQty"])
print("fallback:", len(fi), "items,", len(sc), "categories; items per section:", collections.Counter(f["category"] for f in fi.values()))
print("seed active items (non-retired):", len([s for s in items if s not in retired]), "retired in seed block:", [s for s in retired if s in items])
print("DRIFTS:", len(diffs))
for x in diffs[:40]: print(x)
json.dump(diffs, open("/tmp/menu/diffs.json", "w"), ensure_ascii=False)
```
