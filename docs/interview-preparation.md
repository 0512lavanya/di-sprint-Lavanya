# DairyFlow — Architecture & Interview Preparation

## 1. Beginner-friendly explanation (say this in the interview)

> "DairyFlow is a React web app. There is **one shared dataset** — a store — and three dashboards (owner, customer, delivery staff) that all read from and write to it. So when a customer schedules a pause, the store updates the pause record, flips the affected delivery rows to `paused`, and the billing engine automatically excludes them. That's why everything stays in sync.
>
> The important files are: `src/lib/billing.ts` (the billing math), `src/lib/pause.ts` (pause rules), `src/services/store.ts` (all actions + persistence), and the pages under `src/pages/`."

## 2. Frontend

- **React 18 + TypeScript strict** — type safety catches bugs at compile time.
- **Vite** — fast dev server and optimized production build.
- **Tailwind CSS** — utility-first styling; emerald `brand` palette, cream backgrounds.
- **React Router** — `/`, `/owner`, `/customer`, `/delivery`, `/impact`. A `RequireRole` wrapper redirects unauthenticated demo sessions home.
- **Recharts** — delivery-status area chart and subscription pie on the owner analytics tab.
- **Lucide React** — consistent icons.
- **UI primitives** in `src/components/ui.tsx`: `Card`, `Stat`, `Button`, `Badge`, `Input`, `Select`, `Modal`, `Toast`, `EmptyState` — accessible (labels, focus rings, `aria-*`).

## 3. Backend / data layer

Demo mode uses `src/services/store.ts`: a typed `Database` object persisted to `localStorage`, exposed via `useSyncExternalStore` so every component re-renders on change. All mutations go through store methods that validate, update state, write an audit log, and persist. The same store could be swapped for a Supabase client — the schema and RLS are already written in `supabase/`.

## 4. Database tables (Supabase schema)

| Table | Purpose | Key constraints |
|---|---|---|
| `profiles` | user id, name, role | FK → auth.users |
| `households` | name, address, daily_quantity, status | `daily_quantity > 0` |
| `pause_requests` | household, start/end date, status | `start_date <= end_date` |
| `deliveries` | per household per day: qty, price snapshot, status | `unique(household_id, delivery_date)` |
| `invoices` | monthly bill per household | `unique(household_id, billing_month)` |
| `settings` | milk price, currency, timezone | singleton row |
| `audit_logs` | who did what, when | append-only |

RLS: owner → everything; customer → own household only; staff → read + update deliveries.

## 5. The billing algorithm (`src/lib/billing.ts`)

```
for each delivery in the month:
  if status == 'delivered':  charge += delivered_quantity × unit_price   (in paise)
  paused/missed/pending:    never charged
total = paise / 100  →  ₹ with 2 decimals
```

- **Paise-precise:** money is integer paise (`Math.round(rupees*100)`), so 0.5L × ₹56 never drifts.
- **Historical safety:** each delivery stores `unit_price` and `delivered_quantity` at mark-time — changing the milk price or subscription never rewrites old bills.
- **Idempotent invoices:** `generateInvoice` looks up `(household, month)` first; "refresh" recomputes totals in place instead of inserting duplicates.
- **Projections:** `projectFullMonthBill` computes "if every eligible day were delivered" for planning/analytics — clearly separate from actual bills.

## 6. Pause & resume logic (`src/lib/pause.ts` + store)

- Validation: `start <= end`, start not in past, **no overlap** with existing scheduled/active pauses (we reject overlaps rather than silently merge — simple and predictable).
- When a pause is created, `refreshPausedDeliveries` flips `pending` → `paused` for covered future dates; cancelling flips them back.
- "Resume" cancels all upcoming pauses but **keeps history** (status `cancelled`, not deleted).
- Dates are `yyyy-mm-dd` strings; comparisons are lexicographic — no timezone bugs. `todayKolkata()` uses UTC+5:30.

## 7. Authentication & roles

Demo mode: role selection on the landing page stored in `localStorage` (`dairyflow-role`). Routes are guarded by `RequireRole`. In authenticated mode (Supabase), the same `role` concept lives in `profiles.role` and RLS enforces isolation — a customer can only read rows for `households.user_id = auth.uid()`.

## 8. Deployment

Vite build → static `dist/` → Vercel/Netlify free tier. Supabase optional for real auth/DB. See `docs/deployment-guide.md`.

## 9. Tests

Vitest + React Testing Library: 29 tests across billing math, pause rules, store workflows (pause→block→unbilled→resume), idempotency, and UI smoke tests. Run `npm test`.

## 10. Business impact

See `docs/business-impact.md` — 16h → 0.5h target (96.9%, 186h/yr), ₹2,325/mo labour value @ ₹150/hr assumption, ₹616 prevented wrong charges in the 8-household sim, honest "estimate/simulated" labels throughout.

---

## 25+ likely interview questions & answers

**Q1. Walk me through what happens when a customer schedules a pause.**
A: `store.schedulePause` validates dates (no past, no overlap) → inserts a `pause_requests` row → `refreshPausedDeliveries` flips matching `pending` deliveries to `paused` → billing engine counts them as `pausedDays` and never charges → audit log written → all dashboards re-render via `useSyncExternalStore`.

**Q2. How do you prevent double-billing?**
A: Two layers: `unique(household_id, delivery_date)` on deliveries and `unique(household_id, billing_month)` on invoices (SQL), plus `generateInvoice` checks for an existing invoice before inserting — repeated clicks return the existing one.

**Q3. Why store unit_price on each delivery?**
A: So a price change (₹56 → ₹60) never rewrites history. Old deliveries keep ₹56, new ones get ₹60 — bills stay correct.

**Q4. How are paused days excluded from the bill?**
A: Billing only sums deliveries with `status='delivered'`. Paused deliveries have `delivered_quantity=0` and status `paused`, so they contribute nothing — structurally impossible to charge.

**Q5. What if a pause overlaps an existing one?**
A: `validatePauseRequest` rejects it with a clear error. We chose reject-over-merge for predictability.

**Q6. Can staff mark a paused delivery as delivered?**
A: No — `markDelivery` returns an error for `paused` rows. The UI also hides the buttons and shows "do not deliver".

**Q7. How do you handle fractional litres like 0.5?**
A: Quantities are `number` litres; money is integer paise. 0.5 × 56 = ₹28 exactly — tested.

**Q8. Leap year / month lengths?**
A: `daysInMonth` uses `new Date(y, m, 0)`; tested Feb 2024 = 29 days, Feb 2026 = 28.

**Q9. Cross-month pause?**
A: `pausedDatesForHousehold` clips the pause to each month's range; tested Nov 28–Dec 2 gives 3 paused days in Nov, 2 in Dec.

**Q10. Timezone handling?**
A: All business dates are `yyyy-mm-dd` strings compared lexicographically; `todayKolkata()` computes Asia/Kolkata date explicitly. No `Date` arithmetic on business dates.

**Q11. How does the customer running bill differ from the final invoice?**
A: Running bill = sum of `delivered` deliveries so far this month (live). Invoice = same computation snapshotted by the owner via "Generate bills". Pending days aren't in either until delivered.

**Q12. What happens if the owner changes a household's quantity mid-month?**
A: `updateHousehold` changes future scheduled quantities; already-materialized deliveries keep their snapshot (`scheduledQuantity`/`deliveredQuantity`), so past bills don't change.

**Q13. Is demo mode "real" multi-user?**
A: No — it's honestly labelled persistent local demo (localStorage). The Supabase schema with RLS is provided for a real backend; the store is the single swap point.

**Q14. Why localStorage and not a backend?**
A: Deadline + no Supabase credentials; brief explicitly allows a labelled local demo fallback. Data layer is isolated for easy swap.

**Q15. How do you stop duplicate delivery rows?**
A: Delivery IDs are deterministic (`householdId-date`); `ensureMonthDeliveries` skips existing IDs; SQL has the unique constraint too.

**Q16. What does "missed" mean for billing?**
A: Staff marked it not-delivered → `delivered_quantity=0`, status `missed` → never billed. Customer isn't charged for the dairy's failure.

**Q17. Show me the ₹616 calculation.**
A: Khan paused 5 days × 1L × ₹56 = ₹280; Reddy 3 days × 2L × ₹56 = ₹336; total ₹616 of charges prevented. 11 paused litres excluded. Naive total ₹16,492 vs correct ₹15,876.

**Q18. Is ₹616 revenue?**
A: No — it's a billing-accuracy benefit: money customers shouldn't have paid. We say so explicitly.

**Q19. How do you know billing time really drops to 30 min?**
A: We don't claim it — it's labelled an estimated target until a pilot validates it. What we can show: billing is one click and benchmarked at milliseconds for 180 households.

**Q20. How does RLS protect customer data?**
A: Policies scope every table: customers only see rows where `households.user_id = auth.uid()`; staff can update deliveries but not invoices; only owner manages households/invoices.

**Q21. What are the indexes for?**
A: `deliveries(delivery_date)`, `(household_id)`, `(status)`; `invoices(billing_month)`; `pause_requests(start,end)` — the queries dashboards run daily.

**Q22. Why enums + check constraints?**
A: Status values are fixed sets; checks enforce `quantity >= 0`, `price >= 0`, `start <= end` — the database itself rejects bad data.

**Q23. How would you add WhatsApp notifications?**
A: A Supabase Edge Function / scheduled job listening on `pause_requests` inserts → WhatsApp Business API. Out of scope per brief (no paid APIs).

**Q24. How do you reset the demo?**
A: `store.resetDemo()` reseeds; or clear site data. Documented.

**Q25. Accessibility considerations?**
A: Labels on inputs, `aria-label` on icon buttons, focus rings, keyboard-navigable modals/tabs, large touch targets (52px) on the staff app, color + text status (not color alone).

**Q26. What would you improve with more time?**
A: Real Supabase wiring, offline PWA for staff, SMS/WhatsApp notifications, route optimization, pilot metrics.

**Q27. How is the audit log used?**
A: Every mutation (pause, delivery mark, household edit, billing run) writes actor/action/entity/timestamp — accountability for disputes.

**Q28. Why React over plain HTML?**
A: Shared state across three UIs, reusable components, ecosystem (router, charts), industry-standard for internships.

**Q29. Biggest technical risk?**
A: Demo-mode localStorage is single-browser — acceptable for demo, documented; production path is the provided Supabase backend.

**Q30. How do tests prove correctness?**
A: The official expected totals (₹15,876 / ₹16,492 / ₹616) are asserted directly; edge cases (leap year, cross-month, overlap, idempotency) each have a test.

---

## Live-change exercises (demo round)

| # | Exercise | Where | Change | Verify |
|---|---|---|---|---|
| 1 | Milk price ₹56 → ₹60 | Owner → code: `src/services/store.ts` seed `DEFAULT_PRICE` + settings, or Billing tab price | New deliveries snapshot ₹60; old deliveries keep ₹56 | Owner billing shows new totals for future dates |
| 2 | Add household | Owner → Households → "Add household" | Fill form (name, address, qty) | Appears in list; deliveries materialize |
| 3 | Change daily qty | Owner → edit household → dailyQuantity | Save | Future scheduled qty updates; past bills unchanged |
| 4 | Add delivery status filter | `src/pages/OwnerDashboard.tsx` deliveries tab | Extend `dStatusFilter` options | Filter dropdown shows new option |
| 5 | Modify a metric | `OwnerDashboard.tsx` overview `Stat`s | Change label/value expression | Card updates |
| 6 | New billing rule | `src/lib/billing.ts` `computeHouseholdBill` | e.g. cap chargeable days | Unit test still passes/fails accordingly; add test |
| 7 | Change theme | `tailwind.config.js` `brand` colors | Swap hex values | Whole app recolors |
| 8 | Add a test | `tests/billing.test.ts` | New `it(...)` | `npm test` |
