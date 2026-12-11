# Staging and production — two separate Supabase projects

Written by Claude, 2026-11-29. Closes launch gate C "Separate staging and production projects; production
never used for tests" once the owner has done the one-time steps in section 2.

## ملخّص للمالك (بالعربية)

اليوم يوجد مشروع Supabase واحد (`nrnkhnmlgkjytyryinlj`) يخدم الموقع المنشور، وكل اختبار أو ترحيل جديد
يُجرَّب عليه مباشرة. هذا الفرع يضيف بيئة **staging** منفصلة تماماً:

- الموقع المنشور يبقى على مشروع الإنتاج كما هو، دون أي تغيير في سلوكه.
- أي نسخة محلية من الموقع (localhost أو فتح الملف مباشرة) تتصل بـ staging فقط، ولا يمكنها أبداً الكتابة في الإنتاج.
- الترحيلات (migrations) الجديدة تُطبَّق أولاً على staging عبر GitHub Actions يدوياً، ثم تطبّقها أنت على الإنتاج كما تفعل الآن.
- لا يوجد في GitHub أي مفتاح للإنتاج؛ المفتاح الوحيد هو كلمة مرور قاعدة staging.

المطلوب منك مرة واحدة: إنشاء مشروع Supabase مجاني ثانٍ باسم `azal-staging`، وإضافة سرّ واحد في GitHub (القسم 2).

---

## 1. The split

| | Production | Staging |
|---|---|---|
| Supabase project | `nrnkhnmlgkjytyryinlj` (`azal`, Canada Central) | `msvmrwxiatxnldqtxspw` (`azal-staging`, owner's Azal organization) |
| Who uses it | real guests, the live site | the team, rehearsals, the owner's test runs |
| Front end | the published GitHub Pages site | a local copy: `python3 -m http.server 8080`, open `http://localhost:8080` |
| Data | real orders and members | synthetic only: `*@example.invalid` guests, provisional menu |
| Schema changes | owner applies in the dashboard, from the `docs/apply-*.md` runbooks | the **Staging migrations** workflow (`supabase db push`) |
| Credentials in GitHub | **none** | `STAGING_DB_URL` on the `staging` environment |
| Payments | owner's live provider, later | test mode only, always |

How the front end chooses (`supabase-config.js`): the page looks at the host it is served from. The published
site uses production. `localhost`, `127.0.0.1`, `::1`, a `file://` page, or a host listed in `STAGING_HOSTS`
uses staging. While the staging entry is empty, a local copy is fully inert (demo mode), so **no local copy can
reach production, even today**. A staging entry that points at the production URL fails closed to inert. A
staging page shows a small "STAGING · test data only" marker in the corner.

## 2. One-time setup (owner, about 15 minutes)

1. **Create the project.** Supabase dashboard → New project → name `azal-staging`, region Canada Central,
   Free plan, a new strong database password (keep it; it is only for staging).
   - Supabase's Free plan allows a limited number of active free projects per account (two at the time of
     writing). If the dashboard asks for a paid plan, stop: do not upgrade. Either pause a free project you no
     longer use, or tell the lead; staging is not worth a subscription yet.
2. **Give GitHub the staging database, and nothing else.** In the new project: Connect → *Session pooler*
   connection string (port 5432), with the password filled in. In GitHub: repository Settings → Environments →
   New environment `staging` → Add environment secret `STAGING_DB_URL` = that string. Optional: under the same
   environment, add yourself as a required reviewer so every staging run waits for your click.
3. **Create the owner identity on staging.** Migration 0015 hard-codes `info@azalrestaurant.com` as the sole
   Admin. In the *staging* project: Authentication → Users → Add user → that address, with a staging-only
   password. This is what lets you test the admin screens on staging.
4. **Auth settings on staging.** Authentication → URL configuration: Site URL `http://localhost:8080`;
   redirect URLs `http://localhost:8080/**` and `http://127.0.0.1:8080/**`. Copy the email templates from
   production so the sign-in emails match.
5. **Build the schema.** GitHub → Actions → *Staging migrations* → Run workflow → branch `main`, action
   `bootstrap`. It refuses production, refuses a non-empty project, then applies the 0001 baseline, every
   migration in `supabase/production-applied.txt` in production's order, records that history for the Supabase
   CLI, and loads the provisional menu.
6. **Tell the lead the staging URL and publishable key** (Project Settings → API keys → the `sb_publishable_…`
   key). They are public by design, like production's. The lead fills `STAGING` in `supabase-config.js`.
7. **Edge function (only for admin team access tests).** From a computer with the Supabase CLI signed in:
   `supabase functions deploy admin-team-access --project-ref <staging-ref>`. It reads only the URL and keys
   Supabase provides automatically; no extra secret is needed.

## 3. Everyday flow for a schema change

1. Write `supabase/migrations/00NN_name.sql`. The PR's **Site checks** run it on disposable PostgreSQL 16, as today.
2. Actions → *Staging migrations* → the PR's branch → action `plan`. The log lists exactly the migrations
   staging does not have. Then run it again with `apply`.
3. Test the change on `http://localhost:8080` against staging: the journeys in `SPEC.md` (J1–J8).
4. The owner applies the same file to production from its `docs/apply-00NN.md` runbook, as today.
5. In the commit that records that production apply, add the file to `supabase/production-applied.txt`, in the
   order it was applied. That list is what the next staging bootstrap copies.

Production is deliberately **not** automated. A production `db push` would need production's database password
in GitHub. Every production apply is pasted by hand; since 2026-12-11 production's history table lists the same
versions as staging (written by hand, see `supabase/production-applied.txt`), so when an apply is recorded, also add
its version to production's `supabase_migrations.schema_migrations`. Keeping production manual is the safer choice
until the owner decides otherwise.

## 4. Rules

- Staging holds synthetic data only. Never copy production customers, orders or emails into staging.
- Staging tools refuse the production project: `tools/staging/assert-not-production.sh` reads the production ref
  from `supabase-config.js` and stops any URL or ref that contains it, in any case.
- `bootstrap` runs once per project. To start staging over, create a new empty project (or delete and recreate
  `azal-staging`), update the secret, and bootstrap again.
- Staging drifts ahead of production on purpose: it carries the candidates under test (today 0005 and 0021).

## 5. Files

| File | Role |
|---|---|
| `supabase-config.js` | picks production or staging by host; staging empty = inert |
| `supabase/production-applied.txt` | the record of what production has, in order |
| `tools/staging/assert-not-production.sh` | the production guard |
| `tools/staging/bootstrap.sh` | one-time build of an empty staging database |
| `.github/workflows/staging-migrations.yml` | manual plan / apply / bootstrap / seed-options / verify, staging only |
| `tools/staging/verify.sql` | read-only staging check: history, the 0022 latch, payment mode, menu and option counts |
| `tests/environments.test.mjs` | host → project selection, manifest, workflow shape |
| `tests/sql/rehearse-staging-flow.sh` | CI rehearsal of the whole flow on disposable PostgreSQL |

## 6. Not covered

- Supabase Branching (a preview database per PR) needs a paid plan; not proposed.
- A hosted staging front end. The local copy is enough today; a preview host can be added later by listing it
  in `STAGING_HOSTS`.
- Nothing here was run against a real Supabase project: the bootstrap and the CLI push were rehearsed on plain
  PostgreSQL 16 with the Supabase stand-in (`tests/sql/supabase-stub.sql`). The first real bootstrap (step 5)
  is also its first live test.
