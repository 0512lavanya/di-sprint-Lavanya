# Business Impact — Full Calculations & Assumptions

## 1. Billing time reduction

| | Hours/month | Basis |
|---|---:|---|
| Before | 16 | Official baseline: 2 working days × 8 h |
| After | 0.5 | **Estimated target**: ~30 min to review/approve generated bills — NOT yet measured in production |
| Saved | 15.5 | 16 − 0.5 |
| Reduction | 96.875% | 15.5 / 16 |
| Annual | 186 h | 15.5 × 12 |

Labour value (editable assumption, default ₹150/h):
- Monthly: 15.5 × 150 = **₹2,325**
- Annual: 2,325 × 12 = **₹27,900**

> ⚠️ These are **potential** savings under stated assumptions — not realized financial savings.

## 2. Billing accuracy

Baseline: ~12 disputes/month, mostly charges for paused days. DairyFlow removes the mechanism (self-service pauses → paused delivery rows → structurally unbillable). We do **not** claim disputes → 0 without pilot evidence.

## 3. Eight-household full-month simulation (Dec 2026, ₹56/L, all eligible days delivered)

| Household | Qty | Pause days | Chargeable days | Correct bill | Naive bill (no pause logic) |
|---|---:|---:|---:|---:|---:|
| Sharma | 1 | 0 | 31 | ₹1,736 | ₹1,736 |
| Rao | 0.5 | 0 | 31 | ₹868 | ₹868 |
| Iyer | 2 | 0 | 31 | ₹3,472 | ₹3,472 |
| Khan | 1 | 5 | 26 | ₹1,456 | ₹1,736 |
| Gowda | 1.5 | 0 | 31 | ₹2,604 | ₹2,604 |
| Thomas | 0.5 | 0 | 31 | ₹868 | ₹868 |
| Bhat | 1 | 0 | 31 | ₹1,736 | ₹1,736 |
| Reddy | 2 | 3 | 28 | ₹3,136 | ₹3,472 |
| **Total** | | | | **₹15,876** | **₹16,492** |

**Incorrect charges prevented: ₹616** — Khan 5×1×56=₹280 + Reddy 3×2×56=₹336.
**Paused litres excluded: 11 L.**

> This ₹616 is a **billing-accuracy benefit** (charges customers should never have paid), not additional dairy revenue. Simulation assumes full-month delivery; the app shows actual elapsed-day running bills separately.

## 4. Benchmark

The Business Impact page includes a runnable benchmark: bills computed for **180 synthetic households × 31 days** in-browser, reporting records processed, execution time (ms), environment, and date. It measures **software execution time only** — not human review time. See the app for the latest measured value.
