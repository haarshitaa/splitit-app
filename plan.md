# SplitIt — Architecture & Implementation Plan

**Revision:** 3 — Approved architecture and scope, zero-cost MVP
**Status:** APPROVED (Section 24 decisions are final) — no application code has been written
**Prepared for:** Project owner
**Vendor documentation verified:** December 2026 (free-tier limits re-checked)

> **How to use this document.** Sections 1–5 define *what* we build. Sections 6–16 define *how* it is built, secured and kept financially correct. Section 17 fixes the folder structure. Sections 18–22 define the test, ship and setup procedure. Sections 23–24 contain risks, the approved decisions, and the remaining operational blockers.

> **Approved and final**
> 1. **No Prisma and no other ORM.** Schema is managed as versioned SQL migrations through the Supabase CLI.
> 2. **Supabase** provides Postgres, Auth, Row Level Security (RLS), Storage, Realtime and scheduled SQL jobs — on the **Free plan only** for the MVP.
> 3. **Cloudflare Workers Free** hosts the React SPA (static assets) and the Hono API on a **single origin**.
> 4. **No direct database TCP connection from Workers.** All data access is HTTPS through PostgREST and Postgres functions. Hyperdrive, connection pooling and ORM driver adapters are unnecessary.
> 5. **Money is stored as integer minor units (paise) in `BIGINT`.** No floating point anywhere in the financial path. INR only, Indian formatting.
> 6. **Zero-cost infrastructure:** Cloudflare Workers Free, Supabase Free, GitHub Free. No paid plan, add-on, domain or resource may be purchased during MVP development.
> 7. **No payment gateway and no funds handling.** UPI payment *assistance* plus user-reported settlement recording only; never presented as bank-verified.
> 8. All Section 24 decisions are **APPROVED** and binding; remaining items are listed only as operational blockers.

---

## 1. Project Overview

SplitIt is a group expense-sharing web application. One person pays for something, several people benefit, and SplitIt keeps an exact, auditable record of who owes whom until the debt is settled.

It is modelled on the *functional* scope of Splitwise but is an independent product with its own schema, algorithms, interface and code. No Splitwise source code, branding or visual assets are used.

### 1.1 Why this is harder than a bill splitter

A calculator divides a number once. SplitIt must answer, correctly and forever:

- Who paid, in what currency, on what date, and who consumed the expense?
- If two people paid and five people shared, what does each participant owe each payer?
- If a participant later leaves the group, does history change? It must not.
- If an expense is edited, what did the balances look like before the edit?
- If two people settle a simplified debt, which real debts did that settle?
- Can a double-tapped button or two concurrent edits corrupt the ledger?

The system is therefore an **append-friendly financial ledger with derived balances**, not a table of totals that gets mutated.

### 1.2 Product goals and objectives

| # | Goal | Success signal |
|---|---|---|
| G1 | Correct money, always | Every split sums to the expense total; every group nets to zero; no floating point in the financial path |
| G2 | Trust through transparency | Full history, per-expense audit trail, reversible settlement corrections |
| G3 | Frictionless daily use | Add an expense in under 20 seconds on a phone; balances visible on the first screen |
| G4 | Safe multi-tenant data | RLS proven by tests; a user can never read or write another group's data |
| G5 | Sustainable to build alone | Free tiers only, one deploy target, minimal dependencies, predictable stack |
| G6 | Extensible | Multi-currency, recurring expenses, receipts and notifications are additive, not rewrites |
| G7 | Zero-cost MVP | Runs within Cloudflare Free, Supabase Free and GitHub Free; no feature silently depends on a paid plan |

### 1.3 Non-goals for v1

- Real money movement: **no payment gateway, no funds handling, no escrow, no automatic UPI callback verification**. SplitIt records settlements and assists with UPI; it never verifies a bank transaction.
- Foreign exchange or automatic currency conversion. All MVP groups are INR.
- Receipt uploads, advanced/push notifications, OAuth login and multi-currency — deferred to Phase 2.
- Any paid infrastructure, paid plan, paid add-on or purchased domain during MVP development.
- Native mobile apps (responsive web only, PWA-ready).
- Bank statement import or receipt OCR.
- Chat, social feed or a public social graph.
- Multi-tenant organisation/workspace features for companies.
- Tax, invoicing or accounting exports beyond CSV.

---

## 2. Users, Personas and Core Journeys

### 2.1 Personas

| Persona | Context | What they need |
|---|---|---|
| **Roommate** | 2–6 people sharing rent, groceries, utilities | Fast entries, clear monthly totals, who-pays-next clarity |
| **Traveller** | Temporary group, many small expenses | Trip group, equal splits, settle up at the end, export |
| **Couple** | Two people, shared household costs | Simple two-way balance, partial settlements |
| **Event organiser** | 10–30 people, one or two payers | Invite links, unequal splits, exclusions, read-only participants |
| **Friend-group treasurer** | Ongoing shared costs | Activity feed, comments, receipts, monthly report |

### 2.2 Primary journeys (acceptance level)

1. **Onboard:** sign up → verify email → set display name → empty dashboard with a clear "create your first group" action.
2. **Group expense:** create group → add 3 friends → add ₹1,200 paid by me, split equally among 4 → three people owe ₹300 each.
3. **Unequal trip expense:** hotel ₹10,000 paid by two people (₹6,000 / ₹4,000), split by shares 2:1:1:1 → exact obligations, rounding remainder allocated deterministically.
4. **Settle up with UPI support:** simplification suggests B pays A ₹450 → B opens the settle sheet, copies A's UPI ID or scans the QR, pays in a UPI app, returns and records the payment → balances update immediately; A optionally confirms; the status never says "verified".
5. **Correct a mistake:** edit an expense amount → stale edits are rejected → the previous revision remains in history; only the creator or an owner/admin can edit.
6. **Invite:** owner shares a join link → invitee signs in → joins → sees the group only after joining.
7. **Dispute:** A sees B's payment but did not receive it → A disputes with a reason → the flag stays visible → A or B voids it → balances restore.

---

## 3. Functional Requirements

Priorities: **MVP** = first public release · **P2** = next release · **Future** = explicitly deferred.

### A. Accounts and authentication (Supabase Auth)

| ID | Requirement | Priority | Notes |
|---|---|---|---|
| A1 | Register with email + password | MVP | Supabase `signUp`; configurable password policy |
| A2 | Log in with email + password | MVP | Generic errors; no account enumeration |
| A3 | Verify email address | MVP | Verification email; financial writes blocked until verified |
| A4 | Log out (current device or all devices) | MVP | `signOut` with local/global scope |
| A5 | Forgot password / reset | MVP | `resetPasswordForEmail` + recovery session |
| A6 | View and edit profile (name, avatar, timezone, default currency) | MVP | `profiles` table |
| A7 | Change password | MVP | `updateUser`; require a recent session |
| A8 | Account settings (notification, privacy, simplify defaults) | MVP | `user_settings` |
| A9 | Permanent account deletion | P2 | Anonymise the user, preserve ledger integrity |
| A10 | Social login (Google, Apple) | P2 | Supabase OAuth |
| A11 | MFA / passkeys | Future | Supabase MFA available; assess post-launch |
| A12 | Session/device management | Future | Supabase sessions |

### B. Friends and connections

| ID | Requirement | Priority | Notes |
|---|---|---|---|
| B1 | Search registered users | MVP | Exact email match or name prefix; debounced; rate-limited; no bulk enumeration |
| B2 | Send friend request | MVP | Creates `status = pending`; one relationship row per user pair |
| B3 | Accept, reject or cancel a request | MVP | Recipient accepts/rejects; requester cancels; states are `pending`, `accepted`, `rejected`, `cancelled` |
| B4 | Friends list with per-friend balance | MVP | Includes group-derived obligations |
| B5 | Remove friend | MVP | History preserved; shared groups unaffected |
| B6 | Create a non-group ("friend") expense | MVP | `group_id = NULL`; participants define the split |
| B7 | View balance with one friend | MVP | Direct + group obligations + settlements |
| B8 | Block user | P2 | Prevents requests and invites |
| B9 | Contact suggestions | Future | Never import contacts without consent |

### C. Groups

| ID | Requirement | Priority | Notes |
|---|---|---|---|
| C1 | Create group with name, description, category, currency | MVP | Creator becomes `owner` |
| C2 | Categories: home, trip, couple, event, general, other | MVP | Enum + icon mapping |
| C3 | Add existing friends as members | MVP | Owner/admin only |
| C4 | Invite by link; invite by email later | MVP link / P2 email | Hashed token, expiry, single use |
| C5 | Accept invite | MVP | `/join/:token` |
| C6 | Remove member | MVP | Owner/admin; history retained |
| C7 | Leave group | MVP | Blocked if last owner |
| C8 | Promote/demote admins, transfer ownership | MVP | Role enum; owner-only changes |
| C9 | View members, expenses, balances, activity | MVP | Member-only |
| C10 | Group settings (name, currency, simplify toggle, archive) | MVP | Archived groups read-only |
| C11 | Group cover image | P2 | Supabase Storage |
| C12 | Nested groups / sub-projects | Future | Avoids schema complexity now |

### D. Expenses

| ID | Requirement | Priority | Notes |
|---|---|---|---|
| D1 | Create expense with description, amount, currency, date, category, group or friends | MVP | |
| D2 | One or more payers with explicit paid amounts | MVP | Payer sum must equal total |
| D3 | Select participants; exclude members | MVP | Participant list is explicit |
| D4 | Five split modes: equal, exact/unequal, percentage, shares, adjustments | MVP | See §11 |
| D5 | Notes and comments | MVP notes / P2 comments | |
| D6 | Edit expense | MVP | Creator, or group owner/admin for others' expenses; optimistic version check; audit snapshot |
| D7 | Soft-delete expense | MVP | Creator, or group owner/admin for others' expenses; ordinary members cannot |
| D8 | View details, including payers and exact allocations | MVP | |
| D9 | Expense history with filters | MVP | Group, date, category, person, amount |
| D10 | Attach receipts | P2 | Storage, signed URLs |
| D11 | Recurring expenses | P2 | `pg_cron` + template table |
| D12 | Itemised expenses (line items) | Future | |
| D13 | Templates / quick add | Future | |

### E. Splitting methods

| ID | Requirement | Priority |
|---|---|---|
| E1 | Equal split with remainder distribution | MVP |
| E2 | Exact amounts per participant | MVP |
| E3 | Percentage split (basis points) | MVP |
| E4 | Share/weight split | MVP |
| E5 | Multiple payers | MVP |
| E6 | Exclude members | MVP |
| E7 | Explicit zero-amount participants | MVP |
| E8 | Server-side split preview before save | MVP |
| E9 | Per-item splitting | Future |

### F. Balances and simplification

| ID | Requirement | Priority | Notes |
|---|---|---|---|
| F1 | My net balance (owed/owing) | MVP | Signed integer minor units |
| F2 | Per-group member balances | MVP | Sum must be zero |
| F3 | Per-friend balance | MVP | Direct + group obligations |
| F4 | Overall balance across groups | MVP | Exact net; not a single settlement plan |
| F5 | "Who owes whom" pairwise view | MVP | Derived proportionally from payers |
| F6 | Simplify debts per group | MVP | Greedy min-cash-flow; per-group toggle |
| F7 | Explain a balance (drill-down) | MVP | Critical for trust |
| F8 | Global cross-group simplification | Future | Semantically ambiguous; deferred |
| F9 | Balance snapshots / as-of history | Future | Audit log enables it |

### G. Payments and settlements

| ID | Requirement | Priority | Notes |
|---|---|---|---|
| G1 | Record a payment from A to B | MVP | Optional group; amount, date, method, note |
| G2 | Partial payments | MVP | Independent of outstanding balance |
| G3 | Settlement statuses | MVP | `pending`, `confirmed`, `disputed`, `voided`; payer-reported reduction is immediate |
| G4 | Settlement history | MVP | Group and personal, including status and recorder |
| G5 | Void/reverse with reason and audit trail | MVP | Immutable rows; `voided_at`; removes the ledger effect |
| G6 | Correct a settlement (void + re-record) | MVP | No in-place edits |
| G7 | Optional recipient confirmation | MVP | Confirmation is optional and never required for the balance effect |
| G8 | Save an optional UPI ID | MVP | Per-user; visible only to friends and active group co-members |
| G9 | UPI payment assistance | MVP | View/copy recipient UPI ID, render QR, open a UPI app where supported |
| G10 | User-reported vs recipient-confirmed | MVP | Never label or treat a payment as bank-verified; no gateway callback |
| G11 | Payment proof attachment | P2 | Storage |
| G12 | Payment gateway / funds handling | Future | Out of scope; requires compliance, onboarding and explicit approval |

> **UPI scope is assistance, not processing.** SplitIt generates a standard `upi://pay` intent and a QR code for the recipient's UPI ID, and the user completes the payment in their own UPI app. Returning to SplitIt does not prove payment. The settlement is **user-reported** until the recipient optionally confirms it, and even then it is only **recipient-confirmed**, never "verified".

### H. Engagement and reporting

| ID | Requirement | Priority | Notes |
|---|---|---|---|
| H1 | Group and personal activity feed | MVP | Append-only `activity_events` |
| H2 | In-app notifications + unread badge | P2 | Realtime optional |
| H3 | Email notifications | P2 | Resend/Supabase SMTP; preferences |
| H4 | Comments on expenses | P2 | |
| H5 | Expense search | MVP basic / P2 full-text | Postgres FTS in P2 |
| H6 | Filter/sort expenses | MVP | Date, category, person, amount |
| H7 | Monthly/yearly spending summary | P2 | SQL aggregates + charts |
| H8 | Personal dashboard | MVP | Net balance, recent activity, groups |
| H9 | Group spending report | P2 | |
| H10 | CSV export | P2 | Streamed from Worker |
| H11 | Realtime live updates | P2 | Supabase Realtime with RLS |
| H12 | Multi-currency + FX conversion | P2 | Phase 2 only; schema stays extensible, MVP is INR-only |
| H13 | Receipt OCR / smart split | Future | |

### 3.1 MVP definition (release gate)

**In:** A1–A8, B1–B7, C1–C10, D1–D9, E1–E8, F1–F7, G1–G10, H1, H5 (basic), H6, H8, plus every security, testing and operational item in §13–§21.

**Out of MVP (Phase 2):** OAuth login (including Google), receipt uploads, advanced/push notifications and email notifications, comments, Realtime, recurring expenses, multi-currency/FX UI, CSV export, account deletion. These are the first post-launch increments.

**Infrastructure gate:** every MVP feature must run on Cloudflare Workers Free, Supabase Free and GitHub Free. If a feature would require a paid tier, it is deferred or replaced with a free alternative; no upgrade happens silently.

**MVP exit criteria**
1. Two real users complete journeys 1–4 on a phone without a developer present.
2. The RLS suite proves cross-tenant isolation for every table.
3. Financial property tests pass for seeded and randomised data.
4. Deployed on Cloudflare + Supabase **free tiers** with log monitoring, a verified `db dump` backup, and a rehearsed restore/rollback.
5. No secret in the repository; production keys only in platform secret stores; no paid resource created.

### 3.2 Roadmap

| Release | Scope | Why this order |
|---|---|---|
| **v1.0 MVP** | Auth, profiles, friends, groups, invite links, expenses (5 modes, multi-payer), balances, explain, per-group simplification, settlements with UPI assistance, activity, dashboard | Complete the core money loop on free tiers before adding engagement features |
| **v1.1** | In-app notifications, Realtime updates, comments, receipt uploads, monthly reports, CSV export, email notifications | Engagement and reporting on a proven ledger |
| **v1.2** | OAuth, recurring expenses, email invitations, group covers, full-text search, account deletion, multi-currency + FX | Convenience and retention; FX only if genuinely needed |
| **v2.0** | Itemised splits, receipt OCR, payment-proof attachments, payment-gateway integration (if approved), global simplification | Expensive, compliance-heavy or ambiguous features |

---

## 4. Technology Stack and Compatibility Analysis

### 4.1 Selected stack

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript (strict) on both ends | One language, shared Zod schemas, generated DB types |
| Frontend | React 19 + Vite | Fast builds, static output for Workers assets |
| Routing | React Router v7 (declarative SPA mode) | Standard SPA routing; no SSR requirement |
| Server state | TanStack Query v5 | Cache, retries, invalidation, optimistic UI where safe |
| Forms | React Hook Form + Zod | Shared validation with the API |
| Styling | Tailwind CSS + shadcn/ui primitives | Accessible, themeable, no runtime CSS-in-JS |
| Charts | Recharts (P2) | Simple declarative charts |
| API | Hono v4 | Tiny, Web-standard, typed routes, Workers-native |
| Runtime | Cloudflare Workers **Free** + static assets | One origin, free static hosting, 100k requests/day |
| Database | Supabase Postgres **Free** | RLS, PostgREST, Auth, 500 MB, 2 active projects |
| Auth | Supabase Auth (Free) | Email verification, reset, JWKS, sessions; 50k MAU |
| Money display | `Intl.NumberFormat('en-IN')` + minor units | Indian lakh/crore grouping, `₹` symbol, tabular numerals |
| UPI assistance | Client-rendered QR (`qrcode`) + `upi://` deep link | No gateway, no server-side QR service, no fees |
| Validation | Zod | One schema for client, API and RPC payloads |
| JWT verification | `jose` with Supabase JWKS, or `supabase.auth.getClaims` | Local asymmetric verification; no Auth round-trip |
| Migrations | Supabase CLI SQL migrations | Versioned SQL, no ORM |
| Local dev | Supabase CLI (Docker) + `wrangler dev` | Production-parity local stack |
| Tests | Vitest, Playwright, SQL/pgTAP tests | Unit + real DB/RLS + browser E2E |
| CI/CD | GitHub Actions **Free** | Lean pipeline; 2,000 Linux minutes/month on a private repo |
| Email | Supabase Auth custom SMTP with a free provider | Required for real users; see §19.7 blocker |
| Monitoring | Workers Logs (Free, 0.5 GB/day) + Supabase 1-day logs | Errors, slow queries, usage; no paid drains |

Version policy: pin minor versions and commit the lockfile. Generated DB types are committed so CI can typecheck without a live database.

### 4.2 Is Hono necessary? (evaluation)

Supabase alone can do a lot: authentication, CRUD through PostgREST, SQL functions exposed as RPC, and RLS. A "no backend" app is possible. It is **not** the right choice here.

| Capability | Supabase-only | With Hono | Decision |
|---|---|---|---|
| Auth (sign-up, verify, reset) | Yes, client-side SDK | Proxying adds nothing | Client-side Supabase Auth |
| Simple list/detail reads | Yes, PostgREST + RLS | Duplicates work | Direct PostgREST for simple reads |
| Atomic multi-table writes | Only inside PL/pgSQL | Calls one RPC, maps errors | SQL RPC invoked by Hono |
| Split validation and preview | SQL or client only | Typed, testable TypeScript | Hono service + Zod |
| Debt simplification | SQL only (hard to test/read) | Pure TS with property tests | Hono service |
| Rate limiting / abuse control | Limited (DB counters) | Workers rate-limit binding | Hono middleware |
| Secret-key operations (invite email, admin tasks) | Unsafe from the browser | Server-side only | Hono |
| CSV export, reports, pagination shaping | Awkward in PostgREST | Streamed, cached | Hono |
| Consistent error contract | PostgREST errors leak schema | Normalised envelope | Hono |
| Request tracing and idempotency | No | Middleware + table | Hono |

**Decision:** keep Hono, but keep it thin. It is an **authorisation + validation + orchestration layer** over Postgres, not a second source of business truth. Financial invariants are enforced in the database; financial *presentation* (split previews, simplification, reports) is computed in typed TypeScript and verified by tests.

### 4.3 Compatibility verification (December 2026)

| Question | Verified finding | Consequence for SplitIt |
|---|---|---|
| Does `@supabase/supabase-js` run on Workers? | Yes. It talks to PostgREST/Auth over HTTPS (fetch). Enable `nodejs_compat` and a modern `compatibility_date` to satisfy transitive Node assumptions. | No Hyperdrive, no TCP pool, no connection-limit tuning |
| Do Workers static assets support a React SPA? | Yes, with `not_found_handling: "single-page-application"` and `run_worker_first: ["/api/*"]`. Static asset requests are free. | One Worker, same origin, no CORS for the app API |
| Is Cloudflare Pages required? | No. Cloudflare recommends **Workers with static assets** for new projects; Pages remains supported but receives no new features. | Use Workers; do not split into Pages + Worker |
| Do Workers support JWT verification? | Yes, WebCrypto + JWKS. New Supabase projects use asymmetric signing keys by default; JWKS is published at `/auth/v1/.well-known/jwks.json`. | Verify locally; no Auth call per request |
| Are anon/service_role keys still correct? | They are being deprecated in early 2027. Use `sb_publishable_...` (browser) and `sb_secret_...` (server only). Secret keys return 401 if used from a browser. | Use the new keys; never ship a secret key |
| Can Workers hash passwords? | Not on the free plan: scrypt/argon2/bcrypt exceed the 10 ms free CPU budget; PBKDF2 is capped at 100k iterations. | **Offload all password hashing to Supabase Auth** |
| Does Supabase Realtime respect RLS? | Yes. Clients authenticate with the user JWT and RLS applies to subscribed changes. | P2 live activity; optional |
| Can the browser upload to Storage directly? | Yes, with storage RLS or short-lived signed upload URLs. | P2 receipts; never proxy bytes through Workers |
| Is Prisma or Hyperdrive needed? | No. Those bridge TCP Postgres into Workers. PostgREST removes the need. | Simpler deployment; no ORM |
| Can migrations run from Workers? | No, and they must not. Supabase CLI applies migrations from CI or a workstation. | Migrations are a deploy step, never runtime |
| What are the Workers Free limits? | 100,000 requests/day (resets 00:00 UTC), 10 ms CPU per request, 128 MB memory, 50 subrequests, 5 Cron Triggers, 20,000 static files (25 MiB each). Static asset requests are free and unlimited. | MVP fits; avoid CPU-heavy exports and >50 upstream calls per request |
| What are the Supabase Free limits? | 500 MB database, 5 GB egress, 50,000 MAU, 1 GB file storage (50 MB/file), 2 active projects, shared CPU/500 MB RAM, 1-day API/DB logs, 1-hour auth audit logs. | MVP fits with indexed queries, pagination and no receipt storage |
| Do free Supabase projects stay online? | They pause after ~7 days of low activity; restore from the dashboard within a year. | Add a free Cron keep-alive; still treat pause as a recoverable incident |
| Does Supabase Free include backups? | **No automatic backups.** Supabase recommends `supabase db dump` for free projects. | Add a scheduled logical dump to a GitHub Actions artifact; document restore |
| Can Supabase Free send auth emails to real users? | Built-in SMTP sends **only to project team addresses**, 2 emails/hour, no templates on new free projects. Custom SMTP is included on Free and lifts the default to 30/hour (adjustable). | **Blocker for public signup** unless a free SMTP provider is configured; see §19.7 |
| What does GitHub Free include? | Unlimited public/private repos; **$12/month included compute** (~2,000 Linux minutes) on private repos, 500 MB artifact storage, 10 GB cache; unlimited Actions minutes on public repos. | Keep CI lean; run E2E nightly, not on every push |
| Are Workers Logs available on Free? | Yes: 0.5 GB/day ingestion, 7-day retention (from 1 Dec 2026). Logpush is Paid-only. | Enough for MVP; use `wrangler tail` during development |
| Can the MVP run entirely on free tiers? | Yes, for a small user base, with documented mitigations: keep-alive, no automatic backups, rate-limited auth email, 10 ms CPU, 100k requests/day. | No paid upgrade is required or permitted for MVP |

> **Correction to the original brief:** Cloudflare does not offer a PostgreSQL-compatible database of its own. D1 is SQLite; KV, R2 and Durable Objects are not relational. Any Postgres on Cloudflare must be a third-party service (here, Supabase) reached over HTTPS.

### 4.4 Minimal dependency set

**Web:** `react`, `react-dom`, `react-router`, `@tanstack/react-query`, `@supabase/supabase-js`, `react-hook-form`, `zod`, `@hookform/resolvers`, `tailwindcss`, `lucide-react`, shadcn/Radix primitives as generated, `qrcode` (UPI QR), `recharts` (P2), `date-fns`.

**API:** `hono`, `@supabase/supabase-js`, `zod`, `jose` (if not using `getClaims`), `@hono/zod-validator`.

**Shared:** `zod`, generated database types.

**Dev:** `typescript`, `vite`, `vitest`, `@testing-library/react`, `@playwright/test`, `supabase` CLI, `wrangler`, `eslint`, `prettier`, `fast-check`.

No state-management library in v1 (TanStack Query plus one auth context is enough). No UI kit beyond shadcn primitives. No ORM.

---

## 5. Supabase Architecture — What It Does and What We Build

### 5.1 Components in SplitIt

| Component | Role | Managed by Supabase? |
|---|---|---|
| **Postgres** | Single source of truth for profiles, groups, expenses, allocations, settlements, activity, audit | Yes; we own schema and data |
| **Auth (GoTrue)** | Sign-up, sign-in, email verification, password reset, OAuth (P2), sessions, JWT issuance | Yes |
| **PostgREST (Data API)** | Auto-generated REST for tables/views/functions, authorised by JWT + RLS | Yes |
| **Row Level Security** | Per-row authorisation inside Postgres; the real security boundary | Postgres feature; **we write every policy** |
| **SQL functions and triggers** | Atomic financial writes, audit capture, derived views | **We write** |
| **Migrations** | Versioned schema changes applied by the Supabase CLI | Tooling; **we write** |
| **Storage** | Receipts and avatars (P2), with storage RLS | Yes; we write policies |
| **Realtime** | Live activity and notifications (P2) | Yes; we authorise |
| **pg_cron / pg_net** | Scheduled cleanup, recurring expenses (P2), reminders | Extensions; we schedule |
| **Edge Functions** | **Not used.** Business logic lives in Workers; a second serverless platform adds no value | — |
| **Logs and advisors** | Query stats, auth logs, security advisors | Yes |

### 5.2 What Supabase does *not* do

Supabase provides infrastructure, not domain logic. We must implement and test:

- Every table, constraint, index and RLS policy.
- Expense splitting for all five modes and multiple payers.
- Balance derivation and pairwise obligations.
- Debt simplification.
- Settlements, partial settlements and reversals.
- Activity events, notifications, invite tokens and the audit trail.
- Rate limiting, idempotency and the API error contract.
- Reports, exports and dashboards.

No assumption is made that Supabase computes balances or "understands" expenses.

### 5.3 Keys, roles and clients

| Key / role | Where it lives | Privileges | Rules |
|---|---|---|---|
| `sb_publishable_...` | Browser bundle, Worker vars | Same as legacy `anon`; subject to RLS | Safe to expose; always paired with RLS |
| `sb_secret_...` | Worker secret only; CI secret for admin tasks | **Bypasses RLS**; full data access | Never in the browser, never in `VITE_*`, never logged |
| `authenticated` Postgres role | Implicit via the user JWT | Whatever grants + RLS allow | Default for every user request |
| `anon` Postgres role | Requests with only the publishable key | Minimal | Public metadata only |
| `supabase_auth_admin` | Internal | Auth schema | Never impersonate |

Three clients exist:

1. **Browser client** — publishable key + persisted user session. Used for auth, simple reads, Realtime and Storage uploads.
2. **Worker user client** — publishable key + `Authorization: Bearer <user JWT>` from the request. Used for all user-scoped work so RLS evaluates the real user.
3. **Worker admin client** — secret key. Used only for explicitly privileged, audited operations, always with a comment explaining why the user client is insufficient.

> **Anti-pattern we will not use:** the admin client "to make RLS stop failing". If a query needs the admin client, either the policy or the query is wrong.

### 5.4 Local parity

`supabase start` runs Postgres, Auth, PostgREST, Storage, Realtime, Studio and a local mail catcher in Docker. Tests run against the same engine as production. `wrangler dev` runs the Worker with `.dev.vars`. The full stack works offline and deterministically.

---

## 6. System Architecture

### 6.1 Context

```mermaid
flowchart LR
    U["User (browser)"] -->|HTTPS| CF["Cloudflare edge<br/>Worker: SPA assets + /api"]
    U -->|Auth, Realtime, Storage<br/>HTTPS + user JWT| SB["Supabase platform"]
    CF -->|PostgREST / RPC<br/>HTTPS + user JWT| SB
    CF -->|Admin operations<br/>secret key| SB
    SB --- PG[("Postgres<br/>RLS + SQL functions")]
    GH["GitHub"] -->|CI: tests, migrations, deploy| CF
    GH -->|supabase db push| PG
```

### 6.2 Containers

```mermaid
flowchart TB
    subgraph Browser
      R["React SPA<br/>Router, TanStack Query, RHF+Zod"]
      SC["supabase-js<br/>session, auth, realtime, storage"]
      QR["UPI sheet<br/>QR + upi:// deep link"]
    end
    subgraph Cloudflare["Cloudflare Worker Free (single origin)"]
      AS["Static assets<br/>/ /app/* /assets/*"]
      H["Hono /api/v1/*<br/>auth · validate · rate limit · orchestrate"]
      SV["Services<br/>splits · balances · simplify · UPI intent · reports"]
      HC["Request-scoped Supabase clients"]
    end
    subgraph Supabase["Supabase Free"]
      AU["Auth / JWKS"]
      PR["PostgREST"]
      DB[("Postgres<br/>tables · views · RPC · RLS · triggers")]
      ST["Storage (P2)"]
      RT["Realtime (P2)"]
      CR["pg_cron<br/>cleanup · keep-alive"]
    end
    UPI["User's UPI app"]
    R --> AS
    R -->|"/api/*"| H
    R --> SC
    R --> QR
    QR -->|"upi://pay (user confirms)"| UPI
    QR -.->|"no callback / no verification"| R
    SC --> AU
    SC --> PR
    SC --> RT
    SC --> ST
    H --> SV
    H --> HC
    HC --> PR
    PR --> DB
    H -->|verify JWT via JWKS| AU
    CR --> DB
```

### 6.3 Trust boundaries

| Boundary | Rule |
|---|---|
| Browser → Supabase | User JWT only; RLS is the boundary. The publishable key is not a secret. |
| Browser → Worker `/api` | Same origin; session JWT in `Authorization`. No cookie needed for API auth. |
| Worker → Supabase | Forward the user's JWT for user actions. Admin key only for privileged, audited actions. |
| Browser → UPI app | SplitIt hands over a standard `upi://pay` intent. **No callback and no proof of payment.** Completion is user-reported only. |
| CI → Supabase | Access token and DB password in GitHub secrets; migrations only, no ad-hoc SQL |
| CI → Cloudflare | API token scoped to one Worker and account; stored as a GitHub secret |

### 6.4 Request flows

**Authenticated write (create expense)**

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant W as Worker (Hono)
    participant A as Supabase Auth/JWKS
    participant P as PostgREST
    participant D as Postgres

    B->>W: POST /api/v1/expenses (Bearer JWT, Idempotency-Key, body)
    W->>A: Verify JWT (cached JWKS, local)
    A-->>W: claims{sub, aud, exp}
    W->>W: Zod validate + coarse authorisation
    W->>P: rpc/create_expense(payload) with user JWT
    P->>D: SECURITY DEFINER function (one transaction)
    D->>D: membership checks, insert expense/payers/participants/audit/activity
    D-->>P: expense id + version
    P-->>W: JSON
    W-->>B: 201 envelope
    Note over D: Any failure rolls back the whole transaction
```

**Read (balances)** — the Worker verifies the JWT, calls `get_group_balances` (or reads the ledger view with RLS), then computes pairwise and simplified views in TypeScript. No writes; safe to cache briefly per user.

**Auth (browser)** — the SPA calls Supabase Auth directly. The Worker is not in the login path, so verification and password reset keep working even if the API is unavailable.

**Settlement with UPI assistance**

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant W as Worker
    participant D as Postgres
    participant U as UPI app
    B->>W: POST /api/v1/settlements/upi-intent {toUserId, amountMinor}
    W->>D: read recipient payment details (RLS-checked)
    D-->>W: UPI ID + display name
    W-->>B: {upiUri, note, reference}
    B->>B: render QR (client-side) + copy button
    B->>U: open upi://pay?... (user completes outside SplitIt)
    U-->>B: user returns manually (no callback)
    B->>W: POST /api/v1/settlements {status: user-reported}
    W->>D: insert settlement (pending) → balance reduces immediately
    Note over B,D: Nothing here proves payment. Only the recipient can optionally confirm.
```

---

## 7. Frontend Architecture

### 7.1 Principles

- Mobile-first; desktop is an enhancement.
- Server state is never copied into a global store. TanStack Query is the cache.
- Financial writes are never optimistically applied to balances. Comments and read toggles may be optimistic.
- Forms validate on the client for UX and on the server for truth, using the same Zod schema.
- Money is rendered only through one formatter that understands minor units and currency exponents.
- Accessibility is part of "done": keyboard reachable, labelled inputs, visible focus, 4.5:1 contrast.

### 7.2 Routes

| Route | Page | Auth | Notes |
|---|---|---|---|
| `/` | Landing | Public | Redirect to `/app` if signed in |
| `/login` | Sign in | Public | Email + password; link to reset |
| `/signup` | Sign up | Public | Password rules; terms |
| `/verify-email` | Verification status | Public | Resend with cooldown |
| `/forgot-password` | Request reset | Public | Generic success message |
| `/reset-password` | Set new password | Recovery session | Handles expired links |
| `/auth/callback` | OAuth / email link handler | Public | P2 |
| `/join/:token` | Accept group invite | Auth (redirect back) | Preview before joining |
| `/app` | Dashboard | Auth | Net balance, groups, recent activity |
| `/app/friends` | Friends | Auth | List, requests, search |
| `/app/friends/:userId` | Friend detail | Auth | Balance, shared expenses, settle |
| `/app/groups` | Groups | Auth | Cards, create CTA |
| `/app/groups/new` | Create group | Auth | Details → members |
| `/app/groups/:groupId` | Group overview | Member | Tabs: expenses / balances / activity |
| `/app/groups/:groupId/expenses` | Expenses | Member | Filters, sort, infinite list |
| `/app/groups/:groupId/balances` | Balances | Member | Who owes whom + simplify |
| `/app/groups/:groupId/activity` | Activity | Member | Feed |
| `/app/groups/:groupId/settings` | Settings | Owner/admin | Members, roles, archive, danger zone |
| `/app/expenses/new` | Add expense | Auth | `?group=` / `?with=` prefills |
| `/app/expenses/:expenseId` | Expense detail | Authorised | Edit, history, comments (P2) |
| `/app/expenses/:expenseId/edit` | Edit expense | Authorised | Same form as create |
| `/app/activity` | Personal activity | Auth | |
| `/app/notifications` | Notifications | Auth | P2 |
| `/app/settings` | Account settings | Auth | Profile, security, preferences |
| `/app/settings/security` | Password / sessions | Auth | |
| `/app/settings/payments` | UPI payment details | Auth | Optional UPI ID; visibility rules explained |
| `*` | Not found | — | |

### 7.3 Component map

**Layout:** `AppShell`, `Sidebar` (desktop), `TopBar`, `BottomNav` (mobile), `PageHeader`, `Container`, `AuthLayout`, `SettingsLayout`.

**Domain:** `BalanceCard`, `BalanceSummary`, `GroupCard`, `GroupHeader`, `MemberAvatarStack`, `ExpenseList`, `ExpenseListItem`, `ExpenseDetail`, `ExpenseForm`, `PayerEditor`, `SplitEditor` (+ `EqualSplit`, `ExactSplit`, `PercentSplit`, `ShareSplit`), `SplitPreview`, `ParticipantPicker`, `MemberPicker`, `CurrencyInput` (INR, paise-aware), `AmountDisplay`, `SettleUpDialog`, `UpiPaymentSheet`, `UpiQrCode`, `CopyField`, `SettlementStatusBadge`, `DisputeSettlementDialog`, `DebtList`, `SimplifiedDebtList`, `ActivityFeed`, `CommentThread`, `NotificationBell`, `InviteDialog`, `RoleBadge`.

**State/UX:** `QueryBoundary` (loading/error/empty in one), `EmptyState`, `ErrorState`, `Skeleton`, `ConfirmDialog`, `Toast`, `VersionConflictDialog`, `OfflineBanner`, `ErrorBoundary`, `PageTitle`.

**Forms:** one `ExpenseForm` powers create and edit. A `useExpenseDraft` reducer owns payer, participant and split state so every mode shares validation and preview logic.

### 7.4 State management

| State | Owner | Notes |
|---|---|---|
| Session, user, claims | `AuthProvider` context + supabase-js listener | Single source; `onAuthStateChange` updates it |
| Server data | TanStack Query | Keys include `userId`; mutations invalidate the smallest correct set |
| Form/draft state | RHF + reducer | Local to the form route |
| UI state (modals, tabs, filters) | URL search params where shareable, else local | Filters survive refresh |
| Toasts | Small context | No library needed |

**Query keys:** `['me']`, `['groups']`, `['group', id]`, `['group', id, 'balances']`, `['expenses', {groupId, cursor, filters}]`, `['expense', id]`, `['friends']`. Creating an expense invalidates group balances, the expense list and the dashboard; a settlement invalidates balances and activity.

### 7.5 API integration

- `lib/api.ts` exposes `apiFetch<T>(path, options)`: attaches the current access token, retries once after a 401 by refreshing the session, maps the error envelope to a typed `ApiError`, and adds `Idempotency-Key` for POSTs.
- Zod parses responses at the boundary in development; production trusts generated types plus explicit error handling.
- Reads that RLS can answer directly (member list, categories) may use PostgREST; financial writes always go through the API.
- `AbortController` on navigation; TanStack Query handles cancellation and retries with backoff.

### 7.6 Loading, error, empty and edge states

| Situation | UI behaviour |
|---|---|
| Initial route load | Route-level skeleton matching the final layout; no layout shift |
| List load | Six skeleton rows |
| Slow network | Inline progress after 400 ms; never a full-screen spinner over content |
| 401 | Silent refresh once; then redirect to `/login?next=` |
| 403 | "You don't have access to this group" page, not a raw error |
| 404 | Friendly not-found with a back action |
| 409 version conflict | Dialog: "This expense changed" → compare and reload |
| 422 | Field errors mapped to inputs |
| 429 | Toast with a retry-after countdown |
| Offline / failed mutation | Banner + explicit retry; never claim success |
| Empty groups | Illustration + "Create a group" |
| Empty expenses | "Add the first expense" + split explainer |
| Zero balances | "All settled up" state |
| Single-member group | Inline hint to add people |
| Archived group | Read-only banner |
| Recipient has no UPI ID | Copy/share fallback + "record payment manually"; no QR |
| No UPI app / desktop browser | Copy UPI ID and show QR; explain that the user completes payment elsewhere |
| Settlement pending | Amber "Reported by payer — awaiting confirmation" badge |
| Settlement disputed | Red "Disputed by recipient" badge with reason and resolution actions |
| UPI return without payment | Nothing changes automatically; the user must record the payment |

### 7.7 Responsive and visual design

- Breakpoints: `<640` mobile (bottom nav, stacked cards), `640–1024` tablet (two columns), `>1024` desktop (sidebar + content + context panel).
- Tables become cards on mobile; never horizontal-scroll a financial table on a phone.
- Touch targets ≥ 44 px; amount inputs use `inputMode="decimal"` and select-all on focus.
- Money uses `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`: `₹1,23,456.78` (lakh/crore grouping), tabular numerals, and a single shared formatter fed by paise.
- UPI QR is large enough to scan from another phone (≥ 200 px), with the payee name and amount shown as text beside it.
- Dark mode via CSS variables; respect `prefers-color-scheme`.
- Reduced motion respected; no animated counters on financial values.
- One accent colour; semantic credit/debt colours that pass contrast.

---

## 8. Backend Architecture

### 8.1 Request pipeline

```mermaid
flowchart LR
    REQ["Request"] --> MW["Middleware<br/>requestId · logging · secureHeaders · CORS(dev) · bodyLimit"]
    MW --> AUTH["Auth<br/>verify JWT · load claims"]
    AUTH --> RL["Rate limit"]
    RL --> VAL["Zod validation"]
    VAL --> ROUTE["Route handler"]
    ROUTE --> SVC["Domain service"]
    SVC --> RPC["Postgres RPC (atomic writes)"]
    SVC --> Q["PostgREST reads (RLS)"]
    SVC --> PURE["Pure functions<br/>split · simplify · format"]
    RPC --> DB[("Postgres")]
    Q --> DB
    ROUTE --> RES["Response envelope"]
    SVC -.->|waitUntil| BG["Background task<br/>email · fan-out"]
```

### 8.2 Modules

| Module | Responsibility | Writes |
|---|---|---|
| `auth` | Verify JWT, load profile, email-verified gate, onboarding state | no |
| `me` | Profile, settings, bootstrap payload | yes (profile) |
| `users` | Safe user search, public projection | no |
| `friends` | Requests, accept/decline, remove, friend balance | yes (RPC) |
| `groups` | CRUD, members, roles, invites, settings, archive | yes (RPC) |
| `expenses` | CRUD, preview, history, comments (P2), attachments (P2) | yes (RPC) |
| `balances` | Net, per-group, per-friend, pairwise, simplify, explain | no |
| `settlements` | Record, confirm, dispute, void, history, UPI intent | yes (RPC) |
| `payments` | Optional UPI ID, recipient payment details, UPI intent generation | yes (RPC) |
| `activity` | Feed queries and event formatting | no |
| `notifications` | List, mark read, preferences (P2) | yes |
| `reports` | Summaries and exports (P2) | no |
| `meta` | Categories, currencies, app config | no |

### 8.3 Authentication middleware

1. Read `Authorization: Bearer <jwt>`.
2. Verify the signature against the project JWKS (cached), then check `iss = ${SUPABASE_URL}/auth/v1`, `aud = authenticated`, and `exp` with a small clock tolerance.
3. Extract `sub` (user id), `role` and `session_id`.
4. Load the caller's `profiles` row and `email_verified_at`.
5. Reject unverified users on write routes with `403 EMAIL_NOT_VERIFIED`.
6. Attach `{ userId, claims, profile }` to the request context.

Preferred implementation: `supabase.auth.getClaims(token)` (JWKS + WebCrypto, cached) or `jose.createRemoteJWKSet` + `jwtVerify`. `@supabase/server`'s `withSupabase` is a possible simplification but is still public beta; do not make it a hard v1 dependency.

### 8.4 Request-scoped Supabase clients

```ts
// Sketch only — not application code.
function supabaseForUser(env: Env, accessToken: string) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}
```

No module-scope client that holds auth state or timers. Each request builds what it needs; this avoids cross-request state in Workers and costs nothing meaningful over HTTPS.

### 8.5 Error contract

```json
{
  "error": {
    "code": "EXPENSE_VERSION_CONFLICT",
    "message": "This expense was changed by someone else.",
    "details": { "currentVersion": 4 },
    "requestId": "req_01J..."
  }
}
```

| HTTP | Codes | Source |
|---|---|---|
| 400 | `BAD_REQUEST` | Malformed JSON, missing header |
| 401 | `UNAUTHENTICATED` | Missing/invalid/expired JWT |
| 403 | `FORBIDDEN`, `EMAIL_NOT_VERIFIED`, `NOT_GROUP_MEMBER`, `PAYMENT_DETAILS_NOT_VISIBLE` | Authorisation |
| 404 | `NOT_FOUND`, `PAYMENT_DETAILS_NOT_SET` | Missing or invisible resource (do not leak existence) |
| 409 | `VERSION_CONFLICT`, `ALREADY_MEMBER`, `DUPLICATE_REQUEST`, `IDEMPOTENCY_MISMATCH`, `SETTLEMENT_NOT_CONFIRMABLE`, `SETTLEMENT_ALREADY_VOIDED` | State conflicts |
| 413 | `PAYLOAD_TOO_LARGE` | Body limit |
| 422 | `VALIDATION_FAILED`, `UPI_ID_INVALID`, `UPI_INTENT_UNAVAILABLE` | Zod issues, allocation mismatch, bad VPA |
| 429 | `RATE_LIMITED` | Rate limiter |
| 500 | `INTERNAL` | Unexpected; log with requestId, never leak SQL |

Postgres RPCs raise stable SQLSTATEs (for example `PT409` conflict, `PT422` domain validation). One mapper converts them. Raw PostgREST messages never reach the client.

### 8.6 Rate limiting and abuse control

| Scope | Initial limit | Mechanism |
|---|---|---|
| Auth endpoints | Managed by Supabase Auth; add Turnstile if abuse appears | Provider + client cooldown |
| `GET /users/search` | 20/min/user; 5/min for exact-email attempts | Workers rate-limit binding + DB fallback |
| Writes | 60/min/user | Workers binding |
| Invite creation | 10/hour/user | Binding + DB uniqueness |
| Payment-details lookup | 30/min/user | Binding |
| UPI intent generation | 20/min/user | Binding |
| Export/report | 5/min/user | Binding |
| Sensitive IP-level | 300/min | Binding |

The Workers rate-limit binding is configured in `wrangler.jsonc`. If the account cannot use it, fall back to a Postgres counter function with `pg_cron` cleanup. Limits are always server-side.

### 8.7 Idempotency, background work and free-tier upkeep

- Every state-changing POST accepts `Idempotency-Key` (UUID generated by the client). The RPC stores `(user_id, key, endpoint, request_hash, status, response)` and returns the stored response on replay. The same key with a different body is `409 IDEMPOTENCY_MISMATCH`.
- `ctx.waitUntil()` is used only for non-critical post-response work (email dispatch, analytics). It is never used for work whose failure would corrupt financial state.
- No long-running jobs in the Worker. Scheduled work runs through Cloudflare Cron Triggers calling a protected internal route, or `pg_cron` for pure SQL tasks.
- **Free-tier keep-alive:** one Cron Trigger calls `/internal/keepalive` every 3 days; it performs a single lightweight Supabase query (count on a tiny table) with the secret key. This reduces the chance of the Supabase Free project pausing after 7 days of inactivity. It is best-effort: a paused project still needs a manual dashboard restore.
- **Free-tier housekeeping:** `pg_cron` deletes expired idempotency keys and invite tokens; one additional Cron Trigger can run a weekly `supabase db dump` workflow via GitHub Actions (see §19.7).

---

## 9. Database Design

### 9.1 Conventions

| Convention | Rule |
|---|---|
| Keys | `uuid` primary keys, default `gen_random_uuid()` |
| Naming | `snake_case`; plural tables; `_id` foreign keys; `*_at` timestamptz; `*_minor` integer money |
| Timestamps | `timestamptz` in UTC; `expense_date` is a `date` (the user's local calendar day) |
| Money | `BIGINT` minor units + `currency char(3)`; per-expense cap `1e9` minor units |
| Enums | Native Postgres enums for closed sets; lookup tables for user-extensible sets (categories) |
| Deletes | Soft delete (`deleted_at`) for user-facing entities; financial rows are never hard-deleted in normal operation |
| Updates | `updated_at` maintained by trigger; `version int` on `expenses` for optimistic concurrency |
| RLS | Enabled on **every** table; default deny; named policies `<table>_<action>_<audience>` |
| Grants | `authenticated` gets `SELECT` on financial tables; writes only through RPC functions |
| Search path | Security-definer functions set `search_path = ''` and fully qualify objects |
| Extensions | `pgcrypto`, `citext`, `pg_trgm` (P2 search), `pg_cron` |

### 9.2 Identity and group ERD

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1"
    PROFILES ||--o{ FRIENDSHIPS : "requests"
    PROFILES ||--o{ GROUP_MEMBERS : "joins"
    GROUPS ||--o{ GROUP_MEMBERS : "has"
    GROUPS ||--o{ GROUP_INVITATIONS : "issues"
    PROFILES ||--o{ GROUP_INVITATIONS : "created_by"
    GROUPS ||--o{ EXPENSES : "contains"
    GROUPS ||--o{ SETTLEMENTS : "contains"
    PROFILES ||--|| USER_SETTINGS : "has"
    PROFILES ||--o| PAYMENT_DETAILS : "saves UPI"
    AUTH_USERS {
      uuid id PK
      text email
      timestamptz email_confirmed_at
    }
    PROFILES {
      uuid id PK
      citext email UK
      text display_name
      text avatar_url
      char default_currency
      text timezone
      timestamptz email_verified_at
      timestamptz deleted_at
    }
    FRIENDSHIPS {
      uuid id PK
      uuid requester_id FK
      uuid addressee_id FK
      text status
      timestamptz responded_at
    }
    GROUPS {
      uuid id PK
      text name
      text category
      char currency
      boolean simplify_debts
      uuid created_by FK
      timestamptz archived_at
    }
    GROUP_MEMBERS {
      uuid group_id PK
      uuid user_id PK
      text role
      timestamptz joined_at
      timestamptz left_at
    }
    GROUP_INVITATIONS {
      uuid id PK
      uuid group_id FK
      text token_hash UK
      text invited_email
      uuid invited_by FK
      timestamptz expires_at
      timestamptz accepted_at
    }
    PAYMENT_DETAILS {
      uuid user_id PK
      citext upi_id
      text payee_name
      timestamptz updated_at
    }
```

### 9.3 Financial ERD

```mermaid
erDiagram
    EXPENSES ||--o{ EXPENSE_PAYERS : "paid via"
    EXPENSES ||--o{ EXPENSE_PARTICIPANTS : "owed by"
    EXPENSES ||--o{ EXPENSE_COMMENTS : "has"
    EXPENSES ||--o{ EXPENSE_ATTACHMENTS : "has"
    EXPENSES }o--|| EXPENSE_CATEGORIES : "categorised"
    GROUPS ||--o{ ACTIVITY_EVENTS : "logs"
    PROFILES ||--o{ SETTLEMENTS : "from/to"
    PROFILES ||--o{ NOTIFICATIONS : "receives"
    EXPENSES {
      uuid id PK
      uuid group_id FK
      bigint amount_minor
      char currency
      text split_method
      int version
      uuid created_by FK
      date expense_date
      timestamptz deleted_at
    }
    EXPENSE_PAYERS {
      uuid id PK
      uuid expense_id FK
      uuid user_id FK
      bigint amount_minor
    }
    EXPENSE_PARTICIPANTS {
      uuid id PK
      uuid expense_id FK
      uuid user_id FK
      bigint owed_minor
      int percent_bp
      numeric share_units
    }
    SETTLEMENTS {
      uuid id PK
      uuid group_id FK
      uuid from_user_id FK
      uuid to_user_id FK
      bigint amount_minor
      text status
      timestamptz voided_at
    }
    ACTIVITY_EVENTS {
      uuid id PK
      uuid group_id FK
      uuid actor_id FK
      text type
      jsonb payload
    }
```

### 9.4 Tables

#### 9.4.1 `profiles`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK, FK → `auth.users(id)` on delete cascade |
| `email` | citext | not null, unique; synced from Auth; used for exact-match search only |
| `display_name` | text | not null, 1–80 chars |
| `avatar_url` | text | nullable |
| `default_currency` | char(3) | not null default `'INR'`, FK → `currencies(code)` |
| `timezone` | text | not null default `'Asia/Kolkata'` |
| `email_verified_at` | timestamptz | nullable; set by trigger when Auth confirms |
| `onboarded_at` | timestamptz | nullable |
| `deleted_at` | timestamptz | nullable (anonymised account) |
| `created_at`, `updated_at` | timestamptz | defaults + trigger |

Indexes: unique `lower(email)`; trigram on `display_name` (P2); partial `where deleted_at is null`.

Triggers: on `auth.users` insert → create profile and `user_settings`; on `email_confirmed_at` update → set `profiles.email_verified_at`; backfill during migration.

#### 9.4.2 `friendships`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `requester_id` | uuid | FK profiles, not null |
| `addressee_id` | uuid | FK profiles, not null |
| `status` | `friendship_status` | `pending`, `accepted`, `rejected`, `cancelled`, `blocked` |
| `created_at`, `responded_at`, `updated_at` | timestamptz | |

Constraints: `requester_id <> addressee_id`; unique index on `(least(requester_id, addressee_id), greatest(requester_id, addressee_id))` so a pair has exactly one relationship row.

#### 9.4.3 `groups`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `name` | text | not null, 1–120 |
| `description` | text | nullable, ≤ 1000 |
| `category` | `group_category` | `home`, `trip`, `couple`, `event`, `general`, `other` |
| `currency` | char(3) | not null default `'INR'`; only INR in MVP; immutable once expenses exist |
| `simplify_debts` | boolean | not null default true |
| `created_by` | uuid | FK profiles |
| `cover_url` | text | nullable (P2) |
| `archived_at` | timestamptz | nullable |
| `created_at`, `updated_at`, `deleted_at` | timestamptz | |

Indexes: `(created_by)`; partial `where deleted_at is null`.

#### 9.4.4 `group_members`

| Column | Type | Constraints |
|---|---|---|
| `group_id` | uuid | PK part, FK groups on delete cascade |
| `user_id` | uuid | PK part, FK profiles |
| `role` | `member_role` | `owner`, `admin`, `member` |
| `joined_at` | timestamptz | not null default now |
| `invited_by` | uuid | nullable |
| `left_at` | timestamptz | nullable; rejoining clears it |

Rules enforced by RPC: at least one owner at all times; only an owner can change ownership; an admin cannot remove an owner. A user with financial history may leave; history remains.

Index: `(user_id) where left_at is null`.

#### 9.4.5 `group_invitations`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `group_id` | uuid | FK groups |
| `token_hash` | text | unique, not null (SHA-256 of a 32-byte random token) |
| `invited_email` | citext | nullable (email invite, P2) |
| `invited_user_id` | uuid | nullable (direct invite) |
| `invited_by` | uuid | FK profiles |
| `expires_at` | timestamptz | not null (default now + 7 days) |
| `accepted_at`, `revoked_at` | timestamptz | nullable |
| `created_at` | timestamptz | |

Partial unique: one active invite per `(group_id, invited_user_id)`. Accepting requires a matching token hash, not expired, not revoked, and the user not already a member. The raw token is never stored.

#### 9.4.6 `expense_categories`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `key` | text unique | `food`, `rent`, `utilities`, `transport`, `travel`, `entertainment`, `shopping`, `health`, `gift`, `other` |
| `name` | text | Display name |
| `icon` | text | Icon key for the UI |
| `is_system` | boolean | System categories cannot be deleted |
| `created_by` | uuid nullable | Custom categories (P2) |
| `sort_order` | int | |

Seeded by migration; system rows are never duplicated per user.

#### 9.4.7 `expenses`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `group_id` | uuid | FK groups, nullable for friend expenses |
| `description` | text | not null, 1–200 |
| `notes` | text | nullable, ≤ 2000 |
| `category_id` | uuid | FK categories, not null |
| `amount_minor` | bigint | > 0 and ≤ 1e9 |
| `currency` | char(3) | FK currencies; must be `INR`; equals group currency if grouped |
| `split_method` | `split_method` | `equal`, `exact`, `percent`, `shares` |
| `expense_date` | date | not null; not more than 5 years past or 1 day future |
| `created_by`, `updated_by` | uuid | FK profiles |
| `version` | int | not null default 1 |
| `client_request_id` | uuid | nullable; links to the idempotency key |
| `deleted_at`, `deleted_by` | timestamptz, uuid | nullable |
| `created_at`, `updated_at` | timestamptz | |

Indexes: `(group_id, expense_date desc) where deleted_at is null`; `(created_by)`; `(category_id)`; `(expense_date)`.

Invariant enforced in the RPC: `sum(expense_payers.amount_minor) = amount_minor` and `sum(expense_participants.owed_minor) = amount_minor`.

#### 9.4.8 `expense_payers`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `expense_id` | uuid | FK expenses on delete cascade |
| `user_id` | uuid | FK profiles |
| `amount_minor` | bigint | ≥ 0 |
| `created_at` | timestamptz | |

Unique `(expense_id, user_id)`. At least one payer per expense is enforced by the function.

#### 9.4.9 `expense_participants`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `expense_id` | uuid | FK expenses on delete cascade |
| `user_id` | uuid | FK profiles |
| `owed_minor` | bigint | ≥ 0; computed and stored for reproducibility |
| `percent_bp` | int | nullable, 0–10000; required for `percent` |
| `share_units` | numeric(12,4) | nullable, > 0; required for `shares` |
| `is_excluded` | boolean | not null default false |
| `created_at` | timestamptz | |

Unique `(expense_id, user_id)`. `owed_minor = 0` is allowed only for an explicitly included zero participant.

**Why store both inputs and outputs?** `percent_bp` and `share_units` explain the split to users; `owed_minor` is the exact integer the ledger uses. Recomputing on read would make history drift if an algorithm changes. Store the result and version the algorithm in code and tests.

#### 9.4.10 `settlements`

| Column | Type | Constraints |
|---|---|---|
| `id` | uuid | PK |
| `group_id` | uuid | FK groups, nullable for a friend settlement |
| `from_user_id` | uuid | FK profiles (payer) |
| `to_user_id` | uuid | FK profiles (receiver) |
| `amount_minor` | bigint | > 0, ≤ 1e9 |
| `currency` | char(3) | FK currencies |
| `method` | `settlement_method` | `cash`, `upi`, `bank`, `card`, `other` |
| `status` | `settlement_status` | `pending`, `confirmed`, `disputed`, `voided` |
| `verification` | `settlement_verification` | `user_reported` (default), `recipient_confirmed`; never bank-verified |
| `payer_reference` | text | nullable; user-entered UPI/bank reference (never verified) |
| `note` | text | nullable |
| `settled_on` | date | not null |
| `recorded_by` | uuid | FK profiles; who clicked "record payment" |
| `confirmed_at`, `confirmed_by` | timestamptz, uuid | nullable; must differ from `recorded_by` |
| `disputed_at`, `disputed_by`, `dispute_reason` | timestamptz, uuid, text | nullable |
| `voided_at`, `voided_by`, `void_reason` | timestamptz, uuid, text | nullable |
| `created_at`, `updated_at` | timestamptz | |

Check `from_user_id <> to_user_id`. Indexes: `(group_id, settled_on desc)`, `(from_user_id)`, `(to_user_id)`, `(status)`.

**Semantics (approved):** recording a settlement reduces the outstanding balance **immediately**, including while `pending`. Status is a trust workflow, not a ledger switch. `disputed` is a flag that keeps the ledger effect (both parties still see the money as paid) until either party voids it; the UI shows the dispute prominently. `voided` rows are excluded from every balance view and are never deleted. `verification` describes only who reported/confirmed it; it never means a bank or UPI transaction was independently verified.

#### 9.4.11 `payment_details`

| Column | Type | Constraints |
|---|---|---|
| `user_id` | uuid | PK, FK profiles on delete cascade |
| `upi_id` | citext | nullable; `CHECK (upi_id IS NULL OR upi_id ~ '^[A-Za-z0-9._-]{2,256}@[A-Za-z]{2,64}$')` |
| `payee_name` | text | nullable; defaults to `profiles.display_name` |
| `updated_at` | timestamptz | not null default now |

RLS: the owner can read/write their row; an accepted friend or an active group co-member may read `upi_id` and `payee_name`; nobody else. The table is never exposed through public search. The API never returns a UPI ID unless the caller is authorised by friendship or shared group membership.

#### 9.4.12 Supporting tables

| Table | Purpose | Key columns |
|---|---|---|
| `user_settings` | Per-user preferences | `user_id PK`, notification flags, `simplify_default`, `locale` |
| `expense_comments` | Discussion (P2) | `id`, `expense_id`, `author_id`, `body`, `deleted_at` |
| `expense_attachments` | Receipt metadata (P2) | `id`, `expense_id`, `storage_path`, `mime`, `size_bytes`, `uploaded_by` |
| `activity_events` | Append-only feed | `id`, `group_id`, `actor_id`, `type`, `subject_type`, `subject_id`, `payload jsonb`, `created_at` |
| `notifications` | In-app notifications (P2) | `id`, `user_id`, `type`, `title`, `body`, `data`, `read_at` |
| `audit_log` | Before/after snapshots | `id`, `actor_id`, `action`, `entity`, `entity_id`, `before`, `after`, `request_id`, `created_at` |
| `idempotency_keys` | Safe retries | `(user_id, key) PK`, `endpoint`, `request_hash`, `response`, `expires_at` |
| `currencies` | ISO codes and exponents; **only `INR` is seeded in MVP** | `code PK`, `minor_units`, `symbol` |
| `fx_rates` | P2 multi-currency; unused in MVP | `base`, `quote`, `rate numeric(20,10)`, `as_of` |
| `recurring_expense_templates` | P2 | `id`, `group_id`, `template jsonb`, `rrule`, `next_run_at` |

### 9.5 Derived views and functions

**Ledger view (conceptual)**

```sql
create view public.v_ledger_entries
with (security_invoker = true) as
select e.group_id, e.currency, e.id as ref_id, 'expense_payer' as kind,
       p.user_id, p.amount_minor as delta_minor, e.expense_date as occurred_on
from public.expense_payers p
join public.expenses e on e.id = p.expense_id
where e.deleted_at is null
union all
select e.group_id, e.currency, e.id, 'expense_participant',
       pt.user_id, -pt.owed_minor, e.expense_date
from public.expense_participants pt
join public.expenses e on e.id = pt.expense_id
where e.deleted_at is null
union all
select s.group_id, s.currency, s.id, 'settlement_sender',
       s.from_user_id, s.amount_minor, s.settled_on
from public.settlements s
where s.voided_at is null
union all
select s.group_id, s.currency, s.id, 'settlement_receiver',
       s.to_user_id, -s.amount_minor, s.settled_on
from public.settlements s
where s.voided_at is null;
```

Sign convention: **positive = they are owed / they paid; negative = they owe.** Every group sums to exactly zero by construction. Only `voided` settlements are excluded; `pending`, `confirmed` and `disputed` all count because the payer has reported that money moved.

**Functions**

| Function | Type | Purpose |
|---|---|---|
| `is_group_member(gid)` | stable, security definer | RLS helper; avoids recursive policies |
| `is_group_admin(gid)` | stable, security definer | Owner/admin check |
| `can_see_expense(eid)` | stable, security definer | Creator, payer, participant or group member |
| `get_group_balances(gid)` | stable, security invoker | `(user_id, net_minor)` from the ledger |
| `get_overall_balances()` | stable, security invoker | Per-group and total for `auth.uid()` |
| `get_friend_balance(other uuid)` | stable, security invoker | Direct + group obligations |
| `create_expense(payload jsonb)` | volatile, security definer | Atomic create + idempotency + audit + activity |
| `update_expense(eid, payload, expected_version)` | volatile, security definer | Version-checked update, rebuild allocations, audit |
| `delete_expense(eid, expected_version)` | volatile, security definer | Soft delete + audit + activity |
| `record_settlement(payload)` | volatile, security definer | Insert with status `pending`/`confirmed`, immediate ledger effect, idempotent, activity |
| `confirm_settlement(sid)` | volatile, security definer | Counterparty confirmation only; sets `confirmed` + `recipient_confirmed` |
| `dispute_settlement(sid, reason)` | volatile, security definer | Sets `disputed`; keeps ledger effect until voided |
| `void_settlement(sid, reason)` | volatile, security definer | Soft void + audit; removes ledger effect |
| `set_payment_details(upi_id)` | volatile, security definer | Validate and upsert the caller's UPI ID |
| `get_payment_details(target uuid)` | stable, security definer | Return UPI details only to self, accepted friend, or active co-member |
| `build_upi_intent(payload)` | stable, security definer | Validate and return an encoded UPI URI; never creates a settlement |
| `create_group(payload)` | volatile, security definer | Group + owner member + settings |
| `respond_friend_request(fid, action)` | volatile, security definer | Accept, reject, or cancel (requester) |
| `accept_group_invite(token)` | volatile, security definer | Hash check, expiry, membership |
| `get_invite_preview(token)` | stable, security definer | Public-safe preview only: group name + member count; no member identities |
| `search_users(q)` | stable, security definer | Masked projection, exact email + name prefix |
| `cleanup_idempotency_keys()` | volatile, security definer | Cron; deletes rows older than 7 days |

**Write model:** all financial writes go through `security definer` functions that (a) read `auth.uid()`, (b) perform explicit membership/role checks, (c) validate totals, and (d) write every child row in one transaction. `authenticated` has `SELECT` grants only on `expenses`, `expense_payers`, `expense_participants` and `settlements`; direct inserts are revoked. This is the strongest defence against partial writes and tampering.

### 9.6 RLS policy catalogue

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `profiles` | Self; others via masked view | Trigger/self only | Self | — |
| `user_settings` | Self | Self | Self | — |
| `friendships` | Either party | Requester = self, pending | Addressee (respond), either (remove) | — |
| `groups` | Active members | RPC only | Owner/admin via RPC | Soft delete via RPC |
| `group_members` | Fellow active members | RPC | RPC | RPC |
| `group_invitations` | Owner/admin | RPC | RPC | RPC |
| `expenses` | Group members, creator, payer, participant | RPC only | RPC only | RPC only |
| `expense_payers` | Those who can see the expense | Revoked | Revoked | Revoked |
| `expense_participants` | Those who can see the expense | Revoked | Revoked | Revoked |
| `expense_comments` | Those who can see the expense | Author = self | Author | Soft delete |
| `expense_attachments` | Those who can see the expense | Uploader via signed path | Uploader | Soft delete |
| `settlements` | From/to user or group member | RPC only | RPC only | RPC only |
| `payment_details` | Self; accepted friends; active co-members (UPI ID + payee name only) | Self (own row) | Self | — |
| `activity_events` | Group members or actor | Trigger only | — | — |
| `notifications` | Self | RPC/trigger | Self (`read_at`) | — |
| `audit_log` | No client access | Trigger only | — | — |
| `idempotency_keys` | No client access | RPC | — | Cron |

**Policy rules:**
- Wrap `auth.uid()` in a subquery — `(select auth.uid())` — so it is evaluated once per statement instead of per row.
- Index every column referenced by a policy (`user_id`, `group_id`).
- Use a single `FOR ALL` policy only when the rule is truly identical; otherwise separate per-command policies are easier to audit.
- Never reference a table inside its own policy without a `security definer` helper; that causes infinite recursion on `group_members`.
- Test with a second user, never by eyeballing SQL.
- `payment_details` is the only directly user-writable table; its `CHECK` validates the VPA and its policies restrict the row to `auth.uid() = user_id`.

### 9.7 Triggers

| Trigger | Table | Purpose |
|---|---|---|
| `handle_new_user` | `auth.users` after insert | Create profile and settings |
| `sync_email_verified` | `auth.users` after update | Mirror `email_confirmed_at` |
| `set_updated_at` | most tables | Maintain `updated_at` |
| `expense_audit` | `expenses`, payers, participants, settlements | Write before/after JSON to `audit_log` |
| `expense_activity` | `expenses`, `settlements` | Insert `activity_events` in the same transaction |
| `validate_group_member` | `group_members` | Prevent removing the last owner |

Triggers are defensive and audit-oriented; they do not replace RPC validation.

### 9.8 Migrations and seed

- One SQL file per logical change: `supabase migration new <name>`.
- Forward-only in normal flow; a rollback is a new forward migration.
- Every migration includes RLS policies for any new table **in the same file**. A table without a policy never reaches production.
- Seed (local/dev only): the `INR` currency row, system categories, two demo users, one group, sample expenses to validate balances. Additional currency rows are inserted only when Phase 2 starts; MVP code rejects any non-INR currency.
- Generate types after every migration: `supabase gen types typescript --linked > packages/shared/src/db.types.ts`; commit the output.
- CI applies migrations to staging, runs RLS and integration tests, then promotes to production on `main`.

### 9.9 Integrity and concurrency

| Risk | Control |
|---|---|
| Split totals not equal to amount | Checks + RPC validation + property tests |
| Partial expense write | Single `security definer` function = one transaction |
| Stale edit overwrites a newer one | `expected_version` compared inside the function; 409 on mismatch |
| Double submit creates two expenses | `Idempotency-Key` unique per user; same key + same hash returns the stored response |
| Two settlers pay the same debt | Allowed by design (both are real payments); UI warns; overpayment is visible |
| Deleting a group with balances | Blocked with 409; archive (read-only) instead |
| Member removal changes history | Ledger is independent of current membership; RLS uses historical participation for visibility |
| Balance drift after a code change | Stored `owed_minor` is authoritative; history is never recomputed |
| Currency mismatch | Only `INR` exists in the MVP `currencies` table; expense/settlement currency must equal the group currency; enforced in RPC |
| Settlement marked "verified" without proof | Statuses limited to pending/confirmed/disputed/voided; `verification` limited to user-reported/recipient-confirmed; no gateway callback exists |
| UPI ID disclosed to strangers | `payment_details` RLS restricts reads to self, accepted friends and active co-members; never in search results |
| UPI intent injection | VPA regex validation, URL-encode every parameter, length caps, strip control characters; QR is rendered from the validated URI only |
| Disputed settlement ignored | Dispute is visible to both parties in balances and history; void is the only way to remove the ledger effect |
| Timezone day shifts | Date for the business day; UTC timestamps; profile timezone for display |
| ID leakage | UUIDs only; no exposed sequences |
| Deleted user breaks history | Anonymise profile, keep the UUID and ledger rows |

A nightly `pg_cron` job recomputes group sums, asserts zero, and alerts on mismatch.

---

## 10. API Specification

Base path `/api/v1`. JSON only. Every endpoint requires a valid Supabase user JWT in `Authorization: Bearer <access-token>` except two public endpoints: `GET /health` and `GET /invitations/:token` (invite preview). Authentication failures return 401; authorisation failures return 403 or 404 as defined in §8.5.

### 10.1 Conventions

- **Success:** `{ "data": <resource>, "meta": { "requestId": "…" } }`
- **List:** `{ "data": [...], "page": { "nextCursor": "…", "hasMore": true } }`
- **Error:** see §8.5.
- **Pagination:** cursor-based (`?cursor=<opaque>&limit=20`, max 100).
- **Idempotency:** `Idempotency-Key: <uuid>` on POSTs that create financial rows.
- **Concurrency:** PATCH requires `If-Match: "<version>"`; mismatch returns 409 with the current version.
- **Times:** ISO-8601 UTC timestamps; `YYYY-MM-DD` dates.
- **Money:** `amountMinor` integer + `currency`; never a float.

### 10.2 Health, metadata and session

Authentication is performed by the SPA directly against Supabase Auth. There are no custom password endpoints.

| Method | Path | Purpose | Request | Success | Errors |
|---|---|---|---|---|---|
| GET | `/health` | Liveness + version | — | `{status, version}` | 503 |
| GET | `/meta/categories` | System categories | — | `[category]` | 401 |
| GET | `/meta/currencies` | Currencies + exponents | — | `[currency]` | 401 |
| GET | `/me` | Bootstrap: profile, settings, unread count | — | `{profile, settings, unread, counts}` | 401 |
| PATCH | `/me` | Update name, avatar, timezone (INR is fixed in MVP) | partial body | `{profile}` | 401, 422 |
| PUT | `/me/settings` | Notification/privacy/simplify defaults | settings body | `{settings}` | 401, 422 |
| GET | `/me/payment-details` | Read own UPI ID | — | `{upiId, payeeName, updatedAt}` | 401 |
| PUT | `/me/payment-details` | Save/clear optional UPI ID | `{upiId: string \| null}` | `{upiId, payeeName, updatedAt}` | 401, 422 (`UPI_ID_INVALID`) |
| POST | `/me/onboarding` | Mark onboarding complete | `{displayName}` | `{profile}` | 401, 409, 422 |
| DELETE | `/me` | Request deletion (P2) | re-auth proof | 202 | 401, 409 |

### 10.3 Users and friends

| Method | Path | Purpose | Request | Success | Errors |
|---|---|---|---|---|---|
| GET | `/users/search?q=` | Exact email or name prefix | — | `[{id, displayName, avatarUrl, emailMasked, isFriend, requestPending}]` | 401, 422, 429 |
| GET | `/users/:userId/profile` | Masked public profile | — | `{id, displayName, avatarUrl, memberSince}` | 401, 404 |
| GET | `/friends` | Friends + balance | `?q=&cursor=` | `[{user, balanceMinor, currency}]` | 401 |
| GET | `/friends/requests` | Incoming + outgoing pending | — | `{incoming[], outgoing[]}` | 401 |
| POST | `/friends/requests` | Send request | `{userId}` or `{email}` | `201 {id, status}` | 401, 404, 409, 422, 429 |
| PATCH | `/friends/requests/:id` | Accept, reject or cancel | `{action: "accept"\|"reject"\|"cancel"}` | `{id, status}` | 401, 403, 404, 409 |
| DELETE | `/friends/requests/:id` | Cancel own request | — | 204 | 401, 403, 404 |
| DELETE | `/friends/:userId` | Remove friend | — | 204 | 401, 403, 404 |
| GET | `/users/:userId/payment-details` | Recipient UPI details (friends/co-members only) | — | `{upiId, payeeName}` | 401, 403, 404 (`PAYMENT_DETAILS_NOT_SET`) |
| GET | `/friends/:userId/balance` | Balance + breakdown | `?currency=` | `{netMinor, theyOweYouMinor, youOweThemMinor, entries[]}` | 401, 403, 404 |
| GET | `/friends/:userId/expenses` | Shared history | `?cursor=&from=&to=` | Paginated expenses | 401, 403 |

### 10.4 Groups

| Method | Path | Purpose | Request | Success | Errors |
|---|---|---|---|---|---|
| GET | `/groups` | Groups with summary | `?archived=` | `[{id, name, category, currency, memberCount, myBalanceMinor, lastActivityAt}]` | 401 |
| POST | `/groups` | Create group (currency fixed to INR) | `{name, description?, category, memberIds[]}` | `201 {group}` | 401, 403, 422, 429 |
| GET | `/groups/:id` | Details + members + permissions | — | `{group, members[], permissions}` | 401, 403, 404 |
| PATCH | `/groups/:id` | Update settings/archive | partial + `If-Match` | `{group}` | 401, 403, 404, 409, 422 |
| DELETE | `/groups/:id` | Soft delete (owner) | — | 204 | 401, 403, 404, 409 |
| GET | `/groups/:id/members` | Members + roles | — | `[{user, role, joinedAt}]` | 401, 403 |
| POST | `/groups/:id/members` | Add existing users | `{userIds[]}` | `201 {members[]}` | 401, 403, 409, 422 |
| PATCH | `/groups/:id/members/:userId` | Change role / transfer ownership | `{role}` | `{member}` | 401, 403, 409 |
| DELETE | `/groups/:id/members/:userId` | Remove member | — | 204 | 401, 403, 409 |
| POST | `/groups/:id/leave` | Leave | — | 204 | 401, 409 |
| POST | `/groups/:id/invitations` | Create invite link | `{email?, role?}` | `201 {token, url, expiresAt}` | 401, 403, 429 |
| GET | `/groups/:id/invitations` | Active invites | — | `[{id, emailMasked, expiresAt, createdBy}]` | 401, 403 |
| DELETE | `/groups/:id/invitations/:inviteId` | Revoke | — | 204 | 401, 403, 404 |
| GET | `/invitations/:token` | Preview | — | `{groupName, memberCount}` | 404, 410 |
| POST | `/invitations/:token/accept` | Join | — | `{group}` | 401, 404, 409, 410 |
| GET | `/groups/:id/activity` | Feed | `?cursor=&type=` | Paginated | 401, 403 |
| GET | `/groups/:id/balances` | Balances | `?includeSimplified=true` | `{balances[], pairwise[], simplified[]}` | 401, 403 |
| GET | `/groups/:id/report` | Spend summary (P2) | `?from=&to=&groupBy=` | Aggregates | 401, 403 |

### 10.5 Expenses

| Method | Path | Purpose | Request | Success | Errors |
|---|---|---|---|---|---|
| POST | `/expenses/preview` | Validate + compute allocations | create body | `{allocations[], payers[], rounding[]}` | 401, 422 |
| POST | `/expenses` | Create | see §10.5.1 | `201 {expense}` + `Location` | 401, 403, 409, 413, 422, 429 |
| GET | `/expenses` | Search/filter history | `?groupId=&friendId=&from=&to=&categoryId=&q=&sort=&cursor=` | Paginated | 401, 403, 422 |
| GET | `/expenses/:id` | Detail | — | `{expense, payers[], participants[], myPermissions}` | 401, 403, 404 |
| PATCH | `/expenses/:id` | Edit (full allocation body) | body + `If-Match` | `{expense}` | 401, 403, 404, 409, 422 |
| DELETE | `/expenses/:id` | Soft delete | `?reason=` | 204 | 401, 403, 404, 409 |
| GET | `/expenses/:id/history` | Audit revisions | — | `[{version, changedBy, changedAt, diff}]` | 401, 403, 404 |
| GET | `/expenses/:id/comments` | Comments (P2) | `?cursor=` | Paginated | 401, 403 |
| POST | `/expenses/:id/comments` | Add comment (P2) | `{body}` | `201 {comment}` | 401, 403, 422 |
| DELETE | `/expenses/:id/comments/:commentId` | Soft delete own | — | 204 | 401, 403 |
| POST | `/expenses/:id/attachments` | Signed upload target (P2) | `{fileName, mime, sizeBytes}` | `{uploadUrl, storagePath}` | 401, 403, 422 |
| GET | `/expenses/:id/attachments` | Signed read URLs (P2) | — | `[{name, url, expiresAt}]` | 401, 403 |

#### 10.5.1 Create/update body

```json
{
  "groupId": "uuid-or-null",
  "description": "Dinner at Thalassa",
  "notes": "Birthday",
  "categoryId": "uuid",
  "amountMinor": 120000,
  "currency": "INR",
  "expenseDate": "2026-12-08",
  "splitMethod": "equal",
  "payers": [
    { "userId": "uuid-a", "amountMinor": 80000 },
    { "userId": "uuid-b", "amountMinor": 40000 }
  ],
  "participants": [
    { "userId": "uuid-a" },
    { "userId": "uuid-b" },
    { "userId": "uuid-c" },
    { "userId": "uuid-d" }
  ]
}
```

Mode-specific participant shapes (mutually exclusive; extra fields are rejected):

```jsonc
// percent — sum(percentBp) must equal 10000
"splitMethod": "percent",
"participants": [
  { "userId": "uuid-a", "percentBp": 2500 },
  { "userId": "uuid-b", "percentBp": 2500 },
  { "userId": "uuid-c", "percentBp": 2500 },
  { "userId": "uuid-d", "percentBp": 2500 }
]

// shares — total units must be > 0
"splitMethod": "shares",
"participants": [
  { "userId": "uuid-a", "shareUnits": 2 },
  { "userId": "uuid-b", "shareUnits": 1 },
  { "userId": "uuid-c", "shareUnits": 1 },
  { "userId": "uuid-d", "shareUnits": 1 }
]

// exact — sum(owedMinor) must equal amountMinor
"splitMethod": "exact",
"participants": [
  { "userId": "uuid-a", "owedMinor": 30000 },
  { "userId": "uuid-b", "owedMinor": 30000 },
  { "userId": "uuid-c", "owedMinor": 30000 },
  { "userId": "uuid-d", "owedMinor": 30000 }
]
```

Validation rules (shared Zod + SQL):
- `payers` non-empty; each `amountMinor ≥ 0`; sum equals `amountMinor`.
- `participants` non-empty; unique users; at least one positive share for weight-based methods.
- `equal`: no per-participant amounts; extra fields rejected.
- `exact`: every participant has `owedMinor`; sum equals total.
- `percent`: every participant has `percentBp`; sum equals 10000.
- `shares`: every participant has `shareUnits > 0`; total > 0.
- Group expense: payers and participants are active group members.
- Friend expense (`groupId = null`): payers and participants are the caller or accepted friends of the caller.
- `currency` equals the group currency (single-currency MVP).
- `expenseDate` within the allowed window.
- Max 50 payers and 100 participants.

### 10.6 Balances and settlements

| Method | Path | Purpose | Request | Success | Errors |
|---|---|---|---|---|---|
| GET | `/balances` | Overall summary | `?currency=` | `{netMinor, youOweMinor, owedToYouMinor, byGroup[], byFriend[]}` | 401 |
| GET | `/balances/explain?groupId=&userId=` | Drill-down entries | — | `{entries[], netMinor}` | 401, 403 |
| GET | `/settlements` | History | `?groupId=&friendId=&status=&cursor=` | Paginated | 401, 403 |
| POST | `/settlements/upi-intent` | Build a `upi://pay` URI (does not create anything) | `{toUserId, amountMinor, groupId?, note?}` | `{upiUri, payeeName, amountMinor, reference}` | 401, 403, 404, 422, 429 |
| POST | `/settlements` | Record a payment (user-reported) | `{groupId?, fromUserId, toUserId, amountMinor, currency:"INR", method, settledOn, note?, payerReference?}` | `201 {settlement}` (status `pending`) | 401, 403, 409, 422, 429 |
| GET | `/settlements/:id` | Detail | — | `{settlement, permissions}` | 401, 403, 404 |
| PATCH | `/settlements/:id` | Not allowed — void + re-record | — | 405 | 405 |
| POST | `/settlements/:id/confirm` | Counterparty confirms | — | `{settlement}` (status `confirmed`) | 401, 403, 404, 409 |
| POST | `/settlements/:id/dispute` | Counterparty disputes | `{reason}` | `{settlement}` (status `disputed`) | 401, 403, 404, 409, 422 |
| POST | `/settlements/:id/void` | Void with reason | `{reason}` | `{settlement}` | 401, 403, 404, 409, 422 |

**Settlement authorisation:** the caller must be `fromUserId` or `toUserId` (or a group owner/admin for a group settlement). The recorder creates a `pending` row. Only the counterparty may `confirm` or `dispute`; either party may `void`. The UPI-intent endpoint requires the caller to be the payer (`fromUserId` implied as `auth.uid()`), a group member if `groupId` is supplied, and an authorised viewer of the recipient's payment details. It never creates a settlement and never marks anything paid.

### 10.7 Activity, notifications and reports

| Method | Path | Purpose | Priority |
|---|---|---|---|
| GET | `/activity` | Personal feed | MVP |
| GET | `/notifications` | List + unread count | P2 |
| PATCH | `/notifications/:id/read` | Mark one read | P2 |
| POST | `/notifications/read-all` | Mark all read | P2 |
| GET | `/notifications/preferences` | Read preferences | P2 |
| PUT | `/notifications/preferences` | Update preferences | P2 |
| GET | `/reports/summary?from=&to=` | Personal summary | P2 |
| GET | `/reports/group/:id` | Group breakdown | P2 |
| GET | `/reports/export.csv` | Streamed CSV | P2 |
| POST | `/internal/cron/run` | Cron maintenance (signed internal auth) | Ops |

### 10.8 Error examples

| Scenario | Response |
|---|---|
| Create group with non-friend member | `403 NOT_FRIEND` |
| Non-member reads group | `404` (not 403, to avoid existence leaks) |
| Stale expense edit | `409 VERSION_CONFLICT` + `details.currentVersion` |
| Split total mismatch | `422 VALIDATION_FAILED` + field issues |
| Invalid UPI ID | `422 UPI_ID_INVALID` with the expected `name@bank` shape |
| Recipient has no UPI ID | `404 PAYMENT_DETAILS_NOT_SET`; UI falls back to manual record |
| Recipient not a friend or co-member | `403 PAYMENT_DETAILS_NOT_VISIBLE` |
| Confirming your own settlement | `409 SETTLEMENT_NOT_CONFIRMABLE` |
| Replayed idempotent POST | `200` original body + `Idempotency-Replayed: true` |
| Rate limited | `429` + `Retry-After` |

### 10.9 Direct PostgREST reads (allowed subset)

To keep the Worker thin, the browser may read these directly with RLS enforcing access: `groups` (member rows), `group_members`, `expenses` (header fields), `expense_categories`, `currencies`, `activity_events` (P2) and `notifications` (P2). Everything financial, `payment_details`, and everything requiring computation goes through `/api`. This split is documented in code, not left to chance.

---

## 11. Expense-Splitting Algorithm Design

### 11.1 Input model

```
amountMinor: integer > 0 (paise)
currency: "INR" only in MVP (exponent 2 from currencies)
payers: [{userId, amountMinor >= 0}], sum = amountMinor
participants: [{userId, owedMinor?, percentBp?, shareUnits?}]
method: equal | exact | percent | shares
```

All arithmetic is integer. Percentages are basis points (1% = 100 bp). Shares are converted to integer **micro-shares** (× 1,000,000) before division. Input and display use Indian formatting (`₹1,23,456.78`), but the algorithm never sees decimal strings — only paise. When building a UPI intent, the `am` value is produced by integer division and zero-padded modulo (`120000` → `1200.00`), never by floating-point division.

### 11.2 Invariants (must hold after every computation)

1. `sum(payers.amountMinor) = amountMinor`.
2. `sum(participants.owedMinor) = amountMinor`.
3. Every `owedMinor ≥ 0`.
4. Each participant and payer appears at most once.
5. Deterministic: same inputs, same outputs on every machine.
6. Permutation-stable: reordering inputs does not change any individual's owed amount.
7. Rounding drift per participant ≤ 1 minor unit from the ideal real share.

### 11.3 Largest-remainder distribution (shared primitive)

Given total `T` and integer weights `w_i`, with `W = Σw_i`:

1. `base_i = floor(T * w_i / W)`.
2. `rem_i = (T * w_i) mod W`.
3. `R = T − Σbase_i`, where `0 ≤ R < n`.
4. Sort by `rem_i` descending, tie-break by `userId` ascending; add 1 minor unit to the first `R`.

This guarantees an exact sum with bias bounded to one minor unit.

### 11.4 Equal

- `base = T div n`, `R = T mod n`.
- Give `base + 1` to the first `R` participants sorted by `userId`.
- Excluded members are absent from `participants`.
- Example: ₹1,200 among 4 → ₹300 each. ₹1,000 among 3 → ₹3.34, ₹3.33, ₹3.33 (in user-id order).

### 11.5 Exact / unequal

- Caller supplies `owedMinor` per participant.
- Every value ≥ 0; sum equals `T`; no rounding.
- This is both the "Unequally" and "Exact amounts" UI modes.

### 11.6 Percentage

- Caller supplies `percentBp`; sum must equal `10,000`.
- Apply largest remainder with weights `percentBp`.
- Example: ₹1,000 at 33.33/33.33/33.34% → 333/333/334.
- Reject negative or > 100% values; reject an unmarked 0% participant.

### 11.7 Shares / weights

- Caller supplies `shareUnits` (4 dp), converted to integer micro-shares.
- Apply largest remainder with `units_i` as weights.
- Example: 2:1:1 on ₹1,000 → 500/250/250. 0.5:0.5:1 on ₹100 → 25/25/50.
- Reject all-zero shares and unmarked zero-share participants.

### 11.8 Multiple payers

- Each payer's contribution determines who is credited; the split determines what is owed.
- The ledger credits each payer their exact contribution.
- **Who owes whom** is derived per expense: participant `u` with obligation `owed_u` owes each payer a portion proportional to that payer's contribution, using largest remainder so the obligations sum exactly to `owed_u`.
- Example: ₹10,000; A paid ₹6,000, B paid ₹4,000; C's share is ₹2,000 → C owes A ₹1,200 and B ₹800.

```ts
// Conceptual
const shareOfPayer = allocate(owedU, payers.map(p => p.amountMinor));
```

### 11.9 Edge cases

| Case | Behaviour |
|---|---|
| Total not divisible | Largest remainder; deterministic tie-break |
| Percent sum 9,999 or 10,001 bp | 422 with the exact missing/excess |
| Exact amounts off by 1 | 422; UI offers "fix last participant" |
| Shares all zero | 422 |
| Duplicate participant | 422 |
| Payer also participant | Allowed; net is correct |
| Payer contributed 0 | Allowed but discouraged; hidden by default in the UI |
| Zero-amount expense | 422 |
| Negative amount | 422 |
| Amount > 1e9 minor units | 422 (safety cap) |
| Currency exponent 0 (JPY) | Minor units are whole units; formatter respects exponent |
| Participant not in group | 422 |
| Friend expense with non-friend | 403 |
| Removing a participant on edit | Allowed; allocations rebuilt; old version retained |
| Future expense date | Allowed up to +1 day (timezone safety), otherwise 422 |
| Editing a soft-deleted expense | 404 or 409 |

### 11.10 Worked example (multi-payer, shares, rounding)

Expense ₹1,00,001 (10,000,100 paise). Payers: A ₹70,000, B ₹30,000. Shares: A 1, B 1, C 1, D 2.

- Micro-shares: 1e6, 1e6, 1e6, 2e6; total 5e6.
- Ideal: 2,000,020 ×3 + 4,000,040 = 10,000,100 — exact, no remainder.
- Change the payer split to 50/50: the participants' owed amounts do not change; only pairwise attribution changes, with each participant's obligation split evenly between A and B.
- The tests assert the invariants, not hand arithmetic, so thousands of random combinations stay correct.

---

## 12. Balance Calculation and Settlement Logic

### 12.1 Net balance

For a user `u` in scope `S` (group, friend pair, or global):

```
net(u) = Σ paidBy(u) − Σ owedBy(u) + Σ settlementsSent(u) − Σ settlementsReceived(u)
```

- Positive: `u` is owed money.
- Negative: `u` owes money.
- `Σ net = 0` for any closed scope.

Balances are computed from the ledger view, never stored as a mutable `balance` column. Any cache must be invalidated by `updated_at` and must be reconcilable from source rows.

### 12.2 Group vs friend vs overall

| Scope | Definition | Used by |
|---|---|---|
| Group | Ledger rows with `group_id = g` | Group balances page |
| Friend pair | Pairwise obligations between two users across all expenses, plus settlements between them | Friends list and friend detail |
| Overall | Sum of all ledger entries for the user, across group and non-group expenses and settlements | Dashboard |

Overall net and "who owes whom" are different products: overall says *how much*, pairwise says *to whom*. Provide both and label them clearly.

### 12.3 Pairwise obligations (derivation)

For each expense, for each participant and payer, allocate the participant's `owed_minor` across payers proportionally to payer contributions (largest remainder, tie-break payer `userId`). Sum across expenses and net opposing directions.

```
pairwise[(u, p)] += allocation
netPair(u, p) = pairwise[(u,p)] − pairwise[(p,u)]
```

Direction is normalised (lexicographically smaller UUID first) so the matrix is symmetric.

### 12.4 Debt simplification

**Goal:** reduce the number of transfers needed to settle a group while preserving every member's net balance.

Greedy min-cash-flow:

1. Compute `net` per active member; drop zeros.
2. Split into `debtors` (net < 0) and `creditors` (net > 0).
3. Sort both by absolute amount descending, tie-break by `userId` ascending (deterministic).
4. Repeatedly take the largest debtor and largest creditor:
   - `t = min(|debt|, credit)`
   - emit debtor → creditor of `t`
   - decrement both; remove whichever reaches zero.
5. Stop when both lists are empty.

Properties: at most `n − 1` transfers; preserves nets; deterministic; integer-only. It does **not** guarantee the theoretical minimum number of transactions (that is NP-hard in general). It is the approximation users expect, and the UI labels it "suggested".

Example: A +500, B −200, C −300 → B→A 200, C→A 300 (two transfers instead of a naive five).

**Scope and caveats**
- Simplification is per group and per currency. It is a suggestion; recorded settlements remain the truth.
- When a settlement is recorded from a suggestion, we may store the suggestion id for explanation (P2). Settlements are never auto-created.
- Paying a simplified debt changes pairwise obligations implicitly but never mutates stored expense rows. "Explain balance" always recomputes from source rows, so it stays truthful.

### 12.5 Settlements

- A settlement is a first-class ledger event, not an expense with a special category.
- **Recording reduces the outstanding balance immediately**, even while `pending`. This is a user-reported fact, not a verified transaction.
- Partial settlements are normal; the amount is independent of the outstanding balance.
- Overpayment is allowed (it flips the balance); the UI warns first.
- `pending`, `confirmed` and `disputed` all count; `voided` does not.
- Recipient confirmation is optional. Confirmation sets `verification = recipient_confirmed`; it still does not prove a bank/UPI transaction.
- A dispute is a visible flag with a reason; the ledger effect remains until either party voids the settlement.
- Voiding writes an audit event and never deletes the row.
- Corrections are void + re-record, preserving both versions.
- Editing or deleting an expense after a settlement recomputes balances; the settlement is not auto-adjusted, and the UI flags any resulting overpayment.
- Cross-currency settlements are rejected in MVP (INR only).

**Reported vs verified (wording rules):** use "Recorded", "Pending confirmation", "Recipient confirmed", "Disputed" and "Voided". Never use "Verified", "Paid (confirmed by bank)" or a checkmark that implies independent verification. The UPI app return is not an event SplitIt can observe.

### 12.6 Consistency checks and reconciliation

- After every financial RPC, assert the group net is zero inside the transaction; raise on violation.
- Nightly job: recompute all group nets and compare; alert on any delta.
- Per expense: stored allocations must sum to the total.
- Property tests generate random scenarios and assert every invariant.

---

## 13. Authentication and Authorization

### 13.1 Authentication flows (Supabase Auth)

| Flow | Supabase call | App behaviour |
|---|---|---|
| Sign up | `signUp({email, password, options:{emailRedirectTo}})` | Show "check your email"; never reveal whether the address exists |
| Sign in | `signInWithPassword` | On success, `onAuthStateChange` hydrates context |
| Email verify | Email link → `/verify-email` or `/auth/callback` | Supabase confirms; trigger sets `profiles.email_verified_at` |
| Resend verification | `auth.resend` | 60-second cooldown |
| Forgot password | `resetPasswordForEmail(email, {redirectTo})` | Always show a generic success |
| Reset password | Recovery session → `updateUser({password})` | Reject expired links gracefully |
| Change password | `updateUser({password})` | Require a recent session; optionally re-auth |
| Logout | `signOut({scope})` | Clear queries; redirect |
| Session refresh | Automatic in the browser | Short access token; rotating refresh token |
| OAuth (P2) | `signInWithOAuth` | Google/Apple; strict redirect allow-list |

**Supabase configuration (Free plan):** Site URL = production origin; additional redirect URLs for localhost, staging and `/auth/callback`; email templates only after custom SMTP is enabled (new free projects cannot edit templates with the default sender); "Confirm email" enabled; password minimum length ≥ 12 (leaked-password protection is Pro-only and unavailable); JWT expiry 15–60 minutes; refresh-token rotation enabled; email rate limits documented and monitored.

### 13.2 Token verification in the Worker

- Verify locally against JWKS. Expected issuer `${SUPABASE_URL}/auth/v1`; audience `authenticated`.
- Cache keys; tolerate ±60 s clock skew; reject `alg: none` and unexpected algorithms.
- Do not call `/auth/v1/user` on every request; that adds latency and rate-limit pressure.
- Trust only the token, never a `userId` in the request body.
- No cross-request identity cache.

### 13.3 Authorization layers

| Layer | Enforces |
|---|---|
| UI | Hides impossible actions; never the security boundary |
| Worker | Coarse authorisation, validation, rate limits, business rules |
| Postgres RPC | Membership/role checks, allocation validity, versioning (authoritative) |
| RLS | Row visibility for every query, including direct PostgREST reads |
| Storage policies | Per-object access for receipts and avatars (P2) |
| Column grants | Financial write tables are read-only to `authenticated` |

### 13.4 Roles and permissions

| Action | Owner | Admin | Member | Non-member |
|---|---|---|---|---|
| View group, expenses, balances | ✅ | ✅ | ✅ | ❌ |
| Add/edit own expense | ✅ | ✅ | ✅ | ❌ |
| Edit someone else's expense | ✅ | ✅ | ❌ (approved) | ❌ |
| Delete any expense | ✅ | ✅ | ❌ | ❌ |
| Add/remove members | ✅ | ✅ | ❌ | ❌ |
| Change roles | ✅ | ❌ | ❌ | ❌ |
| Rename/archive group | ✅ | ✅ | ❌ | ❌ |
| Create invite | ✅ | ✅ | ❌ | ❌ |
| Leave group | ✅ (if not last owner) | ✅ | ✅ | — |
| Record settlement involving self | ✅ | ✅ | ✅ | ❌ |
| Confirm/dispute settlement as counterparty | ✅ | ✅ | ✅ | ❌ |
| View a friend's / co-member's UPI ID | ✅ | ✅ | ✅ | ❌ |

**Approved rule:** a creator may always edit/delete their own expense. Group owners and admins may edit/delete any expense in their group. Ordinary members may not modify another member's expense. Every such action is written to `audit_log` and the group activity feed.

### 13.5 Email verification gate

Financial writes require `profiles.email_verified_at is not null`. Reading one's own data is allowed earlier so onboarding is not blocked. This closes the spam-account gap without hurting first-run UX.

> **Free-tier constraint:** Supabase's built-in email sender only delivers to project team addresses at 2 emails/hour. Real-user signup requires custom SMTP (included on Free, 30/hour default) with a free provider. This is the one external service addition in the MVP and needs your approval (§19.7).

---

## 14. Security Architecture

### 14.1 Threat model (abridged STRIDE)

| Threat | Scenario | Control |
|---|---|---|
| Spoofing | Forged JWT | Asymmetric signature verification via JWKS; audience/issuer checks |
| Spoofing | Stolen refresh token | Short access tokens, rotation, revoke-all on password change, HTTPS only |
| Tampering | Client sends allocations that do not sum | Server validates/recomputes; direct table writes revoked |
| Tampering | Editing another group's expense | RPC checks + RLS + version |
| Repudiation | "I never recorded that settlement" | Audit log with actor and before/after |
| Information disclosure | Reading another group via PostgREST | RLS on every table + second-user tests |
| Information disclosure | Secret key leaks into the bundle | Secret only in Worker; preflight scan rejects `sb_secret_` in web output |
| Information disclosure | User enumeration | Exact-email match, name prefix, masked emails, rate limits, generic signup responses |
| Denial of service | Spam expense creation | Rate limits, email verification, payload caps |
| Elevation of privilege | Member promotes self | Role changes only through owner-only RPC |
| Information disclosure | UPI ID harvested or exposed | RLS restricted to friends/co-members; never in search; no logging; rate-limited lookups |
| Spoofing | Fake settlement claim | Status/verification wording; counterparty can dispute; audit trail |
| Tampering | Malicious UPI intent parameters | VPA regex, URL encoding, length caps, client renders QR only from the server-validated URI |
| Supply chain | Malicious dependency | Minimal deps, lockfile, Dependabot, `npm audit` in CI |
| Data loss | Accidental delete; **no free-tier backups** | Soft deletes; scheduled `supabase db dump`; documented restore; off-site copy |

### 14.2 Controls checklist

- **Secrets:** Supabase secret key, Cloudflare API token and GitHub token only in platform secret stores. `.env*` gitignored. CI fails if `sb_secret_` or `service_role` appears in `apps/web`.
- **RLS:** enabled and forced on every table, default deny, policies reviewed in PRs.
- **Grants:** `authenticated` has no INSERT/UPDATE/DELETE on financial tables; `anon` has no access to app tables.
- **Input validation:** Zod at the edge; SQL checks in depth; 64 KB body limit; string length caps; enum allow-lists.
- **SQL injection:** parameterised PostgREST/RPC only; no dynamically built SQL; RPC inputs validated.
- **XSS:** React escaping; no `dangerouslySetInnerHTML`; strict CSP; sanitise any future markdown.
- **CSRF:** stateless Bearer auth, no cookie-based API auth. Document the exception if cookies are introduced.
- **CORS:** same origin in production; API allows only known origins in dev/staging; never `*` with credentials.
- **Headers:** `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, HSTS.
- **Open redirects:** `next`/`redirectTo` must be same-origin paths from an allow-list.
- **Storage:** private buckets, paths prefixed by group/expense, short-lived signed URLs, MIME and size checks, no SVG.
- **Logging:** never log tokens, passwords, UPI IDs or full emails; redact `Authorization`, `apikey`, `sb_secret`.
- **Dependencies:** pinned versions, reviewed advisories, no unknown postinstall scripts.
- **Privacy:** email visible only to self and as a masked search result; UPI ID visible only to accepted friends and active co-members; export/deletion path documented (P2).
- **Free-tier security limits:** no leaked-password protection, 1-day logs, no PITR or automatic backups. Compensate with strong password rules, scheduled dumps, and application-level audit logs that persist in the database.

### 14.3 Service-key usage policy

| Allowed | Not allowed |
|---|---|
| Sending invite/notification emails | Serving user data to the browser |
| Maintenance and cron tasks | Bypassing RLS because a policy is missing |
| Account anonymisation on deletion | Building an admin endpoint without auth checks |
| Data backfills in a migration | Any use in the frontend bundle |

Every admin-client call site must explain why the user-scoped client is insufficient.

---

## 15. Shared Types and Contracts

`packages/shared` is the only code imported by both apps. It contains:

| Export | Purpose |
|---|---|
| `schemas/expense.ts` | Create/update/preview bodies with a discriminated union on `splitMethod` |
| `schemas/payment.ts` | UPI ID validation, payment-details, UPI-intent and settlement status contracts |
| `schemas/group.ts`, `friend.ts`, `settlement.ts`, `profile.ts` | Request/response contracts |
| `types/db.types.ts` | Generated by the Supabase CLI; never hand-edited |
| `money.ts` | Parse/format minor units per currency exponent |
| `errors.ts` | Error codes shared by API and UI |
| `split/` | Pure split and allocation functions used by the API and tests |

The API uses `zValidator` with the same schemas. The client may preview splits locally, but the server is authoritative. Contract drift is caught by generated DB types, `tsc`, and a smoke test that parses representative responses against the schemas.

---

## 16. Financial Integrity Model (summary)

| Rule | Implementation |
|---|---|
| No floating point | `BIGINT` minor units; basis points; integer micro-shares |
| Exact totals | Largest-remainder distribution; post-write assertion in the RPC |
| Atomic writes | One `security definer` PL/pgSQL function per operation |
| Optimistic concurrency | `version` + `If-Match`; 409 on conflict |
| Idempotency | Unique `(user_id, key)` + request hash + stored response |
| Immediate settlement effect | Recording (even `pending`) changes balances in the same transaction |
| Settlement state machine | `pending` → (`confirmed` or `disputed`) → `voided`; recorder cannot confirm own; void reverses once |
| External payment honesty | `verification` is only `user_reported` / `recipient_confirmed`; no bank verification claim |
| UPI intent | Generated from validated VPA + integer amount; never written to the ledger |
| Immutable history | Soft delete; void-not-delete; audit snapshots |
| Recomputation | Balances always derived from source rows |
| Reconciliation | Nightly zero-sum assertion per group + alert |
| Currency safety | INR only in MVP; currency on every monetary row; group/expense/settlement equality |
| Timezone safety | Date for the business day; UTC events; profile timezone for display |
| Audit | Actor, before/after and request id on every financial mutation |

---

## 17. Project Structure

**Decision: one repository with npm workspaces.** Two apps and one shared package do not justify Turborepo/Nx.

```
SplitIt/
├─ apps/
│  ├─ web/                      # React + Vite SPA
│  │  ├─ src/
│  │  │  ├─ app/                # router, providers, layouts
│  │  │  ├─ pages/              # route components (§7.2)
│  │  │  ├─ components/         # ui/, domain/, forms/
│  │  │  ├─ features/           # groups, expenses, friends, balances, settlements, payments
│  │  │  ├─ lib/                # supabase, api, query keys, money, dates
│  │  │  ├─ hooks/
│  │  │  ├─ styles/
│  │  │  └─ main.tsx
│  │  ├─ public/
│  │  ├─ index.html
│  │  └─ vite.config.ts
│  └─ api/                      # Hono Worker
│     ├─ src/
│     │  ├─ index.ts            # wiring, middleware, error handler
│     │  ├─ middleware/         # auth, rate-limit, request-id, body-limit
│     │  ├─ routes/             # one file per module
│     │  ├─ services/           # expenses, balances, simplify, settlements, payments, reports
│     │  ├─ lib/                # supabase clients, errors, pagination, csv
│     │  └─ env.ts              # env schema validation
│     └─ wrangler.jsonc
├─ packages/
│  └─ shared/
│     ├─ src/
│     │  ├─ schemas/
│     │  ├─ types/
│     │  ├─ split/
│     │  ├─ money.ts
│     │  └─ errors.ts
│     └─ package.json
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/
│  ├─ seed.sql
│  └─ tests/
├─ tests/
│  ├─ e2e/
│  └─ fixtures/
├─ scripts/                     # db types, seeding, preflight, backup/restore
├─ docs/                        # ADRs, runbooks, this plan
├─ .github/workflows/
├─ .env.example
├─ package.json                 # workspaces + root scripts
└─ README.md
```

| Directory | Purpose | Rule |
|---|---|---|
| `apps/web` | Browser app | No secrets; only `VITE_*` public values |
| `apps/api` | Hono Worker | The only place the Supabase secret key may be read |
| `packages/shared` | Contracts and pure logic | No React, no Worker APIs, no I/O |
| `supabase` | Schema, policies, functions, seeds | Every table change ships with policies |
| `tests/e2e` | Browser flows | Runs against the local stack in CI |
| `scripts` | Repeatable developer tasks | Idempotent and documented |
| `docs` | Decisions and operations | One ADR per irreversible decision |

---

## 18. Testing Strategy

### 18.1 Pyramid

| Layer | Tool | Proves | Target |
|---|---|---|---|
| Unit (pure) | Vitest | Splits, remainder, pairwise, simplification, money | ~90% of pure modules |
| Contract | Vitest + Zod | App contracts match generated DB types | Every schema |
| Database | SQL tests (`supabase test db` / pgTAP) | Constraints, RPC validation, triggers, views | Every function and constraint |
| RLS | SQL tests with impersonated JWTs | Cross-tenant isolation | Every table and policy |
| API integration | Vitest + `app.request()` against the local stack | Auth, validation, errors, idempotency, versioning | Every route |
| Component | Testing Library | Forms, split editor, empty/error states | Critical components |
| E2E | Playwright | Real journeys on mobile + desktop | 8–12 flows |
| Performance | k6/autocannon (optional) | Lists and balances at realistic volume | Before launch |
| Security | Checklist + targeted tests | Tampered JWT, direct writes, cross-group access | Before launch |

### 18.2 Must-have test cases before MVP

**Splitting**
- Equal: 100/3, 100/6, 1/7, 1/1, zero remainder, maximum participants.
- Exact: valid, short by 1, over by 1, negative, zero.
- Percent: 100%, 99.99%, 0.01%, sum 9999/10001, repeating decimals.
- Shares: 1:1:1, 2:1:1, decimal 0.5, large weights, all zero, zero participant.
- Multi-payer: one, two, payer is participant, payer with 0, participant owes 0.
- Property-based: random amounts and weights satisfy invariants 1–7 in §11.2; input permutations produce identical per-user results.
- Currency exponent 0 (JPY) and 3 (KWD) formatting/parsing.

**Balances**
- A single expense nets zero across members.
- Opposite expenses net correctly.
- Settlement reduces the right side; partial; overpayment flips sign.
- Voiding a settlement restores the prior balance.
- Soft-deleted expense disappears from balances but remains in audit.
- Removed member: remaining balances stay correct; the removed user loses access.

**Simplification**
- Already settled → no transfers.
- One debtor with many creditors and the inverse.
- Nets preserved exactly; transfer count ≤ n−1; deterministic for shuffled input.
- Zero-net members excluded.

**RLS and authorisation**
- User B cannot select, insert, update or delete any of A's rows on any table.
- A non-member cannot read a group by id, even with a valid JWT.
- A removed member loses access immediately.
- An admin cannot promote themselves; a member cannot remove others.
- `authenticated` cannot insert directly into `expense_payers` or `expense_participants`.
- The service key is required for, and only used by, admin routes.
- Friendship state machine: pending → accepted/rejected/cancelled; no transitions from accepted back to pending without a new request.
- Expense permissions: creator edits own; owner/admin edits others; ordinary member receives 403; audit row written on every successful edit/delete.
- Payment details: self, accepted friend and active co-member can read; stranger, pending requester, removed member and non-member cannot.

**Settlements and UPI**
- Recording a settlement reduces the balance immediately while `pending`.
- Counterparty can confirm or dispute; the recorder cannot confirm their own settlement.
- Disputed settlement remains in balances until voided; void removes it exactly once.
- Double confirm, double void and confirm-after-void return stable 409s.
- Partial settlement and overpayment behave correctly.
- UPI ID validation accepts `name@bank`, `name.surname-1@okhdfcbank`; rejects spaces, missing `@`, control characters and >256 chars.
- UPI URI encodes payee name/note; amount is formatted from paise without floating point; QR payload equals the returned URI.
- No UPI ID → 404 and a manual-record fallback; no claim of verification anywhere.
- Settlement wording snapshot test: the UI never renders "verified" for an external payment.

**Free-tier constraints**
- `/internal/keepalive` performs one cheap query and is protected by the cron secret.
- Response payloads stay under 64 KB; list endpoints paginate.
- API endpoints use ≤ 5 Supabase subrequests.
- A synthetic 50-member simplification finishes well under the 10 ms CPU budget (measured in CI).

**API**
- Missing, expired or tampered JWT → 401.
- Unverified email → 403 on writes, 200 on reads.
- Stale `If-Match` → 409 + current version.
- Same `Idempotency-Key` twice → one row, same response.
- Same key with a different body → 409.
- Oversized payload → 413.
- Rate limit → 429 + `Retry-After`.
- Domain errors map to stable codes; no SQL text leaks.

**E2E**
1. Sign up → verify (local mail catcher) → onboarding.
2. Create group → invite link in a second browser context → join.
3. Add equal expense with two payers → balances match.
4. Edit expense → history shows the prior version → balances update.
5. Partial settlement → confirm → void → balances revert.
6. UPI flow: save UPI ID → owed-by-B sees QR/copy → records payment → A confirms → status `confirmed`, never "verified".
7. Dispute flow: B records → A disputes → visible flag → A voids → balance restored.
8. Ordinary member attempts to edit another's expense → blocked; owner can.
9. Cross-group URL access as another user → 404 page.
10. Delete expense → gone from lists, present in history.
11. Mobile viewport: add an expense in under 20 seconds.
12. Session expiry mid-form → refresh → recoverable submit.
13. Fresh account empty states.

### 18.3 Data and environments

- Local Supabase with seeded users A, B and C (C for cross-tenant tests).
- Deterministic fixture factories; no random data in assertions.
- Property tests print the failing seed.
- CI runs unit + contract + DB + RLS + API + E2E; full matrix nightly.
- Coverage floors: 85% for shared split/money modules, 70% for API services. Coverage is a floor, not a goal.

### 18.4 Commands

| Command | Purpose |
|---|---|
| `npm run lint` | ESLint + Prettier check |
| `npm run typecheck` | `tsc -b` across workspaces |
| `npm test` | Unit + contract + API tests |
| `supabase start` | Local stack |
| `supabase test db` | SQL/RLS tests |
| `npm run test:e2e` | Playwright |
| `npm run db:types` | Regenerate `db.types.ts` |
| `npm run preflight` | Build, secret scan, env schema check |
| `npm run db:dump` | `supabase db dump` → gzip timestamped backup (requires prod DB password) |
| `npm run size:check` | Reports DB size, largest tables, and whether payloads stay under limits |

---

## 19. Deployment Architecture (Free Tier Only)

> **Budget constraint (approved):** the MVP runs on Cloudflare Workers Free, Supabase Free and GitHub Free. No paid plan, add-on, custom domain purchase or resource may be created. Every step below is free; anything that is not free is deferred and marked.

### 19.1 Topology

```mermaid
flowchart TB
    DEV["Developer"] -->|push / PR| GH["GitHub repo (Free)"]
    GH --> CI["GitHub Actions (Free minutes)"]
    CI -->|lint · typecheck · unit · RLS| CI
    CI -->|manual dispatch only| SBS[("Supabase staging (Free #2)")]
    CI -->|on main: migrations| SBP[("Supabase production (Free #1)")]
    CI -->|on main: wrangler deploy| PROD["Worker: splitit.<sub>.workers.dev<br/>SPA + /api"]
    PROD -->|HTTPS PostgREST| SBP
    USERS["Users"] --> PROD
    CRON["Cron Trigger<br/>keep-alive + cleanup"] --> PROD
    PROD -->|Workers Logs (Free)| OBS["0.5 GB/day · 7 days"]
    BK["Weekly db dump<br/>GitHub artifact (≤500 MB)"] --> SBP
```

**No staging reaches production data.** If the second free project is paused or unavailable, all migration testing happens against the local Docker stack and staging is skipped; do not point previews at production.

### 19.2 Worker configuration (shape)

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "splitit",
  "main": "apps/api/src/index.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],
  "assets": {
    "directory": "apps/web/dist",
    "binding": "ASSETS",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*"]
  },
  "observability": { "enabled": true },
  "upload_source_maps": true,
  "placement": { "mode": "smart" },
  "triggers": {
    "crons": ["17 3 */3 * *"]
  },
  "vars": {
    "SUPABASE_URL": "https://<ref>.supabase.co",
    "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_...",
    "APP_ORIGIN": "https://splitit.<sub>.workers.dev",
    "ENVIRONMENT": "production"
  }
}
```

- `run_worker_first` guarantees `/api/*` hits Hono; static assets are served free and do not consume the 100k/day API request budget.
- `placement: smart` moves API execution near Supabase, which is regional, while the SPA is still served at the edge.
- One Cron Trigger every 3 days calls `/internal/keepalive` (free; 5 triggers available). CPU per cron run is limited to 10 ms, which is enough for one query. The Worker exports a `scheduled` handler that performs the same authenticated keep-alive call; it must not build the SPA or run heavy logic.
- Secrets are set with `wrangler secret put`, never in `vars`.
- No paid rate-limit requirement: use the Workers binding if available on the account; otherwise use a Postgres counter with `pg_cron` cleanup.

### 19.3 Environments

| Environment | Supabase | Worker | Data | Purpose |
|---|---|---|---|---|
| Local | CLI Docker stack | `wrangler dev` | Seed | Development and all automated tests |
| Staging | Free project #2 (optional) | `splitit-staging` | Synthetic seed | Migration rehearsal; may be paused when idle |
| Production | Free project #1 | `splitit` | Real | Users |

Rules: never share a project between staging and production; never place production credentials in local `.env`; staging-first migrations when staging exists; production deployment requires green CI and manual approval. Supabase Free allows **2 active projects**; a third environment is not possible without pausing one.

### 19.4 CI/CD on free minutes

```mermaid
flowchart LR
    PR["Pull request"] --> L["Lint + typecheck"]
    L --> U["Unit + contract tests"]
    U --> DB["Local Supabase: migrations + RLS + API"]
    DB --> B["Build + secret scan"]
    B --> R["Review + merge"]
    R --> M["main: prod migrations"]
    M --> D["Deploy Worker"]
    D --> S["Smoke test + tag"]
    N["Nightly"] --> E["Playwright E2E"]
```

| Workflow | Trigger | Steps | Free-tier budget |
|---|---|---|---|
| `ci.yml` | PR, push | install → lint → typecheck → unit → local stack → DB/RLS/API → build | ~6–8 min per run; no E2E |
| `e2e.yml` | nightly + manual | build → local stack → Playwright | one run/day keeps minutes low |
| `deploy-staging.yml` | manual `workflow_dispatch` | db push → deploy → smoke | optional; skip when staging is paused |
| `deploy-production.yml` | push to `main` + approval | db push → deploy → smoke → tag | ~3 min |
| `backup.yml` | weekly schedule | `supabase db dump` → compressed artifact | ~1 min; artifact ≤ 500 MB |

Branching: trunk-based. `main` is always deployable; short-lived feature branches; PRs require green CI and one review (self-review if solo). No long-lived `develop`.

**GitHub Free budget:** $12 included compute (~2,000 Linux minutes) per month on a private repo, 500 MB artifacts, 10 GB cache. If CI approaches the budget, make the repository public (standard runners become free and unlimited) or move E2E to a weekly/manual run. Do not enable paid overage; set a GitHub budget with "stop usage" at the included amount.

### 19.5 Migrations and rollback

- Apply with `supabase db push` (linked project) or `supabase migration up`.
- Never edit an applied migration; add a new one.
- Destructive changes use two deploys: stop writing, take a manual dump, then drop.
- Rollback: redeploy the previous Worker version (Cloudflare retains versions) and, if necessary, apply a forward revert migration.
- **No PITR and no automatic backups on Free.** Before every production migration, run `supabase db dump` locally or via the backup workflow and confirm the artifact downloaded.
- Restore drill: once per milestone, restore a dump into the local stack and run the RLS/API suites against it.

### 19.6 Monitoring, backups and cost

| Concern | Free-tier approach |
|---|---|
| Worker errors | Workers Logs (0.5 GB/day, 7-day retention) + `wrangler tail` during development |
| API latency | Structured logs with duration; Smart Placement |
| DB performance | Supabase query performance and `pg_stat_statements`; 1-day logs |
| Auth anomalies | Supabase auth logs (1 hour retention on Free) + internal `audit_log` |
| Uptime | External synthetic check on `/health` (free service) or a GitHub Actions schedule |
| Backups | Weekly `supabase db dump` to a compressed GitHub Actions artifact; keep 2–4 weeks; manual copy if valuable |
| Pause recovery | Dashboard restore; keep-alive reduces probability but does not guarantee uptime |
| Cost guardrails | GitHub budget with hard stop; no payment method required for free tiers; Supabase Free cannot bill (it restricts) |

**Indicative monthly cost: $0.** Domain and email-provider choices are the only potential costs; neither is required for the MVP (`*.workers.dev` and a free SMTP tier). No purchase is authorised.

### 19.7 Free-tier limitations and blockers

| Limit | Effect | Mitigation / decision |
|---|---|---|
| Supabase pauses after ~7 days low activity | Site/API errors until manual restore | Cron keep-alive every 3 days; document restore; accept as an MVP limitation |
| **No automatic backups** | Data loss risk | Weekly logical dump to GitHub artifact + local copies; restore drill |
| Built-in auth email: team addresses only, 2/hour | **Real users cannot verify email or reset passwords** | Configure custom SMTP with a free provider (Resend/Brevo) and verify a sending domain. **Requires your approval** because it adds a free third-party account/domain configuration. Without it, the MVP is limited to team-address testing |
| Custom SMTP default 30 emails/hour | Signup bursts throttle | Raise carefully in Auth rate limits; queue/retry messaging; fine for small MVP |
| 500 MB database | Capacity ceiling | ~hundreds of thousands of expenses; archive old groups if ever needed; monitor size |
| 1 GB file storage, 50 MB/file | Receipts are impossible at scale | Receipts are Phase 2; enforce 5 MB per image and 50 MB/file hard cap |
| 5 GB egress/month | Heavy list usage can exhaust | Pagination, explicit columns, short client cache, no polling |
| Shared CPU / 500 MB RAM | Slow queries under load | Indexes, indexes on policy columns, avoid N+1 |
| 2 active projects | No third environment | Local + staging + production maximum; pause one to create another |
| No custom Auth domain on Free | Auth links use the `*.supabase.co` domain | Accept for MVP; app lives on `*.workers.dev`; custom domains later with approval |
| Workers 100k requests/day | Hard stop with Error 1027 | Static assets free; monitor; no polling; upgrade would need approval |
| Workers 10 ms CPU | Heavy computation fails | No PDF/CSV generation in MVP, no server-side QR, simplification is tiny |
| 50 subrequests/request | Chatty APIs fail | ≤ 5 Supabase calls per endpoint; batch reads |
| GitHub 2,000 min/month (private) | CI throttled | Lean CI, nightly E2E, public repo option |
| No leaked-password protection | Weaker password screening | Minimum length 12, zxcvbn-style client check, generic errors |
| 1-day logs | Short incident history | Persist audit/activity events in DB; export logs when debugging |

### 19.8 When a paid tier would become necessary (requires your approval)

Only if one of these becomes true: sustained >100k API requests/day, regular CPU overruns, database >500 MB, need for automatic backups/PITR, need for >2 environments, or email volume beyond a free provider. None is expected during MVP development. The plan never upgrades automatically.

---

## 20. Environment Configuration

### 20.1 Variables

| Variable | Where | Secret? | Purpose |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Web build | No | Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Web build | No | `sb_publishable_...`; RLS applies |
| `VITE_API_BASE_URL` | Web build | No | Empty for same origin; set for split dev |
| `VITE_APP_ENV` | Web build | No | `development`/`staging`/`production` |
| `SUPABASE_URL` | Worker vars | No | Project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Worker vars | No | Forwarded as `apikey` |
| `SUPABASE_SECRET_KEY` | Worker secret | **Yes** | Admin operations only |
| `SUPABASE_JWKS_URL` | Worker vars (optional) | No | Override/derive the JWKS endpoint |
| `APP_ORIGIN` | Worker vars | No | Allowed origin; used in links |
| `ENVIRONMENT` | Worker vars | No | Behaviour switches, never security |
| `INTERNAL_CRON_SECRET` | Worker secret | **Yes** | Auth for the cron/keepalive route |
| `SMTP_*` (host/user/pass/from) | Supabase dashboard only | **Yes** | Set in Authentication → SMTP; never read by the Worker or committed |
| `SENTRY_DSN` | Worker secret (optional) | Yes | Optional free-tier error reporting |

Local files: `apps/web/.env.local`, `apps/api/.dev.vars`, root `.env` for CLI-only values. All gitignored; `.env.example` documents names without values. Supabase SMTP credentials live only in the Supabase dashboard and the GitHub secret used by automation (if configured). No `RESEND_API_KEY` is needed in the Worker because Supabase Auth sends the email.

### 20.2 Validation and preflight

- `apps/api/src/env.ts` parses `env` with Zod at startup; a missing variable fails fast with a clear message.
- `npm run preflight`:
  1. scans the built web bundle for `sb_secret_`, `service_role` and known secret patterns;
  2. fails if any `VITE_*` value looks like a JWT or secret key;
  3. verifies the required variables exist for the target environment.
- Rotating the secret key: create a second named key in Supabase → deploy with the new key → verify → deactivate the old key. No downtime.

---

## 21. Development Environment Setup and CLI Authentication

> **Operating rules.** Do this **one platform at a time**, in the order below. For each step: run the command, read the expected result, confirm. Never paste passwords, tokens or keys into chat. Prefer browser-based login. Explicit approval is required before anything is created, provisioned or deployed, and before any action that can incur charges.

**Target OS:** Windows 11 with PowerShell 5.1; commands below are PowerShell-compatible.

### 21.1 Prerequisites

| Tool | Why | Install | Verify |
|---|---|---|---|
| Git | Version control | `winget install --id Git.Git -e` | `git --version` |
| Node.js 22 LTS | Vite, Wrangler, Supabase CLI | `winget install --id OpenJS.NodeJS.LTS -e` | `node -v` (v22.x), `npm -v` |
| Docker Desktop | Local Supabase stack | `winget install --id Docker.DockerDesktop -e` | `docker --version`, `docker info` |
| VS Code | Editor | `winget install --id Microsoft.VisualStudioCode -e` | `code --version` |

Restart the terminal after installs so `PATH` updates.

### 21.2 GitHub

**Why:** GitHub hosts the source, pull requests and the free Actions pipeline that runs tests and deploys. Authentication lets the CLI create the repository and push commits without handling a password.

```powershell
git --version
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
winget install --id GitHub.cli -e
gh --version
gh auth login
```

`gh auth login` prompts: **GitHub.com** → **HTTPS** → **Login with a web browser** → copy the one-time code → authorise in the browser. Expected: `✓ Logged in as <username>`.

```powershell
gh auth status
```

Expected: account name, protocol `https`, and scopes including `repo`, `read:org`, `workflow`. **Confirm this before continuing; I will wait.** Repository creation (`gh repo create`) happens later, with approval.

### 21.3 Cloudflare (Wrangler)

**Why:** Cloudflare deploys the single Worker that serves the SPA and API. Wrangler authentication binds the CLI to your free Workers account; no paid plan is involved.

```powershell
npm install -g wrangler
wrangler --version
wrangler login
```

`wrangler login` opens the browser. Sign in, review the requested permissions (Workers deploy, account read), and approve. Expected: `Successfully logged in.`

```powershell
wrangler whoami
```

Expected: your email and account list with an account ID. **Confirm this before continuing; I will wait.** Logging in creates nothing and incurs no charge. Do not deploy until the plan is approved and the first deployment has been explicitly scheduled.

### 21.4 Supabase

**Why:** Supabase hosts the Postgres database, Auth and RLS. The CLI creates/link the Free project and applies SQL migrations; browser login issues a CLI access token without sharing a password.

```powershell
npm install -g supabase
supabase --version
supabase login
```

`supabase login` opens the browser to create an access token and returns it to the CLI. Expected: `You are now logged in.`

```powershell
supabase projects list
```

Expected: your projects, or an empty list, without an auth error. **Confirm this before continuing; I will wait.**

Project creation itself is a **dashboard** step: New project → organisation on Free → name `splitit` → database password (stored in your password manager) → region **Mumbai `ap-south-1`** if shown → plan **Free**. No payment details should be requested.

Once the repository exists:

```powershell
supabase init
supabase link --project-ref <your-project-ref>
supabase status
```

- `supabase link` asks for the database password — enter it in the terminal prompt, never here.
- `supabase status` prints local URLs and local-only keys.
- `supabase db pull` is only for projects that already have schema; our flow is migrations-first.

**Project region:** at creation choose **Mumbai (`ap-south-1`)** if the dashboard offers it for the Free plan; otherwise choose the closest available free region and record the choice. Regions cannot be changed later without a new project. Verify availability before creating; do not switch to a paid region.

**Free plan verification:** on the project's Settings → Billing page, confirm the organisation shows **Free**. Do not click any upgrade, add-on, custom domain or compute-size option. If a screen requires payment details, stop and report it.

### 21.5 Verification checklist

| Platform | Command | Success looks like |
|---|---|---|
| GitHub | `gh auth status` | `Logged in to github.com account <user>` |
| Cloudflare | `wrangler whoami` | Account ID + email |
| Supabase | `supabase projects list` | Project table or empty list, no auth error |
| Supabase plan | Dashboard → Billing | **Free** plan, no payment method required |
| Docker | `docker info` | Server section present |
| Local stack | `supabase start` | URLs for API, DB, Studio, Mailpit |

### 21.6 Approval gates

| Action | When | Approval |
|---|---|---|
| Install CLIs, log in | Now | No (read-only) |
| `supabase init` in the repo | After repo creation | No |
| Create the Supabase Free project | After this plan is approved | **Yes** (creates a free resource) |
| Configure custom SMTP (free provider) | Before real-user testing | **Yes** (adds a free third-party account and domain verification) |
| `supabase link` / `db push` | After schema review | **Yes** (writes to your project) |
| `wrangler deploy` | After the first-deploy checklist | **Yes** (publishes publicly) |
| Any paid plan, add-on, custom domain purchase or compute upgrade | **Never during MVP** | **Explicit approval required; default is NO** |

### 21.7 First run (after approval)

1. `supabase start` → open Studio at `http://localhost:54323` and Mailpit at `http://localhost:54324`.
2. `supabase migration new init` → write the schema as reviewable SQL.
3. `supabase db reset` → apply migrations and seed.
4. `npm run dev` (web) and `wrangler dev` (api) → verify signup (Mailpit), one group, one expense, one settlement with UPI QR, and balances.
5. Verify free-tier guardrails: `/health` responds; `/internal/keepalive` is secret-protected; payloads are small.
6. Only then create the free cloud project, link it, push migrations, and deploy the Worker.
7. If `supabase start` cannot pull the PostgREST tag reported by the linked project (for example the remote reports `v17.1` before that image is published locally), write the newest available tag (currently `v16.7`) to `supabase/.temp/rest-version`, run `supabase stop --no-backup`, then `supabase start`. This pin is local-only; record the local/remote version drift and re-check when Supabase publishes the newer image. Never change the production project's infrastructure to match a local tooling issue.

### 21.8 Free auth email (required only before real users)

Do this **after** local development works and **before** inviting anyone who is not on your Supabase organisation team.

**Why:** the built-in sender only delivers to project team members at 2 emails/hour, so verification and password reset fail for everyone else.

1. Create a free account with a transactional email provider (Resend free: 3,000/month, 100/day; Brevo free: ~300/day). This is the only additional account in the MVP and it is free.
2. Verify a sending domain (SPF/DKIM records). If you do not own a domain, stop: without one, providers cannot deliver to arbitrary recipients, and buying a domain needs your approval.
3. In Supabase Dashboard → Authentication → Emails → SMTP Settings, enable custom SMTP with the provider's host, port 587, username, password and a `no-reply@yourdomain` sender.
4. In Authentication → Rate Limits, confirm the email limit is now 30/hour and keep it there for the MVP.
5. Enable "Confirm email" and test signup + password reset with two non-team addresses.
6. Never paste the SMTP password here. If it must be automated later, store it as a GitHub Actions secret and set it through the Supabase Management API.

Approval is required before step 1. Skipping this section restricts the MVP to team-address testing.

---

## 22. Development Milestones

Estimates assume one experienced full-stack developer at roughly 20–25 focused hours per week. They are planning aids, not commitments.

| # | Milestone | Deliverables | Depends on | Exit criteria | Est. |
|---|---|---|---|---|---|
| 0 | Decisions and access | Approved plan, CLIs authenticated, repo created, free-tier check | — | `gh`/`wrangler`/`supabase` verified; Supabase shows Free | 1 d |
| 1 | Environment and repo | Workspaces, lint, typecheck, CI skeleton, `.env.example`, README | M0 | Lint + typecheck green in CI | 1–2 d |
| 2 | Local Supabase and schema v1 | `supabase init/start`, migrations for profiles/groups/members/friends/categories/currencies, seed | M1 | `supabase db reset` succeeds; types generated | 2–3 d |
| 3 | Auth end to end | Auth config, signup/login/verify/reset pages, session context, profile trigger | M2 | A new user verifies and reaches `/app` | 2–3 d |
| 4 | RLS and roles | Policies for every table, helper functions, role matrix, RLS harness | M2 | Cross-tenant tests pass for every table | 3–4 d |
| 5 | Frontend shell | Router, layouts, tokens, core components, empty states, error boundary | M1, M3 | Responsive shell; a11y checks pass | 3–4 d |
| 6 | Backend skeleton | Hono app, auth middleware, error contract, rate limit, health, `/me` | M3 | `/me` works; 401/429 tested | 2 d |
| 7 | Friends | Search, requests (accept/reject/cancel), list, remove, balance placeholder | M4, M6 | Full state machine tested; two users become friends | 3 d |
| 8 | Groups | Create, members, roles, invites, join, leave, settings, archive | M7 | Invite link joins a second user; roles enforced | 4–5 d |
| 9 | Expenses core | Form, payers, participants, equal/exact, create/edit/delete with permissions, detail, list, filters | M8 | Journey 2 works; member cannot edit another's expense | 6–8 d |
| 10 | All split modes | Percent, shares, preview endpoint, rounding, shared Zod, property tests | M9 | All modes pass invariants; preview matches saved | 3–4 d |
| 11 | Balances | Ledger view, group/friend/overall, explain, pairwise | M10 | Nets exact; zero-sum passes; drill-down matches | 4 d |
| 12 | Simplification | Greedy algorithm, API, UI, deterministic tests | M11 | Transfers preserve nets; ≤ n−1 | 2 d |
| 13 | Settlements and UPI | Record (immediate effect), partial, confirm, dispute, void, history, UPI ID, QR/deep link | M11 | Statuses and wording correct; QR scans; void restores balances | 4 d |
| 14 | Activity and dashboard | Activity events, dashboard, recent items | M9, M12 | Dashboard reflects balances and activity | 2–3 d |
| 15 | Hardening | Full RLS/API/E2E suites, accessibility, performance, security checklist, 10 ms CPU check | M13 | All tests green; no high-severity findings | 4–5 d |
| 16 | Deploy (free tier) | Free Supabase project, migrations, Worker, workers.dev URL, keep-alive cron, backup workflow | M15 | Smoke test; pause/restore and dump/restore rehearsed | 2–3 d |
| 17 | Production readiness | Runbooks, free-tier monitoring, privacy/terms, SMTP decision and setup, launch checklist | M16 | Launch checklist signed off; no paid resource | 2 d |
| 18 | P2: notifications and additional functionality | In-app notifications, Realtime, comments, receipts, reports, CSV, email | M17 | Scoped separately | — |

**Critical path:** M2 → M3 → M4 → M9 → M10 → M11 → M13 → M16. The frontend shell (M5) and backend skeleton (M6) can run in parallel with M4.

**De-scope rule:** if the schedule slips, cut P2 items first; never cut RLS tests, property tests or idempotency.

---

## 23. Risks and Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| RLS policy gap exposes data | Medium | Critical | Per-table policy checklist, second-user tests, security advisor, review gate |
| Rounding bug creates drift | Medium | High | Integer model, largest remainder, property tests, in-transaction assertions |
| SQL functions become unmaintainable | Medium | Medium | Small functions, naming standards, SQL tests, ADRs, no business logic in triggers |
| Free Supabase project pauses | High | Medium | Cron keep-alive every 3 days; documented restore; treat as an outage; never auto-upgrade |
| No automatic backups on Free | Medium | Critical | Weekly `supabase db dump` artifact + local copy; restore drill; soft deletes |
| Real-user auth email blocked by default SMTP | High | High | Configure custom SMTP with a free provider (approval required) before public signup |
| 500 MB database / 5 GB egress | Medium | Medium | Indexes, pagination, explicit columns, monitor usage; archive only if needed |
| Workers 100k requests/day or 10 ms CPU | Medium | Medium | Static assets free, no polling, no CSV/PDF in MVP, ≤5 subrequests; monitor 1027/1102 |
| GitHub Actions minutes exhausted | Medium | Low | Lean CI, nightly E2E, public-repo option, hard budget stop (no paid overage) |
| Auth misconfiguration (redirects, SMTP) | Medium | High | Staging project, real email tests, documented SMTP setup |
| Schema churn slows development | Medium | Medium | `db reset` + seed, generated types in CI, small migrations |
| Scope creep toward "full Splitwise" | High | Medium | MVP gate in §3.1, P2 backlog, change log |
| Service-key misuse | Low | Critical | Secret only in Worker, preflight scan, review rule, named keys |
| Email deliverability | Medium | Medium | Free provider with SPF/DKIM/DMARC; verify sending domain; monitor bounces |
| UPI payment mistaken for verified | Medium | High | Explicit status/wording rules, dispute flow, no gateway callback, UI copy review |
| UPI ID privacy leak | Low | High | RLS restricted to friends/co-members, no search exposure, no logging |
| Multi-currency complexity | Low (deferred) | Medium | INR-only MVP; `currencies` row makes future additions additive |
| Solo-dev bus factor | Medium | High | This plan, ADRs and runbooks |
| No ORM means more SQL to own | High | Medium | Typed RPCs, generated types, SQL tests, migrations as code |
| Timezone/date bugs | Medium | Medium | Date column for business day, UTC timestamps, profile TZ formatting, tests |
| Dependency supply-chain compromise | Low | High | Minimal dependencies, lockfile, audit in CI |

---

## 24. Approved Decisions (Final) and Remaining Blockers

### 24.1 Approved decisions — binding for the MVP

| # | Decision | Status |
|---|---|---|
| A1 | Currency: INR only; timezone `Asia/Kolkata`; Indian number/currency formatting (`₹1,23,456.78`) | **APPROVED** |
| A2 | One currency per group; all groups INR; no FX or conversion; schema remains extensible | **APPROVED** |
| A3 | Mutual friend requests: active only after acceptance; states `pending`, `accepted`, `rejected`, `cancelled` | **APPROVED** |
| A4 | Expense permissions: creator edits/deletes own; owner/admin edits/deletes others'; ordinary members cannot; audit history for all modifications | **APPROVED** |
| A5 | Settlements: immediate balance reduction on recording; recipient confirmation optional; statuses `pending`, `confirmed`, `disputed`, `voided`; partial payments and history | **APPROVED** |
| A6 | Infrastructure: Cloudflare Workers Free, Supabase Free, GitHub Free only; no paid plan, add-on, domain purchase or resource during MVP | **APPROVED — STRICT** |
| A7 | Supabase region: Mumbai `ap-south-1` if offered on Free; otherwise closest free region; never a paid region switch | **APPROVED** |
| A8 | Phase 2 deferrals: receipts, advanced/push notifications, OAuth (incl. Google), multi-currency/FX | **APPROVED** |
| A9 | No payment gateway, no funds handling; UPI assistance + external payment recording only; never claim verification | **APPROVED** |
| A10 | UPI features: optional saved UPI ID, view/copy recipient UPI, QR, open UPI app where possible, return and record, optional recipient confirmation | **APPROVED** |
| A11 | Distinguish user-reported from recipient-confirmed; no verification on button click or app return | **APPROVED** |
| A12 | Development setup: one platform at a time, browser-based CLI login, no secrets in chat, approval before resource creation | **APPROVED** |

### 24.2 Remaining blockers before real users (not architecture decisions)

| # | Item | Why it blocks | Proposed free resolution | Needs |
|---|---|---|---|---|
| B1 | **Auth email delivery** | Supabase's default sender only reaches project team addresses at 2/hour; real users cannot verify email or reset passwords | Configure custom SMTP in Supabase with a free provider (Resend 3k/month or Brevo 300/day) and a verified sending domain; raise auth rate limit as needed | Your approval to create the free account and verify a domain |
| B2 | **Backups** | Supabase Free has none; a mistake or deletion is unrecoverable beyond soft deletes | Weekly `supabase db dump` → compressed GitHub Actions artifact; keep 2–4 weeks; local copies; restore drill | Confirmation of the retention target |
| B3 | **GitHub CI budget** | 2,000 Linux minutes/month on a private repo; E2E on every PR would exhaust it | Lean CI; E2E nightly/manual; optional public repo for unlimited standard runners | Decision on public vs private repository |
| B4 | **Uptime** | Free projects pause after ~7 days idle and have no SLA | Cron keep-alive every 3 days; synthetic check; documented manual restore | Acceptance of best-effort availability |
| B5 | **Custom domain** | A domain costs money; not required | Use `*.workers.dev` for MVP | Confirm no domain for MVP |

### 24.3 Small defaults already chosen (change only if you disagree)

- UPI ID visibility: accepted friends and active group co-members only; hidden from search and pending requests.
- Settlement confirmation: any involved party records; the counterparty may confirm or dispute; the recorder cannot confirm their own record.
- Dispute: keeps the ledger effect until either party voids it; both parties see the reason.
- Group invites: link-based only in MVP; email invitations are Phase 2 (and depend on B1).
- Account deletion: Phase 2, anonymise while preserving the ledger.
- Repository visibility: private by default, with the B3 fallback if CI minutes run short.
- ADRs: recorded in `docs/adr`.

No question in this section is a paid decision. Nothing here authorises a purchase.

---

## Appendix A — Glossary

| Term | Meaning |
|---|---|
| **Minor units** | Integer amount in the smallest currency unit (paise, cents) |
| **Split method** | Rule used to compute each participant's owed amount |
| **Payer** | Person whose money covered the expense |
| **Participant** | Person who consumed the expense and owes a share |
| **Ledger entry** | A signed amount contributed to a balance |
| **Net balance** | Paid − owed ± settlements for a user |
| **Pairwise balance** | Amount owed directly between two users |
| **Simplified debt** | Suggested transfer that reduces the number of settlements |
| **Settlement** | Recorded transfer of money between users |
| **RLS** | Row Level Security; per-row authorisation in Postgres |
| **RPC** | A Postgres function exposed through PostgREST |
| **JWKS** | Public keys used to verify JWTs |
| **PITR** | Point-in-time recovery (Pro-only; unavailable in this MVP) |
| **VPA / UPI ID** | Virtual Payment Address such as `name@bank`, used to route a UPI payment |
| **UPI intent** | A `upi://pay?...` URI that opens a UPI app with prefilled payee and amount |
| **User-reported payment** | A settlement recorded by a person; not proof that money moved |
| **Recipient-confirmed** | The counterparty says they received it; still not bank verification |

## Appendix B — Document References (official, to re-verify before implementation)

| Topic | Source |
|---|---|
| Supabase Auth, JWTs and signing keys | `supabase.com/docs/guides/auth` |
| Supabase API keys (publishable/secret) | `supabase.com/docs/guides/getting-started/migrating-to-new-api-keys` |
| Supabase RLS | `supabase.com/docs/guides/database/postgres/row-level-security` |
| Supabase CLI and local development | `supabase.com/docs/guides/cli` |
| Supabase Free limits and pricing | `supabase.com/pricing` |
| Supabase backups (Free has none) | `supabase.com/docs/guides/platform/backups` |
| Supabase Auth email limits and custom SMTP | `supabase.com/docs/guides/auth/rate-limits` and `/guides/auth/auth-smtp` |
| Supabase migrations | `supabase.com/docs/guides/deployment/database-migrations` |
| Supabase Realtime authorisation | `supabase.com/docs/guides/realtime` |
| Supabase Storage access control | `supabase.com/docs/guides/storage/security/access-control` |
| Supabase + Hono quickstart | `supabase.com/docs/guides/getting-started/quickstarts/hono` |
| Cloudflare Workers static assets | `developers.cloudflare.com/workers/static-assets` |
| Cloudflare Workers limits and pricing | `developers.cloudflare.com/workers/platform/limits` and `/platform/pricing` |
| Cloudflare Workers rate limiting | `developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit` |
| Cloudflare Smart Placement | `developers.cloudflare.com/workers/configuration/smart-placement` |
| Wrangler commands and secrets | `developers.cloudflare.com/workers/wrangler` |
| GitHub Actions billing (Free allowance) | `docs.github.com/en/billing/concepts/product-billing/github-actions` |
| GitHub CLI authentication | `cli.github.com/manual/gh_auth_login` |
| UPI deep link / QR parameters | NPCI UPI Linking specification (`upi://pay`, `pa`, `pn`, `am`, `cu`, `tn`, `tr`) |

## Appendix C — Assumptions

1. One developer, part-time, with working knowledge of React and SQL but new to Supabase.
2. Users are primarily in India; INR is the only MVP currency; English UI; `Asia/Kolkata` default timezone.
3. Traffic at launch is under 100k requests/day and under 50k monthly active users.
4. No payment processing, no funds handling, no regulatory financial obligations, no KYC.
5. **No paid infrastructure is available or authorised**: Workers Free, Supabase Free, GitHub Free, and at most a free SMTP tier.
6. The application is a portfolio/real-use hybrid: simple operations, no SLA, but production-grade data correctness.
7. Group sizes are small (≤ 50 members) and expense volumes modest (≤ 10k per group per year), well inside 500 MB.
8. The browser environment supports modern ES2022 and WebCrypto; UPI deep links are best-effort and platform-dependent.
9. The MVP is expected to pause occasionally if unattended, and recovery is manual via the Supabase dashboard.

## Appendix D — Verification Notes

The architecture above was checked against vendor documentation available in December 2026. These findings materially shaped it:

1. **Workers cannot run password hashing within the free CPU budget**, and PBKDF2 is capped. Supabase Auth removes that risk entirely.
2. **Cloudflare no longer recommends Pages for new projects.** A single Worker with static assets is the supported path and also removes cross-origin auth/CORS work.
3. **Supabase is deprecating `anon`/`service_role` keys.** This plan uses `sb_publishable_*` and `sb_secret_*` from day one.
4. **Supabase Free has no backups and pauses after ~7 days idle**, and its default SMTP only emails project team addresses at 2/hour. These are the real constraints, not CPU.
5. **Workers Free is sufficient for this API** (100k requests/day, 10 ms CPU, 50 subrequests) because there is no SSR, no password hashing, no PDF/CSV generation and no server-side QR.
6. **GitHub Free gives ~2,000 Linux minutes/month on a private repo**, so E2E must run nightly rather than on every push.

Because vendor behaviour changes, re-check before implementation: Workers static-asset config and limits, Supabase key names and Free quotas, JWT signing-key defaults, current Supabase CLI commands, and the current auth email policy.

---

**End of plan.** No application code, dependencies, infrastructure or deployments have been created. Section 24 records the approved decisions and the remaining free-tier operational blockers. The next action is your approval of the SMTP/backup/repo-visibility items, then the one-platform-at-a-time CLI setup.
