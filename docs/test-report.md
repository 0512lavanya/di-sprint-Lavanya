# Test Report — DairyFlow

**Run:** `npm test` (Vitest + React Testing Library, jsdom)
**Result:** 3 test files, **29 tests — all passing** (verified 2026-12-13)
**Also verified:** `npm run lint` clean · `npm run typecheck` clean · `npm run build` succeeds

## Coverage vs mandatory scenarios

| # | Scenario | Test(s) | Status |
|---|---|---|---|
| 1 | Full-month billing | `charges a full month correctly` (₹1,736) | ✅ |
| 2 | 0.5-litre subscription | `handles 0.5-litre subscription` (₹868) | ✅ |
| 3 | 1.5-litre subscription | `handles 1.5-litre subscription` (₹2,604) | ✅ |
| 4 | Khan 5-day pause | `Khan's 5-day pause` (26 days, ₹1,456) | ✅ |
| 5 | Reddy 3-day pause | `Reddy's 3-day pause` (28 days, ₹3,136) | ✅ |
| 6 | No charge for missed | `does not charge missed, pending or future` | ✅ |
| 7 | No charge for pending | same | ✅ |
| 8 | No charge for future | same + projection tests | ✅ |
| 9 | Duplicate delivery prevention | `markDelivery is idempotent` + deterministic IDs | ✅ |
| 10 | Duplicate invoice prevention | `generateMonthInvoices twice` + `generateInvoice is idempotent` | ✅ |
| 11 | Pause date validation | `rejects start after end`, `rejects past start dates` | ✅ |
| 12 | Overlapping pause handling | `rejects overlapping`, `allows adjacent` | ✅ |
| 13 | Pause & resume workflow | store E2E test | ✅ |
| 14 | Cross-month pause | `handles pause crossing month boundary` | ✅ |
| 15 | Feb & leap year | `handles leap year February` (29 days) | ✅ |
| 16 | Historical qty/price preservation | `uses the per-delivery recorded unit price` | ✅ |
| 17 | Owner dashboard totals | `computeAllBills aggregates` + dashboard render test | ✅ |
| 18 | Customer running bill | `computeHouseholdBill` tests + dashboard render | ✅ |
| 19 | Customer data isolation | enforced by design (session householdId); RLS policies in `supabase/` for auth mode | ⚠️ partial — demo mode has no auth backend |
| 20 | Mobile delivery workflow | DeliveryDashboard render test + paused-delivery guard test | ✅ |

## Official totals asserted

- Full-month projection total: **₹15,876** ✅
- Naive total without pause logic: **₹16,492** ✅
- Prevented incorrect charges: **₹616** ✅

## E2E scenario (pause → staff → owner → bill → resume)

Covered by `store workflows` test: schedule pause → delivery flips to `paused` → `markDelivery` rejected → bill excludes paused days → resume cancels pause → delivery returns to `pending`.

## Known gaps

- Playwright E2E not included (time); critical flows covered by store-level tests + render smoke tests.
- Customer isolation test is design-level in demo mode (single-household session); real enforcement requires the Supabase RLS path.
