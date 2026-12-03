# Secret-pattern sweep — working tree and full git history (2026-12-03)

**Report only. Nothing was changed, and no value was tested or contacted. No secret value appears in this report, not even partially. Values are shown as `[REDACTED]`.**

## Headline

**No live-looking secret was found** in the working tree (`458515e`, main) or in the history that was scanned. Every hit that looked like a credential fell into one of these groups:

- a public-by-design publishable key,
- an obviously fake test fixture,
- a placeholder or reference,
- a false positive (prose or a UI string).

This is a heuristic scan (see Limits), not a proof of absence. A secret in a merge-only change, or one that is a plain word, would not be caught.

## Method

| Item | Detail |
|---|---|
| Tree | All tracked files at `origin/main` (`458515e`), regex scan. |
| History | `git log --all -p -U0 --diff-filter=AM`: every added line in 2,749 commits. The repo has 3,063 commits across `--all` (main has 2,519; the rest are about 176 PR heads fetched from `refs/remotes/origin/pr/*`). |
| Patterns | Stripe live/test secret keys (`sk_…`), Stripe webhook secrets (`whsec_…`), publishable keys (Stripe, Supabase `sb_publishable_…`), Supabase `sb_secret_…`, service-role / JWT tokens, Resend keys (`re_…`), bearer tokens, private-key PEM blocks, connection strings with an embedded password, and generic `password/secret/token/api_key = "…"` assignments. |
| Second pass | A generic high-entropy string pass (≥32 chars, entropy ≥4.0) over the tree, to catch unknown formats. |
| Other checks | Filenames in history (`.env*`, `*.pem`, `*.key`), `git fsck --unreachable` (0 objects), and a list of `${{ secrets.* }}` references in workflows (names only). |
| Redaction | The scanner gave each distinct value an opaque ID and printed only kind, file, commit and length. Manual triage printed lines with the match replaced by `[REDACTED]`, or only structural properties (length, character classes, host). |
| Tools | Python 3 script (regex + `git`), `git` and `grep`. |

## Limits

- Merge commits and commits with no added or modified lines are not scanned. A secret introduced only by a conflict resolution in a merge would be missed.
- Classification is heuristic. Fixtures were judged by path, shape and "fake-looking" content, not by an external secret-scanner database.
- Binary files were skipped.
- I did **not** run GitHub secret scanning, `gitleaks` or `trufflehog`. I did not query the repository's secret-scanning alerts. Running one of them would add an independent check.
- Nothing outside the repository was inspected: no deployed environment, no Supabase or Stripe dashboard.

## Real-looking hits, triaged

The scanner flagged 18 groups as "real-looking" by default (anything not matching a fixture or placeholder rule). After manual review, **none is a secret**.

| Kind (scanner) | Where | Commits (examples) | Finding |
|---|---|---|---|
| `connection-string-with-password` | `.github/workflows/site-check.yml`, 13 groups | `1c1f626`, `7ce8082`, `a6b27bc`, `ea14d55`, `d4d445b`, `20e9aa2` and others | Local CI database URL: user `postgres`, password a short generic word of 8 characters, host `127.0.0.1:5432`. This is an ephemeral Postgres service container inside the CI job. **Not a secret; placeholder for a throwaway local database.** The workflow's only real secret reference is `secrets.STAGING_DB_URL`, referenced by name only. |
| `resend-api-key` (3 groups: S14, S15, S16) | `MUSE-REQUESTS.md` lines 735–737; one in `supabase/functions/_shared/stripe-refund-core.mjs` line 56 | `bbc5faf`, `e0aac2f`, `19493f5` | False positive. The matches are Stripe **refund object IDs** (`re_…`, 27 chars) quoted in a test report and a code comment ("refund … succeeded"). They are test-mode identifiers, not credentials. |
| `hard-coded-credential-assignment` (S18, S19) | `auth.js` lines 550 and 687 | `87805c8` | False positive. Line 550 is an `autocomplete="new-password"` HTML attribute. Line 687 is an object key `password: "authErrWeak"`, an i18n key name. |

## Public by design (not secrets)

| Kind | Where | Note |
|---|---|---|
| `supabase-publishable-key` (2 values) | `supabase-config.js` lines 12, 17 (production and staging) | Publishable keys, meant to ship to browsers. The file comment says only publishable keys belong there. They are protected by row-level security, not by secrecy. Commits: `3251974` and later. |
| `supabase-publishable-key` | `tests/stripe-core.test.mjs` line 184 | Truncated publishable-style value used as a test input. |
| `stripe-publishable-key` | `tests/stripe-core.test.mjs` line 45 | 28-char value with a word-like, low-entropy tail: a fake. |

## Test fixtures (obviously fake)

All sit under `tests/`. Each has low entropy, few distinct characters and word-like content (for example `fake`, `test`, `dummy`).

| Kind | Files | Commits (first seen) |
|---|---|---|
| `stripe-live-secret-key` shape | `tests/stripe-core.test.mjs` (lines 44, 91), `tests/stripe-refund.test.mjs` (30) | `8cce144`, `4a94200` |
| `stripe-test-secret-key` shape | `tests/stripe-core.test.mjs` (13, 42, 43), `tests/stripe-refund.test.mjs` (6), `tests/sql/stripe-journey.mjs` (22) | `8cce144`, `4a94200` |
| `stripe-webhook-signing-secret` shape | `tests/stripe-core.test.mjs` (14, 139, 140), `tests/sql/stripe-journey.mjs` (22) | `8cce144` |
| `connection-string-with-password` | `tests/sql/rehearse-0018-data-shapes.sh`, `rehearse-0018-cli-history.sh`, `rehearse-staging-flow.sh` | `6929c7d`, `0f17fc9`, `ab4ca25` |
| `hard-coded-credential-assignment` | `tests/auth.test.mjs`, `tests/email-sender.test.mjs` (32), `tests/reporting-api.test.mjs` (16, 33), `tests/stripe-core.test.mjs` (156) | `87805c8`, `8d09368`, `4947917`, `8cce144` |
| `bearer-token-literal` | `tests/stripe-core.test.mjs` (184–185) | `0a2b414` |

Notes:

- The `stripe-live-secret-key` shape is the one to watch. Its values here are 24–28 characters with 8 distinct characters, far shorter and simpler than a real Stripe key, so they are fixtures that test the "live key refused" guard.
- The bearer literal is a three-part dummy token with a payload that decodes to a trivial subject; it exists to test header parsing.
- The connection-string fixtures all use `postgres` with a generic word at `127.0.0.1` or `${HOST}`: local rehearsal databases.

## Placeholders and references

- `placeholder-or-reference` hits in `auth.js`, `checkout.js` and `MUSE-REQUESTS.md`: a variable name, `process.env` style reference or documentation text, not a literal secret.
- `secrets.STAGING_DB_URL` in `.github/workflows/site-check.yml` is the only secret reference in the workflows on main. Edge Functions read their secrets from the environment (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` and similar); no literal was found.
- The generic high-entropy pass produced only SQL, PNG and WOFF2 file names, Unsplash photo URLs and similar. None is a credential.

## Other checks

- No `.env*`, `*.pem`, `*.key` or similar files were found in the history by filename.
- No private-key PEM block was found.
- `git fsck --unreachable` reported 0 unreachable objects.
- The string `service_role` appears in 31 files. These are SQL grants, documentation and code that read the role name. No JWT or key value was found next to it.

## NOT verified

- No external scanner (GitHub secret scanning, gitleaks, trufflehog) was run, and the repository's secret-scanning alerts were not read.
- Merge-commit-only content and binary files were not scanned.
- Fixture judgement is by shape, not by checking with any provider (deliberately: nothing was tested).
- Whether the publishable keys in `supabase-config.js` are properly limited by RLS and Stripe or Supabase settings was not assessed here.
- Secrets configured in GitHub, Supabase or Stripe dashboards, and in the live environment, are out of scope.
