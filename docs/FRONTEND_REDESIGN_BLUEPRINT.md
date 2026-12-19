# YouthBiz — Frontend Redesign Blueprint

> **Historical document.** The product was subsequently renamed to **BizBloom** and later **Biznovia**; all YouthBiz references below describe the same platform under its previous name.

**Prepared:** 2026-12-01  
**Updated:** 2026-12-01 (second pass — all pages now fully inspected)  
**Scope:** Visual redesign planning only. No source code is modified by this document.  
**Reference:** `YOUTHBIZ_COMPREHENSIVE_TECHNICAL_AUDIT.md`, `docs/PROJECT_CONTEXT.md`, full read of all 29 page files, all shared components, `auth.ts` backend route, and shared Zod schemas.

---

## 1. What Already Exists and Its Quality

### Design system (index.css + ui.tsx)

The existing design system is well-structured and largely reusable. It should not be replaced.

**What is good:**
- CSS custom properties define a complete, coherent token set: brand palette (purple), semantic colors, typography scale, shadow scale, radius scale, transitions, glassmorphism utilities, layout dimensions.
- `ui.tsx` provides: `Icon`, `Button` (6 variants, 3 sizes), `Input`, `Textarea`, `Select`, `Checkbox`, `Card` (4 variants), `CardHeader`, `Badge` (11 colors, 3 variants), `Table`/`Thead`/`Tbody`/`Th`/`Td`/`Tr`, `StatCard`, `EmptyState`, `Toast`, `ErrorBanner`, `PageHeader`, `Section`, `Divider`, `Avatar`, `Spinner`.
- The `Icon` component has ~70 named paths plus accepts raw SVG `d` strings.
- `cn()` utility exists for class merging.

**What is missing from the design system:**
- No dark mode tokens. The CSS has light-only values; `--color-bg`, `--color-surface`, text colors are hardcoded for light. No `prefers-color-scheme` or `data-theme` switching exists.
- No `Modal`/`Dialog` component. Every confirmation (approval, rejection, reversal) is an inline expanded card section. This works but is visually noisy on dense pages.
- No `Tabs` component. Several pages (ProgramDetail, Products, Teacher BusinessDetail) need tabbed sections and implement them ad hoc.
- No `Tooltip` component (the shell exists in `ui.tsx` but was truncated; likely incomplete).
- No `Dropdown`/`Menu` component for action menus.
- No `Skeleton` loader component. All loading states use a full-page `<Spinner />`.
- No `ProgressBar` or `StepIndicator` for multi-step flows (BusinessPlan submission, consent).
- No `Notification`/`Alert` component distinct from `ErrorBanner` — the existing banner is danger-only.

**What needs visual improvement in the system:**
- `StatCard`: the icon is rendered with `className="ml-3"` on the icon element itself — it creates misaligned icons on every dashboard. The icon slot needs a proper container.
- `Table`: `<Table>` renders an empty `<thead>` by default; callers must use `<Th>` directly in the outer table, which bypasses the component structure on most pages.
- The sidebar uses hardcoded hex values (`#4B3993`, `#7966D7`, `#E0D9FF`) that are not CSS tokens. These should be tokenised.
- `Button` `ghost` variant has no active/pressed state.

---

## 2. Layout and Navigation Assessment

**Sidebar** (`Layout.tsx`): well implemented. Collapsible (remembers state in localStorage), role-based nav arrays, `NavLink` active state, mobile drawer overlay, avatar + logout in footer. The collapse logic is correct.

**What needs improvement:**
- The mobile drawer has a transform bug: it sets `translate-x-full` then `style={{ transform: 'translateX(0)' }}` inline, defeating the CSS animation. It always shows open.
- The `mobileOpen` button is positioned by calculating `left: sidebarWidth + 12px` — this means it jumps with the sidebar and overlaps content on tablet widths.
- No role-based page title/context in the header area. The page breadcrumb text is repeated per-page as a prop.
- No top navigation bar. Everything is sidebar-only. On narrow viewports this means no breadcrumb trail and no quick-action area in the header.
- Teacher nav links to `/teacher/consent` but no such route exists (consent is admin-only). The Action Centre card on the teacher dashboard links there. This is a broken link.

---

## 3. Complete Page Inventory

### Status legend
- ✅ Implemented and visually adequate
- 🔶 Implemented but needs redesign or is visually incomplete  
- ❌ Not implemented (missing screen)
- ⚠️ Partially implemented or has known UI gaps

---

### 3.1 Unauthenticated

| Route | Page | Status | Notes |
|---|---|---|---|
| `/login` | Login | ✅ | Clean. Glass card, brand logo. Dev credentials shown in DEV mode. |

---

### 3.2 Admin

| Route | Page | Status | Notes |
|---|---|---|---|
| `/admin` | Dashboard | 🔶 | `DonutChart` uses hardcoded fake numbers (241/312). `approvalLegend` and `checklist` are static JSX. Otherwise well-structured. See §11.1 for full findings. |
| `/admin/academic-years` | Academic Years | 🔶 | Functional. List + create form in a 2-column layout. Activate button correct (UPCOMING only). No edit, no COMPLETED→archive transition. See §11.2. |
| `/admin/programs` | Programs | 🔶 | Functional. List with status transitions + side create form. All transitions wired. No search/filter. `setStatus` has no confirmation step for destructive transitions (Archive). See §11.3. |
| `/admin/programs/:id` | Program Detail | 🔶 | Most complex page. 3-column layout: Teacher assignments, Student enrollment, Invitations. All fully wired. Token shown inline after creation. No tabs — all sections stack. No confirmation step for teacher removal or enrollment withdrawal. See §11.4. |
| `/admin/proposals` | Business Plans | 🔶 | Fully read. Table with 4-stat overview. Admin role is **oversight only** — the "Review" action button links back to `/admin/proposals` (self-referential no-op). No approval actions. See §11.5. |
| `/admin/consent` | Guardian Consent | 🔶 | Fully read. Record form + table with inline verify/withdraw per row. All three consent actions wired. Inline action forms inside table cells are cramped at 72px width. See §11.6. |
| ❌ | Student Management | ❌ | No `/admin/students` route exists. Backend has `GET /api/admin/students` (used in consent page fetch). No dedicated student list page. |
| ❌ | Business Suspension (Admin) | ❌ | Teachers can suspend businesses via `TeacherBusinessDetail`. No admin-side suspension UI exists. |
| ❌ | Cohort/Team Admin | ❌ | Teachers manage cohorts at `/teacher/cohorts`. Admins have no equivalent page — cohort visibility comes only through ProgramDetail invitation section. |

---

### 3.3 Teacher

| Route | Page | Status | Notes |
|---|---|---|---|
| `/teacher` | Dashboard | 🔶 | Action Centre links `/teacher/consent` (broken). Avatar initials hardcoded `JT`. Reversal request count not fetched. See §11.7. |
| `/teacher/programs` | My Programs | ✅ | Fully read. Card grid of assigned programs with counts. Links to `/teacher/business-plans` (not program-specific — shows all plans). Clean and functional. |
| `/teacher/business-plans` | Business Plans | 🔶 | Fully read. Table + inline detail card below table. All three decisions (Approve / Request Changes / Reject) wired. The detail card renders below the full table — loses context on long lists. Full plan content fields shown. Feedback field required for reject/changes. See §11.8. |
| `/teacher/approvals` | Business Approvals | ✅ | Well implemented. Cards with inline approve/reject + note. Good empty state. |
| `/teacher/reversal-requests` | Reversal Requests | ✅ | Fully read. Groups requests by original transaction. Per-group history table. Inline confirm card. Requires rejection reason. Approve executes immediately. Well-designed. |
| `/teacher/cohorts` | Cohorts | ✅ | Fully read. Table of cohorts with member/team counts. Create form toggle. Links to CohortDetail. Clean. |
| `/teacher/cohorts/:id` | Cohort Detail | ✅ | Fully read. Tabs: Teams | Invitations. Team creation form + expandable member list. Invitation creation with optional team assignment + expiry hours. Token shown once with copy button. Invitation table with redeemed/expired/active state. Well-implemented. |
| `/teacher/businesses/:id` | Business Detail | ✅ | Fully read. 6-tab view: Summary, Products, Sales, Expenses, Transactions, Audit Log. Suspension workflow inline. All tabs load data on selection. Tab state persists page-level `setTabLoading`. See §11.9. |
| ❌ | Guardian Consent (Teacher) | ❌ | Teacher dashboard Action Centre links to `/teacher/consent` — this route does not exist. Confirmed broken link. |
| ❌ | Student Roster | ❌ | No single page listing all students across assigned cohorts with their business and plan status. |

---

### 3.4 Student

| Route | Page | Status | Notes |
|---|---|---|---|
| `/student` | Dashboard | 🔶 | Business ID (`id.slice(-8)`) display. Otherwise functional for all 4 status states. See original notes. |
| `/student/register-business` | Register Business | ✅ | Fully read. Checks for existing business before showing form. Multi-team aware (selector shown if >1 team). Links an `approvedPlan` if one exists and shows a success banner. Posts `businessPlanId` with the registration request. Clean. |
| `/student/business-plan` | Business Plan | 🔶 | Fully read. 12-field form across 2 columns (business detail) + 4 financial fields. Program selector at top. Status badge with feedback shown. DRAFT and CHANGES_REQUESTED states are editable; SUBMITTED/APPROVED/REJECTED lock the form with read-only view. Resubmission works through the same `save(true)` path. Feedback shown in warning card when present. See §11.10. |
| `/student/consent` | Guardian Consent | ✅ | Fully read. Read-only view of consent records per program. Full event history timeline per record. No student-initiated actions — correct (consent is recorded by admin). Clean. |
| `/student/products` | Products & Inventory | ✅ | Well implemented. Inline stock-in and movement history. |
| `/student/sale` | Record a Sale | ✅ | Multi-line. Running total. Idempotency. |
| `/student/expense` | Record an Expense | ✅ | Fully read. Single-field form: title, description, category (6 options), amount. Suspended/not-approved guards. Idempotency managed. Category formatted with `charAt(0).toUpperCase() + slice(1).toLowerCase()` — displays as "Supplies", "Transport" etc. Clean, simpler than RecordSale by design. |
| `/student/financials` | Financial Summary | ✅ | Clean StatCard grid. |
| `/student/transactions` | Transaction History | ✅ | Paginated table with reversal actions. |
| `/student/reversal-requests` | Reversal Requests | ✅ | Fully read. Card list filtered by `selectedBusiness`. Shows sale or expense details. REJECTED state shows re-submit prompt linking to Transactions. Reviewed-by attribution shown. Clean. |
| ❌ | Student Self-Registration | ❌ | The backend `POST /api/auth/register-student` endpoint exists and is fully implemented. It accepts `{ invitationToken, name, username, password }` and returns a JWT + team/cohort/program assignment. **No frontend page exists to call this endpoint.** This is the highest-priority missing screen. See §12. |

---

## 4. Shared Components: What to Build Once

### 4.1 Components to add to `ui.tsx`

| Component | Purpose | Used by |
|---|---|---|
| `Modal` | Overlay dialog for confirmations (approve, reject, reverse, withdraw consent). Replaces inline card expansion pattern. | All approval/action flows |
| `Tabs` / `TabPanel` | Horizontal tabs for multi-section pages | ProgramDetail (admin), BusinessDetail (teacher), student Dashboard |
| `Skeleton` | Shimmer placeholder matching actual content shape | All pages (replace full-page spinner on data sections) |
| `AlertBanner` | Semantic banners: info (blue), warning (amber), success (green), danger (red). Extends the existing danger-only `ErrorBanner`. | Suspension, pending approval, no team, consent required notices |
| `ProgressSteps` | Horizontal step indicator for multi-step flows | Business plan submission, invitation acceptance |
| `ActionMenu` | Kebab (⋯) dropdown for row-level actions in tables | Products, transactions, cohort members |
| `StatusBadge` | Canonical badge renderer for `BusinessStatus`, `BusinessPlanStatus`, `ConsentStatus`, `SaleStatus`. Currently duplicated across pages. | Every page that shows status |
| `Metric` | Standalone metric cell: label, value, optional delta. Cleaner than the current `StatCard` layout. | All dashboards |
| `InlineConfirm` | Lightweight inline confirm row (not full modal) for low-risk reversible actions | Table row reversals |
| `PageTabs` | Full-width page-level tabs (not content tabs) for pages with sub-navigation | Program detail, teacher business detail |

### 4.2 Shared layout patterns to establish

| Pattern | Description |
|---|---|
| `DashboardGrid` | Standard 3-column stat row + main/side split below (12-col grid). Used on all three dashboards; currently each page independently codes this. |
| `FormCard` | Card with consistent form padding, section heading, submit button placement. Currently varies per page. |
| `TablePage` | Full-page table pattern: PageHeader + filter row + Card-wrapped table + pagination. Used on Transactions, Approvals, ReversalRequests, Proposals. |
| `EmptyRoute` | Wrapper for routes that are status-gated (business not approved, not enrolled). Currently each page duplicates the suspended/pending guard. |

---

## 5. Dark Mode Design Token Proposal

The existing token set is light-mode-only. Dark mode requires a parallel set. The approach: add a `[data-theme="dark"]` block in `index.css` that overrides the same custom property names. No component changes required — components use the token names.

### Light → Dark token mapping

| Token | Light value | Dark value |
|---|---|---|
| `--color-bg` | `#f3f0f8` | `#0f0e13` |
| `--color-surface` | `#ffffff` | `#1a1824` |
| `--color-surface-50` | `#fafafa` | `#211e2e` |
| `--color-surface-100` | `#f5f5f5` | `#2a2638` |
| `--color-surface-200` | `#eaeaec` | `#332f42` |
| `--color-surface-300` | `#d9d9dd` | `#3f3a52` |
| `--color-surface-400` | `#b9b9be` | `#5a5470` |
| `--color-surface-700` | `#404040` | `#c4bdd8` |
| `--color-surface-800` | `#262626` | `#e0daea` |
| `--color-surface-900` | `#171717` | `#f0ecf8` |
| `--color-border-light` | `#e8e6ee` | `#2e2a3d` |
| `--color-border-medium` | `#d9d7e0` | `#3a3550` |
| `--color-text-primary` | `#1a1824` | `#f0ecf8` |
| `--color-text-secondary` | `#4a4658` | `#c0b9d4` |
| `--color-text-muted` | `#7a7488` | `#8a8299` |
| `--color-text-inverse` | `#ffffff` | `#0f0e13` |
| `--glass-bg` | `rgba(255,255,255,0.78)` | `rgba(26,24,36,0.82)` |
| `--glass-border` | `rgba(217,215,224,0.45)` | `rgba(60,55,80,0.5)` |
| `--shadow-sm` | `0 1px 3px rgb(0 0 0/0.06)…` | `0 1px 3px rgb(0 0 0/0.3)…` |

**Brand and semantic colors** (brand-600, success-*, danger-*, warning-*) remain the same in dark mode — they already have adequate contrast on dark surfaces.

**Sidebar** already uses a solid purple (`#4B3993`) in both modes. In dark mode it stays identical — it reads as a natural accent column.

**Theme toggle:** a `ThemeToggle` button component stored in the user's `localStorage` under `youthbiz_theme`, applied as `data-theme="dark"` on the `<html>` element. The `Icon` component already has `moon` and `sun` icon paths.

---

## 6. Visual Direction per Experience

### Principles (apply to all three)

1. **Background hierarchy:** page background (`--color-bg`, light lavender / near-black) → surface (`--color-surface`, white / dark charcoal) → elevated surface (card shadow) → modal overlay. Never flat white-on-white.
2. **Typography hierarchy:** page title (26px semibold) → section heading (18px semibold) → card heading (14px semibold) → body (14px) → meta (12px). Already defined; just enforce it consistently.
3. **Accent use:** `brand-600` (purple) for primary actions, active nav, links, positive metrics. Use it sparingly — one or two elements per viewport at most.
4. **Glass:** use only on the Login card and sidebar footer. Not on content cards.
5. **Charts:** use only where the shape of the data adds meaning beyond the number. See section 7.

### Admin experience

The admin sees institution-wide health, not individual business data. The dashboard should feel like a command centre: compact stats at the top, then one primary chart region, then a list requiring action.

- Keep the existing 12-column grid layout on the dashboard.
- Remove the hardcoded fake donut chart values. Replace the donut with a simple 3-row summary table until real data is available.
- Add an **Institution Setup Checklist** that is dynamic (driven by real API data, not hardcoded strings).
- ProgramDetail needs **tabbed navigation**: Overview | Teachers | Students | Cohorts & Invitations. Currently all sections scroll as one page.
- The consent page needs a clear per-student consent status table, not just a form.

### Teacher experience

The teacher sees their scope only. The dashboard should answer: "What do I need to do today?" — not show institution-wide data.

- The **Action Centre** must show real counts: pending business approvals (already fetched), pending reversal requests (not currently fetched on the teacher dashboard), and consent items (unclear scope).
- Remove the broken `/teacher/consent` link.
- Add a **student roster** view: a compact table of all students across assigned cohorts with columns: name, team, business status, plan status.
- BusinessDetail page should show a business's financial summary alongside its approval/suspension controls.

### Student experience

The student has one business (or is waiting for one). The dashboard is their home screen.

- Remove the Business ID display (`id.slice(-8).toUpperCase()`) — meaningless to a 10–16-year-old.
- **Status flow visualisation:** show a horizontal step indicator on the dashboard: Team Assigned → Business Registered → Approved → Operating. Each step lights up based on actual state.
- The quick-action area should be visually prominent cards (icon + label), not text buttons, since students use this on mobile.
- Financial summary on the dashboard should be a compact 2×2 grid: Revenue, COGS, Net Profit, Inventory Value — matching the full Financials page.
- RecordSale and RecordExpense should have a live running total visible at all times, not just at form submit.

---

## 7. Charts and Metrics — What Is Justified by Real Data

Only include a chart if the backend produces the data and the shape over time adds meaning.

### Admin dashboard

| Metric | Display | Backend source | Justified |
|---|---|---|---|
| Students, Teachers, Active Programs, Teams | 4 stat cards | `GET /api/admin/dashboard` | ✅ Already done |
| Registered / Approved / Pending businesses | 3-cell summary row | `GET /api/admin/dashboard` | ✅ Replace fake donut |
| Consent status (Verified / Recorded / Withdrawn) | 3-cell summary row | `GET /api/admin/dashboard` | ✅ Already done, but hardcoded |
| Business plan status breakdown | 4-cell row (Draft/Submitted/Changes/Approved) | `GET /api/admin/dashboard` plans object | ✅ |
| Enrollment over time | Line chart | ❌ No time-series endpoint exists | ❌ Not justified — keep empty state |
| Business approval donut | Donut chart | Real data exists (`approvedActiveBusinesses` / `registeredBusinesses`) | ✅ Justified with real data |

### Teacher dashboard

| Metric | Display | Backend source | Justified |
|---|---|---|---|
| Assigned programs, cohorts, students | 3 stat cards | `GET /api/cohorts` | ✅ Already done |
| Pending business approvals | Count badge | `GET /api/teacher/businesses/pending` | ✅ Already done |
| Pending reversal requests | Count badge | `GET /api/reversal-requests?status=PENDING` | ✅ Not currently fetched on dashboard — add it |
| Businesses by status across cohorts | Small bar chart | No aggregated endpoint | ❌ Not justified |

### Student dashboard

| Metric | Display | Backend source | Justified |
|---|---|---|---|
| Revenue, COGS, Net Profit, Inventory Value | 4 stat cards | `GET /api/businesses/:id/summary` | ✅ Already done |
| Gross Profit, Operating Expenses | 2 secondary cells | Same endpoint | ✅ Already done on Financials page |
| Revenue vs expenses over time | Line chart | ❌ No time-series endpoint | ❌ Not justified |
| Inventory level per product | Bar chart | Each product's `quantityOnHand` from products list | ⚠️ Only justified if the student has ≥3 products; otherwise show a table |

**Rule:** if a "chart" would have 0–1 data points, show a stat card or empty state instead. Never show a dashed chart placeholder as the primary content of a section.

---

## 8. Missing Screens and Incomplete UI States

### Confirmed missing screens (backend exists)

| Screen | Route (proposed) | Backend endpoint | Priority |
|---|---|---|---|
| Student self-registration | `/register` (unauthenticated) | `POST /api/auth/register-student` | **Critical** — the entire student onboarding flow is blocked without this |
| Admin student list | `/admin/students` | `GET /api/admin/students` | Medium |
| Admin business suspension | Surface on admin program detail or a business list | `POST /api/teacher/businesses/:id/suspend` (teacher-scoped; check admin equivalent) | Medium |
| Teacher student roster | `/teacher/students` | Derivable from cohort/team member data | Medium |

### Confirmed broken interactions

| Page | Issue | Severity |
|---|---|---|
| Teacher Dashboard | Action Centre "Guardian consent" links to `/teacher/consent` — route does not exist | High — broken link in every teacher session |
| Teacher Dashboard | Avatar hardcoded as `JT` | Low |
| Teacher Dashboard | Reversal request count not fetched — Action Centre shows no count | Medium |
| Admin Dashboard | Donut chart values hardcoded (241, 71, 312) — not from API | High — misleading data |
| Admin Dashboard | Institution setup checklist hardcoded static JSX | Medium |
| Admin Proposals | "Review" button in table links to `/admin/proposals` (self-link, no-op) | Medium — admin cannot take action from this table |
| Teacher BusinessPlans | Plan detail card renders below the full table — loses scroll context on large plan lists | Low |
| Admin Consent | Verify/withdraw forms inline in table cells at fixed 72px width — cramped on narrow viewports | Medium |
| Student BusinessPlan | `rupeesToPaise` called with `parseFloat(string)` for financial fields — works but bypasses the shared `rupeesToPaise(string)` utility (which accepts string directly in `lib/format.ts`) | Low |
| All pages | Full-page `<Spinner />` on initial load — no skeleton loaders | Low |

### Incomplete UI states confirmed in existing pages

| Page | Missing state |
|---|---|
| Student Dashboard | Business ID (`id.slice(-8).toUpperCase()`) display is meaningless. Remove it. |
| Student Dashboard | "No team assigned" empty state has no onboarding path (links only to Business Plan and Consent, not to self-registration). |
| Admin Programs | No confirmation step before Archive action (irreversible status change). |
| Admin ProgramDetail | No confirmation before teacher removal or enrollment withdrawal. |
| Teacher BusinessPlans | Plan detail panel opens below the table with no scroll-to or modal — user must scroll down manually. |
| All approval flows | Inline card expansion pattern for confirm dialogs creates visual noise. A `Modal` component would be cleaner. |

---

## 9. Student Self-Registration Flow (Invitation Acceptance)

This is the highest-priority missing screen. The complete flow is confirmed from the backend.

### How the backend works (confirmed)

1. A teacher creates an invitation at `POST /api/cohorts/:id/invitations` or admin at `POST /api/admin/programs/:id/invitations`. Both return `{ invitation, token }`.
2. The token is shown once and must be shared with the student out-of-band (the teacher copies it from the UI).
3. The student visits the app unauthenticated with the token (e.g. from a link, SMS, or printed sheet).
4. The student calls `POST /api/auth/register-student` with:
   ```
   { invitationToken: string, name: string, username: string, password: string }
   ```
5. The server validates the token, creates the user, assigns them to the cohort and team, and returns a JWT + assignment context. The student is immediately logged in.

### What the frontend needs

**New unauthenticated route:** `/register?token=<token>`

The page must:
- Accept a `token` query parameter (or allow manual token entry if no query param).
- Show: school name or program name from the invitation (requires a `GET /api/invitations/:token/preview` endpoint, or the page can proceed without a preview and show the form immediately).
- Form fields: Full name, Username (lowercase, letters/numbers/underscores, 3–64 chars per schema), Password (min 8 chars), Confirm password.
- On submit: `POST /api/auth/register-student` → store JWT → redirect to `/student`.
- Error states: expired token, already redeemed token, username taken.
- Username validation rule (from schema): `/^[a-z0-9_]+$/` — show inline guidance.

**Changes to existing pages:**
- Login page: add "Have an invitation token? Register here →" link to `/register`.
- Student Dashboard "no team assigned" empty state: add "Register with invitation token" button linking to `/register`.

**Note:** The backend does **not** have a preview endpoint (no `GET /api/invitations/:token` confirmed in routes). The registration form should proceed without a preview. If the token is invalid or expired, the `POST /api/auth/register-student` call returns an error that the form surfaces.

---

## 10. Detailed Page Findings (Second-Pass Inspection)

### 10.1 Admin Dashboard (`/admin`)

**Confirmed bugs:**
- `approvalLegend` hardcodes `{ count: 241 }`, `{ count: 71 }`, and `{ count: null }`. The correct values are `data.approvedActiveBusinesses`, `data.pendingProposals`, and `data.registeredBusinesses - data.approvedActiveBusinesses - data.pendingProposals`.
- The `DonutChart` value is hardcoded as `77` (percent). Should be `Math.round(data.approvedActiveBusinesses / data.registeredBusinesses * 100)` with a zero guard.
- `checklist` is static JSX with `"Required"` / `"Not configured"` / `"None"`. Should derive from `data.activeAcademicYear !== null`, `data.activePrograms > 0`, `data.activeEnrollments > 0`.

**Visual:** Structure is good. The 12-column main/side split is correct. No redesign required beyond data wiring and removing hardcoded values.

---

### 10.2 Admin Academic Years (`/admin/academic-years`)

**Functionality confirmed:** Create year, activate (UPCOMING only), list with counts.

**Gaps:**
- No `COMPLETED` status transition. The `statusConfig` object has COMPLETED mapped but there is no activate/complete button for ACTIVE years. The backend has `UPCOMING → ACTIVE → COMPLETED` — only UPCOMING→ACTIVE is exposed in the UI.
- No edit (rename, change dates) for existing years.
- `_count.businesses` shown in meta but this count is institution-wide, not program-specific — could be confusing without a label.

**Visual:** The 2-column list/create layout is clean. ✅ Minimal redesign needed.

---

### 10.3 Admin Programs (`/admin/programs`)

**Functionality confirmed:** Create, list, status transitions (all wired: Activate, Complete, Archive). Links to ProgramDetail.

**Gaps:**
- No confirmation step before `Archive` — this is an effectively irreversible transition.
- Status action buttons sit directly on the list row with no visual separation from the "Manage" link, making the row visually crowded when multiple action buttons appear.
- No filter by academic year or status.
- `setStatus` does not use an idempotency key despite being a state mutation.

**Visual:** The side-by-side list/create is functional. 🔶 Minor redesign: move status action buttons to a dropdown or confirmation modal.

---

### 10.4 Admin Program Detail (`/admin/programs/:id`)

**Functionality confirmed:** Teacher assignment/removal, student enrollment/withdrawal, invitation creation with cohort+team selection, program settings display.

**Gaps:**
- No confirmation before teacher removal or enrollment withdrawal.
- Invitation token shown inline in a success card — correct (shown once). But there is no copy button, unlike the teacher CohortDetail which has one. **Missing: copy-to-clipboard on invitation token.**
- The 3-column lg layout collapses poorly on medium viewports — all three sections stack at full width with no visual grouping.
- Program status transitions are not surfaced on this page — admin must go back to `/admin/programs` to change status.
- No tab structure — teacher assignments, enrollments, invitations, and settings all scroll as one page.

**Visual:** 🔶 Needs tabs (Overview/Settings | Teachers | Students | Invitations) and a copy button on the token.

---

### 10.5 Admin Proposals (`/admin/proposals`)

**Functionality confirmed:** Loads all business plans via `GET /api/business-plans`. 4-stat summary row. Full table with status, student, program, financials.

**Critical gap:** The "Review" button in the table links to `/admin/proposals` (self-referential). **Admins cannot view the content of a business plan or take any action on it.** The admin role in this page is oversight-only — reviewing is teacher-led. This matches the product intent, but the "Review" button label is misleading. It should either be removed, or changed to a "View" action that opens a read-only plan detail.

**Visual:** 🔶 Rename "Review" → "View" and wire it to a read-only plan detail (can be a modal or expanded row).

---

### 10.6 Admin Consent (`/admin/consent`)

**Functionality confirmed:** Record consent, verify with method+evidence, withdraw with reason. Stat cards for Verified/Recorded/Withdrawn totals. Full table.

**Gaps:**
- Inline action forms (Verify: Select + Input + Button; Withdraw: Input + Button) are placed inside table cells at `w-72`. On viewports under 1200px the table becomes cramped or requires horizontal scrolling.
- No filter by program or status.
- Evidence field has no label — just a placeholder "Evidence reference (required)". Adding a label would clarify.
- Both Verify and Withdraw forms are shown simultaneously for RECORDED status rows — a user could accidentally trigger the wrong action.

**Visual:** 🔶 Move Verify/Withdraw to a modal triggered from a row action button. This resolves both the width problem and the accidental action risk.

---

### 10.7 Teacher Dashboard (`/teacher`)

**Confirmed bugs (not new but now fully verified):**
- Action Centre item "Guardian consent" links to `/teacher/consent` — this route does not exist in `App.tsx`.
- Avatar `div` shows hardcoded `JT` initials regardless of logged-in user.
- Reversal request count is not fetched — the Action Centre shows "Review" with no count badge.

**Additional findings from full read:**
- The dashboard fetches `GET /api/cohorts` and `GET /api/teacher/businesses/pending` — correct.
- The "My programs" and "Cohorts & teams" bottom cards are always empty-stated because the data needed to populate them (programs list, cohort cards) is not fetched on this page. The programs are fetched on `/teacher/programs`, not on the dashboard.

**Visual:** 🔶 Fix the three confirmed bugs. Consider fetching program count on the dashboard for the stat card (it currently uses `cohorts.length` as a proxy for programs, which is incorrect — a teacher with 2 cohorts across 1 program would see "2 Assigned Programs").

---

### 10.8 Teacher Business Plans (`/teacher/business-plans`)

**Functionality confirmed:** Load all plans via `GET /api/business-plans`. Table. Approve / Request Changes / Reject with feedback. All three decisions wired to `POST /api/business-plans/:id/review`.

**Gaps:**
- Clicking "Review" on a row opens a detail panel **appended below the entire table**. On a table with 20+ rows this requires the user to scroll far down to see the panel they just opened. The panel should be a modal or positioned above the table.
- The "Reject" and "Request changes" decisions don't enforce feedback as required (the UI shows the textarea but doesn't validate before the API call — the API may reject with a 400 if feedback is missing, but the UI has no client-side guard).
- The `selected` state is not cleared when the page reloads after a decision — the detail panel briefly shows the previous plan during the reload. Minor but visible.

**Visual:** 🔶 Move plan detail to a modal. Add client-side feedback validation for reject/request-changes.

---

### 10.9 Teacher Business Detail (`/teacher/businesses/:id`)

**Functionality confirmed:** 6-tab view fully wired. Suspension flow with reason, idempotency key, confirmation. Status event history. Audit log tab.

**Notable implementation detail:** The tab navigation is hand-coded as `<button>` elements with `border-b-2` styling — the same pattern that should be extracted into the shared `Tabs` component.

**Gaps:**
- `GET /api/businesses/:id` is the endpoint used. The page navigates here from `/teacher/cohorts/:id` or from `/teacher/approvals` (Approvals page doesn't have a "View business" link — it only has approve/reject). There is no general business list for teachers to browse to this page.
- The Audit tab renders `JSON.stringify(log.metadata)` raw — unreadable for most users.
- The "Transactions" tab pagination triggers a `setTabLoading(true)` on page change but the whole tab re-renders, losing the user's scroll position.

**Visual:** ✅ Well-structured. Minor improvement: format audit metadata as a readable key/value list rather than raw JSON.

---

### 10.10 Student Business Plan (`/student/business-plan`)

**Functionality confirmed:** 12-field form + 4 financial fields. Program selector. DRAFT and CHANGES_REQUESTED states are editable. SUBMITTED/APPROVED/REJECTED states show read-only view with feedback. Submit and save-draft are separate actions.

**Gaps:**
- When status is APPROVED, the read-only view has no visual indication that the student should now register a business. There is no link to `/student/register-business` from the APPROVED state.
- Financial field labels ("Investment", "Selling price", "Estimated costs", "Expected revenue") do not explain their purpose. Students aged 10–16 may not understand what "estimated cost" means vs "investment".
- The `save()` function always calls `POST /api/business-plans` (create), not a `PATCH` or `PUT` on the existing plan. This means saving a draft re-creates the plan rather than updating it. This may be a backend design decision (upsert by programId+studentId) but should be verified — if the backend creates a duplicate on a second save, this is a bug.

**Visual:** 🔶 Add a "Register your business →" CTA when status is APPROVED. Add helper text to financial fields.

---

### 10.11 `BusinessSelector` component

**Confirmed:** Renders only when `businesses.length > 1`. It is a `<Card>` with a `<Select>` dropdown. This means it is completely invisible for students with exactly one business — which is the normal case. The component adds card-level padding that creates vertical rhythm disruption on pages where it doesn't render (the spacing jumps).

**Visual:** 🔶 The component should render as a compact inline context indicator (business name + status badge) even when there is only one business, rather than hiding entirely. This gives students consistent confirmation of which business they are viewing.

---

## 11. Implementation Order

The redesign should be incremental. Each step leaves the app in a working state.

**Step 1 — Fix confirmed bugs (no visual work required)**
- Remove hardcoded fake data from Admin Dashboard (donut values and checklist).
- Fix broken `/teacher/consent` link — remove or replace with a valid route.
- Fix teacher dashboard hardcoded `JT` avatar initials — use `useAuth()`.
- Fix mobile drawer transform animation.
- Add copy-to-clipboard button on Admin ProgramDetail invitation token.
- Rename Admin Proposals "Review" button to "View" (or remove until a plan detail is wired).

**Step 2 — Build the missing critical screen**
- Student self-registration page at `/register` (unauthenticated). This unblocks the entire student onboarding flow. See §9 for the exact API contract and form requirements.

**Step 3 — Token and dark mode (index.css only)**
Add `[data-theme="dark"]` token overrides. Add `ThemeToggle` component. No page changes.

**Step 4 — Design system additions (ui.tsx)**
Add `Modal`, `Tabs`/`TabPanel`, `Skeleton`, `AlertBanner`, `StatusBadge`, `ActionMenu`. Extend `Tooltip`. Fix `StatCard` icon alignment. Fix `Table` default thead. These are additive; existing pages continue to work.

**Step 5 — Layout upgrade**
Tokenise sidebar hex values. Add `TopBar` component (breadcrumb, theme toggle, user avatar). Wire ThemeToggle.

**Step 6 — Page-by-page redesign (high-impact first)**
Order: Student Dashboard (remove Business ID, improve quick actions) → BusinessPlan (add APPROVED CTA + financial field hints) → RecordSale / RecordExpense (mobile-primary) → Teacher Dashboard (fix counts, teacher roster) → Teacher BusinessPlans (move detail to Modal) → Admin Dashboard (data-driven) → Admin ProgramDetail (tabs + copy button) → Admin Consent (move actions to Modal) → remaining admin pages.

**Step 7 — BusinessSelector improvement**
Change from hidden-when-one to always-visible context indicator showing current business name + status badge.

**Step 8 — Medium-priority missing screens**
Admin student list, teacher student roster.

---

## 12. Constraints

- Do not add Recharts or any chart library. The existing `DonutChart` in `Admin/Dashboard.tsx` is a pure SVG component — extend this pattern for any additional charts. Keep them simple: donut, horizontal bar, single-line sparkline.
- Do not change API contracts, response shapes, or add new API calls beyond what section 7 identifies as justified.
- The `BusinessSelector` component (`apps/web/src/components/BusinessSelector.tsx`) is shared across all student pages. Any redesign of that component affects every student page.
- Financial values must continue to flow through `formatPaise()` from `lib/format.ts`. Never render raw paise numbers.
- The `generateIdempotencyKey()` call pattern on write forms must be preserved. Do not simplify it away.
- Mobile is a first-class concern for the student experience (students record sales at events). Admin and teacher experiences are primarily desktop.
