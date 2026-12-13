import { describe, it, expect, beforeEach } from 'vitest'
import {
  computeHouseholdBill,
  computeAllBills,
  generateInvoice,
  projectFullMonthBill,
  deliverySummaryForDate,
} from '../src/lib/billing'
import { validatePauseRequest, pauseCoversDate, pausedDatesForHousehold } from '../src/lib/pause'
import { monthRange, daysInMonth, isLeapYear, formatINR } from '../src/lib/dates'
import type { Delivery, Household, PauseRequest, Invoice } from '../src/types'

const PRICE = 56

function hh(id: string, qty: number): Household {
  return {
    id, name: id, userId: null, address: '', dailyQuantity: qty,
    subscriptionStatus: 'active', createdAt: '', updatedAt: '',
  }
}

function del(householdId: string, date: string, qty: number, status: Delivery['status'], price = PRICE): Delivery {
  return {
    id: `${householdId}-${date}`, householdId, deliveryDate: date,
    scheduledQuantity: qty, deliveredQuantity: status === 'delivered' ? qty : 0,
    unitPrice: price, status, deliveredAt: null, markedBy: null, createdAt: '',
  }
}

function pause(householdId: string, start: string, end: string): PauseRequest {
  return { id: `p-${householdId}-${start}`, householdId, startDate: start, endDate: end, status: 'scheduled', createdAt: '', updatedAt: '' }
}

// ---------------------------------------------------------------- billing

describe('billing engine', () => {
  it('charges a full month correctly (1L x 31 days x ₹56 = ₹1736)', () => {
    const h = hh('sharma', 1)
    const deliveries = Array.from({ length: 31 }, (_, i) =>
      del('sharma', `2026-12-${String(i + 1).padStart(2, '0')}`, 1, 'delivered'),
    )
    const bill = computeHouseholdBill(h, deliveries, '2026-12')
    expect(bill.chargeableDays).toBe(31)
    expect(bill.pausedDays).toBe(0)
    expect(bill.totalDeliveredLitres).toBe(31)
    expect(bill.totalAmount).toBe(1736)
  })

  it('handles 0.5-litre subscription (₹868 full month)', () => {
    const h = hh('rao', 0.5)
    const deliveries = Array.from({ length: 31 }, (_, i) =>
      del('rao', `2026-12-${String(i + 1).padStart(2, '0')}`, 0.5, 'delivered'),
    )
    expect(computeHouseholdBill(h, deliveries, '2026-12').totalAmount).toBe(868)
  })

  it('handles 1.5-litre subscription (₹2604 full month)', () => {
    const h = hh('gowda', 1.5)
    const deliveries = Array.from({ length: 31 }, (_, i) =>
      del('gowda', `2026-12-${String(i + 1).padStart(2, '0')}`, 1.5, 'delivered'),
    )
    expect(computeHouseholdBill(h, deliveries, '2026-12').totalAmount).toBe(2604)
  })

  it("Khan's 5-day pause → 26 chargeable days = ₹1456", () => {
    const h = hh('khan', 1)
    const pauses = [pause('khan', '2026-12-05', '2026-12-09')]
    const proj = projectFullMonthBill(h, pauses, '2026-12', PRICE)
    expect(proj.chargeableDays).toBe(26)
    expect(proj.pausedDays).toBe(5)
    expect(proj.totalAmount).toBe(1456)
  })

  it("Reddy's 3-day pause → 28 chargeable days = ₹3136", () => {
    const h = hh('reddy', 2)
    const pauses = [pause('reddy', '2026-12-20', '2026-12-22')]
    const proj = projectFullMonthBill(h, pauses, '2026-12', PRICE)
    expect(proj.chargeableDays).toBe(28)
    expect(proj.pausedDays).toBe(3)
    expect(proj.totalAmount).toBe(3136)
  })

  it('full-month projection totals match official expectations (₹15,876)', () => {
    const households = [
      hh('sharma', 1), hh('rao', 0.5), hh('iyer', 2), hh('khan', 1),
      hh('gowda', 1.5), hh('thomas', 0.5), hh('bhat', 1), hh('reddy', 2),
    ]
    const pauses = [
      pause('khan', '2026-12-05', '2026-12-09'),
      pause('reddy', '2026-12-20', '2026-12-22'),
    ]
    const total = households.reduce(
      (s, h) => s + projectFullMonthBill(h, pauses, '2026-12', PRICE).totalAmount, 0,
    )
    expect(total).toBe(15876)
    // without pause logic
    const naive = households.reduce((s, h) => s + 31 * h.dailyQuantity * PRICE, 0)
    expect(naive).toBe(16492)
    expect(naive - total).toBe(616)
  })

  it('does not charge missed, pending or future deliveries', () => {
    const h = hh('x', 1)
    const deliveries = [
      del('x', '2026-12-01', 1, 'delivered'),
      del('x', '2026-12-02', 1, 'missed'),
      del('x', '2026-12-03', 1, 'pending'),
      del('x', '2026-12-04', 1, 'paused'),
    ]
    const bill = computeHouseholdBill(h, deliveries, '2026-12')
    expect(bill.totalAmount).toBe(56)
    expect(bill.chargeableDays).toBe(1)
    expect(bill.missedDays).toBe(1)
    expect(bill.pausedDays).toBe(1)
    expect(bill.pendingDays).toBe(1)
  })

  it('uses the per-delivery recorded unit price (historical price preservation)', () => {
    const h = hh('x', 1)
    const deliveries = [
      del('x', '2026-12-01', 1, 'delivered', 50), // old price
      del('x', '2026-12-02', 1, 'delivered', 60), // new price
    ]
    const bill = computeHouseholdBill(h, deliveries, '2026-12')
    expect(bill.totalAmount).toBe(110)
  })

  it('handles leap year February (2024-02 has 29 days)', () => {
    expect(daysInMonth(2024, 2)).toBe(29)
    expect(isLeapYear(2024)).toBe(true)
    expect(isLeapYear(2026)).toBe(false)
    const h = hh('x', 1)
    const deliveries = Array.from({ length: 29 }, (_, i) =>
      del('x', `2024-02-${String(i + 1).padStart(2, '0')}`, 1, 'delivered'),
    )
    expect(computeHouseholdBill(h, deliveries, '2024-02').totalAmount).toBe(29 * 56)
  })

  it('handles pause crossing month boundary (projection)', () => {
    const h = hh('x', 1)
    const pauses = [pause('x', '2026-11-28', '2026-12-02')]
    const nov = projectFullMonthBill(h, pauses, '2026-11', PRICE)
    const dec = projectFullMonthBill(h, pauses, '2026-12', PRICE)
    expect(nov.pausedDays).toBe(3) // Nov 28,29,30
    expect(dec.pausedDays).toBe(2) // Dec 1,2
    expect(nov.chargeableDays).toBe(27)
    expect(dec.chargeableDays).toBe(29)
  })

  it('generateInvoice is idempotent — no duplicates, refresh recomputes', () => {
    const h = hh('x', 1)
    const deliveries = [del('x', '2026-12-01', 1, 'delivered')]
    const bill = computeHouseholdBill(h, deliveries, '2026-12')
    const invoices: Invoice[] = []
    const r1 = generateInvoice(invoices, bill)
    expect(r1.created).toBe(true)
    const r2 = generateInvoice([...invoices, r1.invoice], bill)
    expect(r2.created).toBe(false)
    expect(r2.invoice.id).toBe(r1.invoice.id)
    // refresh with more deliveries changes totals but keeps one invoice
    const deliveries2 = [...deliveries, del('x', '2026-12-02', 1, 'delivered')]
    const bill2 = computeHouseholdBill(h, deliveries2, '2026-12')
    const r3 = generateInvoice([r1.invoice], bill2, true)
    expect(r3.invoice.totalAmount).toBe(112)
    expect(r3.invoice.id).toBe(r1.invoice.id)
  })

  it('money math is paise-precise (0.1-style fractions do not drift)', () => {
    const h = hh('x', 0.5)
    const deliveries = Array.from({ length: 10 }, (_, i) =>
      del('x', `2026-12-${String(i + 1).padStart(2, '0')}`, 0.5, 'delivered'),
    )
    const bill = computeHouseholdBill(h, deliveries, '2026-12')
    expect(bill.totalAmount).toBe(280) // 5L * 56
    expect(Number.isInteger(Math.round(bill.totalAmount * 100))).toBe(true)
  })
})

// ---------------------------------------------------------------- pause

describe('pause validation', () => {
  const today = '2026-12-13'

  it('rejects start after end', () => {
    const r = validatePauseRequest('h1', '2026-12-20', '2026-12-15', [], today)
    expect(r.valid).toBe(false)
  })

  it('rejects past start dates', () => {
    const r = validatePauseRequest('h1', '2026-12-01', '2026-12-05', [], today)
    expect(r.valid).toBe(false)
  })

  it('rejects overlapping pauses for same household', () => {
    const existing = [pause('h1', '2026-12-20', '2026-12-25')]
    const r = validatePauseRequest('h1', '2026-12-24', '2026-12-30', existing, today)
    expect(r.valid).toBe(false)
  })

  it('allows non-overlapping adjacent pauses', () => {
    const existing = [pause('h1', '2026-12-20', '2026-12-25')]
    const r = validatePauseRequest('h1', '2026-12-26', '2026-12-30', existing, today)
    expect(r.valid).toBe(true)
  })

  it('pausedDatesForHousehold clips to month range', () => {
    const pauses = [pause('h1', '2026-11-28', '2026-12-02')]
    const dates = pausedDatesForHousehold('h1', pauses, '2026-12-01', '2026-12-31')
    expect(dates).toEqual(['2026-12-01', '2026-12-02'])
  })

  it('pauseCoversDate respects status', () => {
    const p = { ...pause('h1', '2026-12-20', '2026-12-22'), status: 'cancelled' as const }
    expect(pauseCoversDate(p, '2026-12-21')).toBe(false)
  })
})

// ---------------------------------------------------------------- dates/format

describe('date & format helpers', () => {
  it('monthRange returns correct bounds', () => {
    expect(monthRange('2026-12')).toEqual({ start: '2026-12-01', end: '2026-12-31' })
    expect(monthRange('2024-02')).toEqual({ start: '2024-02-01', end: '2024-02-29' })
  })

  it('formatINR uses Indian grouping', () => {
    expect(formatINR(15876)).toBe('₹15,876.00')
    expect(formatINR(123456.78)).toBe('₹1,23,456.78')
    expect(formatINR(868)).toBe('₹868.00')
  })
})

// ---------------------------------------------------------------- store E2E-ish

describe('store workflows (demo mode)', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('customer pause → staff sees paused → cannot mark delivered → not billed → resume', async () => {
    const { store } = await import('../src/services/store')
    store.resetDemo()

    // schedule a pause Dec 26-28 for Sharma
    const r = store.schedulePause('hh-1', '2026-12-26', '2026-12-28', 'test', 'customer:hh-1')
    expect(r.ok).toBe(true)

    // delivery on 2026-12-26 should now be paused
    const d = store.getState().deliveries.find((x) => x.householdId === 'hh-1' && x.deliveryDate === '2026-12-26')
    expect(d?.status).toBe('paused')

    // staff cannot mark it delivered
    const mark = store.markDelivery(d!.id, 'delivered', 'staff')
    expect(mark.ok).toBe(false)

    // not billed: generate December bill for Sharma — paused days excluded
    store.generateMonthInvoices('2026-12', 'owner')
    const bill = computeHouseholdBill(
      store.getState().households.find((h) => h.id === 'hh-1')!,
      store.getState().deliveries,
      '2026-12',
    )
    expect(bill.pausedDays).toBeGreaterThanOrEqual(3)

    // resume cancels upcoming pauses
    store.resumeHousehold('hh-1', 'customer:hh-1')
    const after = store.getState()
    expect(after.pauseRequests.find((p) => p.startDate === '2026-12-26')?.status).toBe('cancelled')
    const d2 = after.deliveries.find((x) => x.householdId === 'hh-1' && x.deliveryDate === '2026-12-26')
    expect(d2?.status).toBe('pending')
  })

  it('markDelivery is idempotent — repeated clicks do not duplicate or error', async () => {
    const { store } = await import('../src/services/store')
    store.resetDemo()
    const d = store.getState().deliveries.find((x) => x.status === 'pending')!
    const r1 = store.markDelivery(d.id, 'delivered', 'staff')
    const r2 = store.markDelivery(d.id, 'delivered', 'staff')
    expect(r1.ok).toBe(true)
    expect(r2.ok).toBe(true)
    const count = store.getState().deliveries.filter((x) => x.id === d.id).length
    expect(count).toBe(1)
  })

  it('generating invoices twice does not duplicate', async () => {
    const { store } = await import('../src/services/store')
    store.resetDemo()
    store.generateMonthInvoices('2026-12', 'owner')
    const count1 = store.getState().invoices.length
    store.generateMonthInvoices('2026-12', 'owner')
    const count2 = store.getState().invoices.length
    expect(count2).toBe(count1)
    expect(count1).toBe(8)
  })

  it('deliverySummaryForDate counts statuses', () => {
    const s = deliverySummaryForDate([
      del('a', '2026-12-01', 1, 'delivered'),
      del('b', '2026-12-01', 1, 'missed'),
      del('c', '2026-12-01', 1, 'paused'),
    ], '2026-12-01')
    expect(s).toEqual({ pending: 0, delivered: 1, missed: 1, paused: 1, total: 3 })
  })

  it('computeAllBills aggregates across households', () => {
    const h1 = hh('a', 1); const h2 = hh('b', 2)
    const deliveries = [
      del('a', '2026-12-01', 1, 'delivered'),
      del('b', '2026-12-01', 2, 'delivered'),
      del('b', '2026-12-02', 2, 'delivered'),
    ]
    const bills = computeAllBills([h1, h2], deliveries, '2026-12')
    expect(bills[0].totalAmount).toBe(56)
    expect(bills[1].totalAmount).toBe(224)
    expect(bills.reduce((s, b) => s + b.totalAmount, 0)).toBe(280)
  })
})
