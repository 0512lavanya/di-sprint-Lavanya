import type { Delivery, Household, Invoice, PauseRequest } from '../types'
import { monthRange, monthOf, compareISO } from './dates'
import { pauseCoversDate } from './pause'

/**
 * DairyFlow billing engine.
 *
 * Rules:
 *  - A household is billed ONLY for deliveries with status 'delivered'.
 *  - Paused, missed, pending and future deliveries are never charged.
 *  - Each delivery stores the unit price at scheduling time, so historical
 *    bills do not change when the milk price or subscription quantity changes.
 *  - All money math is done in integer paise (INR * 100) to avoid floating
 *    point rounding errors.
 *  - A household has at most one invoice per billing month (enforced by the
 *    store via a uniqueness check before insert).
 */

const PAISA_PER_RUPEE = 100

function toPaise(rupees: number): number {
  return Math.round(rupees * PAISA_PER_RUPEE)
}

function toRupees(paise: number): number {
  return paise / PAISA_PER_RUPEE
}

export interface HouseholdBill {
  household: Household
  billingMonth: string
  totalDeliveredLitres: number
  chargeableDays: number
  pausedDays: number
  missedDays: number
  pendingDays: number
  totalAmount: number // INR, 2dp
  invoice: Invoice | null
}

/** Sum delivered deliveries for a household within a billing month. */
export function computeHouseholdBill(
  household: Household,
  deliveries: Delivery[],
  billingMonth: string,
): Omit<HouseholdBill, 'invoice'> {
  const { start, end } = monthRange(billingMonth)
  const monthDeliveries = deliveries.filter(
    (d) =>
      d.householdId === household.id &&
      compareISO(d.deliveryDate, start) >= 0 &&
      compareISO(d.deliveryDate, end) <= 0,
  )

  let deliveredLitres = 0
  let chargeableDays = 0
  let pausedDays = 0
  let missedDays = 0
  let pendingDays = 0
  let totalPaise = 0

  for (const d of monthDeliveries) {
    switch (d.status) {
      case 'delivered':
        chargeableDays += 1
        deliveredLitres += d.deliveredQuantity
        totalPaise += toPaise(d.deliveredQuantity * d.unitPrice)
        break
      case 'paused':
        pausedDays += 1
        break
      case 'missed':
        missedDays += 1
        break
      case 'pending':
        pendingDays += 1
        break
    }
  }

  // Round delivered litres to 3dp to avoid 0.1+0.2 style artifacts in display
  deliveredLitres = Math.round(deliveredLitres * 1000) / 1000

  return {
    household,
    billingMonth,
    totalDeliveredLitres: deliveredLitres,
    chargeableDays,
    pausedDays,
    missedDays,
    pendingDays,
    totalAmount: toRupees(totalPaise),
  }
}

export function computeAllBills(
  households: Household[],
  deliveries: Delivery[],
  billingMonth: string,
): Omit<HouseholdBill, 'invoice'>[] {
  return households.map((h) => computeHouseholdBill(h, deliveries, billingMonth))
}

/**
 * Full-month PROJECTION: assumes every eligible (non-paused) day in the
 * month is delivered at the household's current daily quantity and current
 * milk price. Used for "what would the bill be if the month completed" and
 * for the official test-case expectations.
 */
export function projectFullMonthBill(
  household: Household,
  pauses: PauseRequest[],
  billingMonth: string,
  milkPrice: number,
): { chargeableDays: number; pausedDays: number; totalAmount: number; totalLitres: number } {
  const { start, end } = monthRange(billingMonth)
  const paused = new Set(
    pauses
      .filter((p) => p.householdId === household.id && (p.status === 'scheduled' || p.status === 'active'))
      .flatMap((p) => {
        const dates: string[] = []
        let cur = compareISO(p.startDate, start) > 0 ? p.startDate : start
        const last = compareISO(p.endDate, end) < 0 ? p.endDate : end
        while (compareISO(cur, last) <= 0) {
          dates.push(cur)
          const [y, m, d] = cur.split('-').map(Number)
          cur = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
        }
        return dates
      }),
  )

  let chargeableDays = 0
  let pausedDays = 0
  const [y, m] = billingMonth.split('-').map(Number)
  const dim = new Date(y, m, 0).getDate()
  for (let day = 1; day <= dim; day++) {
    const iso = `${billingMonth}-${String(day).padStart(2, '0')}`
    if (paused.has(iso)) pausedDays += 1
    else chargeableDays += 1
  }
  const totalLitres = chargeableDays * household.dailyQuantity
  const totalAmount = toRupees(toPaise(totalLitres * milkPrice))
  return { chargeableDays, pausedDays, totalAmount, totalLitres }
}

/**
 * Generate (or refresh) an invoice for a household + month.
 * Idempotent: if an invoice already exists for (household, month) it is
 * returned unchanged — repeated generation never creates duplicates or
 * double charges. `refresh` recomputes totals from current delivery records.
 */
export function generateInvoice(
  existing: Invoice[],
  bill: Omit<HouseholdBill, 'invoice'>,
  refresh = false,
): { invoice: Invoice; created: boolean } {
  const found = existing.find(
    (i) => i.householdId === bill.household.id && i.billingMonth === bill.billingMonth,
  )
  if (found && !refresh) {
    return { invoice: found, created: false }
  }
  const invoice: Invoice = {
    id: found?.id ?? `${bill.household.id}-${bill.billingMonth}`,
    householdId: bill.household.id,
    billingMonth: bill.billingMonth,
    totalDeliveredLitres: bill.totalDeliveredLitres,
    chargeableDays: bill.chargeableDays,
    pausedDays: bill.pausedDays,
    missedDays: bill.missedDays,
    totalAmount: bill.totalAmount,
    status: found?.status ?? 'generated',
    generatedAt: new Date().toISOString(),
  }
  return { invoice, created: !found }
}

export function invoicesForMonth(invoices: Invoice[], month: string): Invoice[] {
  return invoices.filter((i) => monthOf(i.billingMonth) === month || i.billingMonth === month)
}

/** Today's delivery status summary for dashboards. */
export function deliverySummaryForDate(
  deliveries: Delivery[],
  date: string,
): { pending: number; delivered: number; missed: number; paused: number; total: number } {
  const todays = deliveries.filter((d) => d.deliveryDate === date)
  const summary = { pending: 0, delivered: 0, missed: 0, paused: 0, total: todays.length }
  for (const d of todays) summary[d.status] += 1
  return summary
}

export function isPausedOn(
  householdId: string,
  pauses: PauseRequest[],
  date: string,
): boolean {
  return pauses.some((p) => p.householdId === householdId && pauseCoversDate(p, date))
}
