# DairyFlow Architecture

## Components

```
┌─────────────────────────────────────────────────┐
│ React SPA (Vite + TS + Tailwind)                │
│                                                 │
│  LandingPage ──► OwnerDashboard (5 tabs)         │
│               ──► CustomerDashboard              │
│               ──► DeliveryDashboard (mobile)     │
│               ──► BusinessImpact                 │
│                                                 │
│  lib/session.ts   role guard (localStorage)     │
│  services/store.ts  single source of truth      │
│  lib/billing.ts     pure billing engine         │
│  lib/pause.ts       pause rules & delivery calc │
│  lib/dates.ts       Kolkata-safe date utils     │
└─────────────────────────────────────────────────┘
         │ persists to localStorage (demo mode)
         ▼
   Optional: Supabase (schema + RLS in supabase/)
```

## Data flow

1. Every dashboard calls `useDatabase()` → `useSyncExternalStore(store.subscribe, store.getState)`.
2. Actions (`schedulePause`, `markDelivery`, `generateMonthInvoices`, …) mutate `db`, persist, and notify listeners — all dashboards re-render consistently.
3. Billing is **derived**, not stored: `computeHouseholdBill(household, deliveries, month)` recomputes from delivery rows each render. Invoices are snapshots created on demand and deduplicated by `(household, month)`.

## Key decisions

- **String dates (`yyyy-mm-dd`)** for all business dates → lexicographic compare, zero timezone bugs.
- **Integer paise** for money → no float drift.
- **Status snapshots on deliveries** (`scheduledQuantity`, `deliveredQuantity`, `unitPrice`) → historical bills immutable.
- **Reject overlapping pauses** rather than auto-merge → predictable, explainable rule.
- **Terminal states** (`delivered`/`missed`) protected; owner has a confirmed `correctDeliveryStatus` override with audit.
- **Audit log** on every mutation for accountability.

## Demo vs production

`store.ts` is the only persistence layer. Swapping `load/persist/set` for Supabase calls (tables already designed with RLS) converts demo mode to a real multi-user backend without touching UI or billing logic.
