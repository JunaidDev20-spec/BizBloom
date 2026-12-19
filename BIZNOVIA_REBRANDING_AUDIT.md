# BIZNOVIA_REBRANDING_AUDIT.md

**Audit Date:** 2025  
**Branch:** `rebrand/biznovia`  
**Previous Name:** BizBloom (originally YouthBiz)  
**New Name:** Biznovia

---

## Audit Summary

Total occurrences found across tracked source files: **170**  
Categorised below by type and recommended action.

---

## Category A — Customer-Facing Branding

| File | Reference | Action | Risk |
|---|---|---|---|
| `apps/web/index.html` | `<title>BizBloom</title>` | ✅ Already changed to Biznovia | None |
| `apps/web/src/components/brand/BrandLogo.tsx` | Wordmark text "BizBloom", alt text, comments | ✅ Changed to "Biznovia" | None |
| `apps/web/src/components/Layout.tsx` | `aria-label="BizBloom home"` | ✅ Changed to "Biznovia home" | None |
| `apps/web/src/pages/Login.tsx` | "Sign in to BizBloom", "Secure access to your BizBloom workspace.", "Explore BizBloom using the available demonstration accounts." | ✅ Changed to Biznovia | None |
| `apps/web/src/pages/admin/Dashboard.tsx` | "Events will appear as the school uses BizBloom." | ✅ Changed to Biznovia | None |
| `apps/web/src/pages/teacher/Dashboard.tsx` | Code comment referencing BizBloom | ✅ Changed to Biznovia | None |

---

## Category B — Internal Technical Identity

| File | Reference | Action | Risk |
|---|---|---|---|
| `package.json` | `name: "bizbloom"`, scripts with `@bizbloom/shared` | ✅ Changed to `biznovia` / `@biznovia/shared` (partial change was already staged) | None |
| `apps/api/package.json` | `"@bizbloom/shared": "workspace:*"` | ✅ Changed to `@biznovia/shared` | None |
| `apps/web/package.json` | `"@bizbloom/shared": "workspace:*"` | ✅ Already changed to `@biznovia/shared` (pre-existing change) | None |
| `packages/shared/package.json` | `name: "@bizbloom/shared"` | ✅ Already changed to `@biznovia/shared` (pre-existing change) | None |
| `apps/api/src/routes/admin.ts` + 12 other route files | `import ... from "@bizbloom/shared"` | ✅ Changed to `@biznovia/shared` in all 13 files | None |
| `apps/api/src/app.ts` | Health check message: "BizBloom API is running" | ✅ Changed to "Biznovia API is running" | None |
| `apps/api/src/server.ts` | Startup log: "BizBloom API running on..." | ✅ Changed to "Biznovia API running on..." | None |
| `apps/web/src/lib/api.ts` | `localStorage` key: `youthbiz_token`; event: `youthbiz:unauthorized` | ⚠️ **Intentionally preserved** — changing breaks existing sessions | Breaking |
| `apps/web/src/lib/auth.tsx` | `localStorage` key: `youthbiz_token` | ⚠️ **Intentionally preserved** — changing breaks existing sessions | Breaking |
| `apps/web/src/lib/theme.ts` | `localStorage` key: `youthbiz_theme`; overlay ID: `yt-wave` | ⚠️ **Intentionally preserved** — harmless internal key, no brand exposure | Low |
| `apps/web/src/lib/business-provider.tsx` | `localStorage` key: `youthbiz_selected_business` | ⚠️ **Intentionally preserved** — harmless internal key, no brand exposure | Low |
| `pnpm-lock.yaml` | `@bizbloom/shared` package references | ✅ Regenerated via `pnpm install` | None |
| `apps/web/src/index.css` | CSS comments: "BizBloom identity palette", "BizBloom green", "BizBloom deep forest dark" | ✅ Updated to "Biznovia" | None |

---

## Category C — Documentation

| File | Reference | Action | Risk |
|---|---|---|---|
| `apps/api/README.md` | "BizBloom API", "BizBloom backend", `@bizbloom/shared` | ✅ Fully updated to Biznovia | None |
| `apps/web/README.md` | "BizBloom web client", "BizBloom school entrepreneurship platform" | ✅ Fully updated to Biznovia | None |
| `docs/PROJECT_CONTEXT.md` | "BizBloom — Project Context", "BizBloom (formerly YouthBiz)" | ✅ Updated to "Biznovia — Project Context", "Biznovia (formerly BizBloom, originally YouthBiz)" | None |
| `docs/FRONTEND_REDESIGN_BLUEPRINT.md` | Historical notice referencing BizBloom as the renamed product | ✅ Updated to note Biznovia as the current name | None |
| `docs/ORIGINAL_PRODUCT_DOCUMENT_ANALYSIS.md` | Historical notice referencing BizBloom as the renamed product | ✅ Updated to note Biznovia as the current name | None |

---

## Category D — Historical Records

| File | Reference | Action | Risk |
|---|---|---|---|
| `YOUTHBIZ_COMPREHENSIVE_BASELINE_AUDIT.md` | Throughout (audit conducted under YouthBiz/BizBloom name) | **Intentionally preserved** — historical record | None |
| `YOUTHBIZ_COMPREHENSIVE_TECHNICAL_AUDIT.md` | Throughout | **Intentionally preserved** — historical record | None |
| `YOUTHBIZ_INSTITUTIONAL_WORKFLOW_CONTRACT_AUDIT.md` | Throughout | **Intentionally preserved** — historical record | None |
| `BUSINESS_SUSPENSION_HARDENING_REPORT.md` | Throughout | **Intentionally preserved** — historical report | None |
| `BUSINESS_SUSPENSION_IMPLEMENTATION_REPORT.md` | Throughout | **Intentionally preserved** — historical report | None |
| `FINANCIAL_*.md` | Throughout (8 files) | **Intentionally preserved** — historical records | None |
| `PHASE_1_*.md` | Throughout (2 files) | **Intentionally preserved** — historical records | None |
| `REVERSAL_RESUBMISSION_REPORT.md` | Throughout | **Intentionally preserved** — historical record | None |
| `TEST_CLEANUP_FIX_REPORT.md` | Throughout | **Intentionally preserved** — historical record | None |
| `TEST_ISOLATION_REPORT.md` | Throughout | **Intentionally preserved** — historical record | None |
| `INSTITUTIONAL_READINESS_*.md` | Throughout | **Intentionally preserved** — historical records | None |
| `IDEMPOTENCY_CONCURRENCY_FIX_REPORT.md` | Throughout | **Intentionally preserved** — historical record | None |

---

## Category E — Database or Authentication Identifiers

| File | Reference | Action | Risk |
|---|---|---|---|
| `apps/api/src/lib/demo-accounts.ts` | `email: "admin@bizbloom.demo"`, `teacher@bizbloom.demo`, `student1@bizbloom.demo` | ⚠️ **Intentionally preserved** — these email addresses may exist as records in deployed databases. Changing them would invalidate existing demo logins without a database migration. | **HIGH if changed without migration** |
| `apps/api/prisma/seed.ts` | `student2@bizbloom.demo`, comment referencing `@bizbloom.demo` | ⚠️ **Intentionally preserved** — same reasoning as above | High |
| `apps/api/src/__tests__/business-suspension.test.ts` | PostgreSQL function/trigger names: `youthbiz_test_fail_*` | ⚠️ **Intentionally preserved** — these are PostgreSQL identifiers. Renaming requires a database migration and test coordination | High |

---

## Category F — Demo Credentials and Seed Data

| File | Reference | Action | Risk |
|---|---|---|---|
| `apps/api/src/lib/demo-accounts.ts` | `@bizbloom.demo` email domain | Preserved. If a future migration is desired, update `DEMO_ACCOUNTS` emails, run `pnpm db:seed`, and ensure the database is reseeded. | Moderate |
| `apps/web/src/pages/Login.test.tsx` | Test fixtures use `@bizbloom.demo` email addresses | ⚠️ **Intentionally preserved** — test fixtures must match the values in `demo-accounts.ts`. Updating tests without updating the source would break them. | Breaks tests if changed without syncing |

---

## Category G — Third-Party Deployment Configuration

| File | Reference | Action | Risk |
|---|---|---|---|
| `apps/web/vercel.json` | SPA rewrite rule only, no brand references | No change needed | None |
| `apps/api/.env.example` | "BizBloom API" header comment | ✅ Updated to "Biznovia API" | None |
| `apps/api/.env` | Contains active `DATABASE_URL` with `youthbiz` database name | **Do not modify** — this is an active database connection string | Breaking |

---

## Category H — Assets and Visual Branding

| File | Reference | Action | Risk |
|---|---|---|---|
| `apps/web/public/favicon.svg` | Purple lightning bolt (pre-BizBloom era) | Not updated. A Biznovia favicon is needed. See recommendations below. | Visual only |
| `apps/web/public/assets/brand/leaf-mark.png` | BizBloom leaf asset | Reused as-is — the leaf mark is the approved Biznovia symbol | None |
| `apps/web/public/assets/brand/logo-light.png` | "BizBloom" wordmark in logo file | Not used in production rendering (live text wordmark used instead). Consider replacing with a Biznovia-wordmark version. | Visual only |

---

## Outstanding Actions Required

### Favicon
Create a new favicon using the two-leaf Biznovia mark at 48×48px as SVG and place at `apps/web/public/favicon.svg`.

### Demo email domain (optional future migration)
If the demo email domain should become `@biznovia.demo`:
1. Update `DEMO_ACCOUNTS` in `apps/api/src/lib/demo-accounts.ts`
2. Run `pnpm --filter api db:seed` against every environment
3. Update `apps/web/src/pages/Login.test.tsx` fixtures to match
4. Verify no hardcoded `@bizbloom.demo` values remain in test files

### localStorage keys (optional future migration)
Keys `youthbiz_token`, `youthbiz_theme`, `youthbiz_selected_business` are internal technical identifiers with no user-facing exposure. They may be renamed in a future release with a migration shim to transfer existing stored values.

### Deployment
See `BIZNOVIA_REBRANDING_REPORT.md` for manual deployment steps.
