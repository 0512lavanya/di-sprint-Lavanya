import type { Delivery, Household, PauseRequest } from '../types'
import { compareISO } from './dates'

/**
 * Pause rules (documented, deterministic):
 *  - start_date <= end_date, both inclusive.
 *  - Pause dates may not be in the past relative to `today`.
 *  - A new pause may not overlap an existing scheduled/active pause for the
 *    same household. To keep the rule simple and predictable we REJECT
 *    overlaps rather than silently merging — the UI surfaces a clear error.
 */

export interface PauseValidationResult {
  valid: boolean
  error?: string
}

export function validatePauseRequest(
  householdId: string,
  startDate: string,
  endDate: string,
  existing: PauseRequest[],
  today: string,
): PauseValidationResult {
  if (compareISO(startDate, endDate) > 0) {
    return { valid: false, error: 'Pause start date cannot be after the end date.' }
  }
  if (compareISO(startDate, today) < 0) {
    return { valid: false, error: 'Pause start date cannot be in the past.' }
  }
  const overlaps = existing.some(
    (p) =>
      p.householdId === householdId &&
      (p.status === 'scheduled' || p.status === 'active') &&
      compareISO(startDate, p.endDate) <= 0 &&
      compareISO(endDate, p.startDate) >= 0,
  )
  if (overlaps) {
    return {
      valid: false,
      error: 'This pause period overlaps an existing pause request for this household.',
    }
  }
  return { valid: true }
}

export function pauseCoversDate(pause: PauseRequest, date: string): boolean {
  return (
    compareISO(date, pause.startDate) >= 0 &&
    compareISO(date, pause.endDate) <= 0 &&
    (pause.status === 'scheduled' || pause.status === 'active')
  )
}

/** All dates within [monthStart, monthEnd] covered by active/scheduled pauses. */
export function pausedDatesForHousehold(
  householdId: string,
  pauses: PauseRequest[],
  monthStart: string,
  monthEnd: string,
): string[] {
  const dates: string[] = []
  for (const p of pauses) {
    if (p.householdId !== householdId) continue
    if (p.status !== 'scheduled' && p.status !== 'active') continue
    const start = compareISO(p.startDate, monthStart) > 0 ? p.startDate : monthStart
    const end = compareISO(p.endDate, monthEnd) < 0 ? p.endDate : monthEnd
    // iterate days
    let cur = start
    while (compareISO(cur, end) <= 0) {
      dates.push(cur)
      cur = nextDay(cur)
    }
  }
  return dates
}

export function nextDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + 1))
  return dt.toISOString().slice(0, 10)
}

/** Effective status for a household on a given date. */
export function statusOnDate(
  household: Household,
  pauses: PauseRequest[],
  date: string,
): 'active' | 'paused' {
  const covered = pauses.some((p) => p.householdId === household.id && pauseCoversDate(p, date))
  if (covered) return 'paused'
  return household.subscriptionStatus
}

export interface DeliveryComputation {
  delivery: Delivery
  created: boolean
}

/**
 * Compute (and lazily materialize) the delivery record for a household on a
 * date. Pure function returning the record to persist; the store decides
 * whether it already exists.
 *
 * Status rules:
 *  - date in the future            -> pending
 *  - date covered by pause         -> paused (never billable)
 *  - date <= today, not paused     -> pending (awaiting staff confirmation)
 * Staff later marks delivered or missed.
 */
export function computeDelivery(
  household: Household,
  pauses: PauseRequest[],
  date: string,
  unitPrice: number,
  today: string,
  existing?: Delivery,
): DeliveryComputation {
  const id = existing?.id ?? `${household.id}-${date}`
  const scheduledQuantity = household.dailyQuantity
  const unitPriceSnapshot = existing?.unitPrice ?? unitPrice

  if (existing) {
    return { delivery: existing, created: false }
  }

  const paused = pauses.some((p) => p.householdId === household.id && pauseCoversDate(p, date))
  const status = paused ? 'paused' : 'pending'
  void today // status stays 'pending' until staff confirms; 'today' used by callers for filtering

  return {
    created: true,
    delivery: {
      id,
      householdId: household.id,
      deliveryDate: date,
      scheduledQuantity,
      deliveredQuantity: 0,
      unitPrice: unitPriceSnapshot,
      status,
      deliveredAt: null,
      markedBy: null,
      createdAt: new Date().toISOString(),
    },
  }
}
