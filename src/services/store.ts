import type {
  AuditLog,
  Database,
  Delivery,
  DeliveryStatus,
  Household,
  Invoice,
  PauseRequest,
  Role,
} from '../types'
import { todayKolkata, monthOf, compareISO } from '../lib/dates'
import { validatePauseRequest, computeDelivery } from '../lib/pause'
import { computeHouseholdBill, generateInvoice } from '../lib/billing'

const STORAGE_KEY = 'dairyflow-db-v1'
const DEFAULT_PRICE = 56

// ---------------------------------------------------------------------------
// Seed data — the eight mandatory fictional households from the sprint brief.
// Pause windows: Khan 2026-12-05..09, Reddy 2026-12-20..22.
// ---------------------------------------------------------------------------

const SEED_HOUSEHOLDS: Array<Pick<Household, 'name' | 'address' | 'dailyQuantity'>> = [
  { name: 'Sharma', address: '12, 5th Main, Vijayanagar', dailyQuantity: 1 },
  { name: 'Rao', address: '48, 3rd Cross, Nazarbad', dailyQuantity: 0.5 },
  { name: 'Iyer', address: '7, Gandhi Nagar', dailyQuantity: 2 },
  { name: 'Khan', address: '23, Sultanpet Main Road', dailyQuantity: 1 },
  { name: 'Gowda', address: '5, Lakshmi Vilas Road', dailyQuantity: 1.5 },
  { name: 'Thomas', address: '31, Jayanagar 4th Block', dailyQuantity: 0.5 },
  { name: 'Bhat', address: '9, Railway Colony', dailyQuantity: 1 },
  { name: 'Reddy', address: '17, Hosur Road', dailyQuantity: 2 },
]

function seedDatabase(): Database {
  const now = new Date().toISOString()
  const households: Household[] = SEED_HOUSEHOLDS.map((h, i) => ({
    id: `hh-${i + 1}`,
    name: h.name,
    userId: `user-${i + 1}`,
    address: h.address,
    dailyQuantity: h.dailyQuantity,
    subscriptionStatus: 'active',
    createdAt: now,
    updatedAt: now,
  }))

  const pauseRequests: PauseRequest[] = [
    {
      id: 'pause-khan',
      householdId: 'hh-4',
      startDate: '2026-12-05',
      endDate: '2026-12-09',
      status: 'scheduled',
      reason: 'Family function — travelling',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'pause-reddy',
      householdId: 'hh-8',
      startDate: '2026-12-20',
      endDate: '2026-12-22',
      status: 'scheduled',
      reason: 'Out of station',
      createdAt: now,
      updatedAt: now,
    },
  ]

  // Materialize December 2026 deliveries. Dates already elapsed (relative to
  // today, capped at month end) get realistic delivered/missed statuses; a few
  // deterministic days are 'missed' so dashboards show variety. Future dates
  // stay 'pending' (or 'paused' inside pause windows).
  const deliveries: Delivery[] = []
  const today = todayKolkata()
  const cutoff = compareISO(today, '2026-12-31') < 0 ? today : '2026-12-31'
  const missedPattern = new Set(['2026-12-03', '2026-12-11']) // deterministic demo misses
  const pausedDates = new Set<string>()
  for (const p of pauseRequests) {
    let cur = p.startDate
    while (compareISO(cur, p.endDate) <= 0) {
      pausedDates.add(`${p.householdId}|${cur}`)
      const [y, m, d] = cur.split('-').map(Number)
      cur = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
    }
  }

  for (const h of households) {
    for (let day = 1; day <= 31; day++) {
      const date = `2026-12-${String(day).padStart(2, '0')}`
      const isPaused = pausedDates.has(`${h.id}|${date}`)
      let status: DeliveryStatus = 'pending'
      let deliveredQuantity = 0
      let deliveredAt: string | null = null
      if (isPaused) {
        status = 'paused'
      } else if (compareISO(date, cutoff) <= 0) {
        // elapsed day
        if (missedPattern.has(date) && (h.id === 'hh-2' || h.id === 'hh-6')) {
          status = 'missed'
        } else {
          status = 'delivered'
          deliveredQuantity = h.dailyQuantity
          deliveredAt = new Date().toISOString()
        }
      }
      deliveries.push({
        id: `${h.id}-2026-12-${String(day).padStart(2, '0')}`,
        householdId: h.id,
        deliveryDate: date,
        scheduledQuantity: h.dailyQuantity,
        deliveredQuantity,
        unitPrice: DEFAULT_PRICE,
        status,
        deliveredAt,
        markedBy: status === 'delivered' ? 'staff-demo' : null,
        createdAt: now,
      })
    }
  }

  return {
    households,
    pauseRequests,
    deliveries,
    invoices: [],
    settings: {
      milkPricePerLitre: DEFAULT_PRICE,
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      updatedAt: now,
    },
    auditLogs: [],
  }
}

// ---------------------------------------------------------------------------
// Store — single source of truth shared by all three dashboards.
// Persisted to localStorage (demo mode). Actions mutate state and notify
// subscribers so every dashboard re-renders with consistent data.
// ---------------------------------------------------------------------------

type Listener = () => void

class Store {
  private db: Database
  private listeners = new Set<Listener>()

  constructor() {
    this.db = this.load()
  }

  private load(): Database {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Database
        if (parsed && Array.isArray(parsed.households) && parsed.settings) return parsed
      }
    } catch {
      // corrupted storage -> reseed
    }
    const seeded = seedDatabase()
    this.persist(seeded)
    return seeded
  }

  private persist(db: Database) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
    } catch {
      // storage full / unavailable — app continues in memory
    }
  }

  getState = (): Database => this.db

  subscribe = (fn: Listener): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private set(next: Database) {
    this.db = next
    this.persist(next)
    this.listeners.forEach((fn) => fn())
  }

  private audit(actorId: string, action: string, entityType: string, entityId: string) {
    const log: AuditLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      actorId,
      action,
      entityType,
      entityId,
      createdAt: new Date().toISOString(),
    }
    this.set({ ...this.db, auditLogs: [...this.db.auditLogs, log] })
  }

  // ---------------- Household actions ----------------

  addHousehold(input: {
    name: string
    address: string
    dailyQuantity: number
    actor: Role | `customer:${string}`
  }): { ok: boolean; error?: string } {
    const name = input.name.trim()
    if (!name) return { ok: false, error: 'Household name is required.' }
    if (!(input.dailyQuantity > 0)) return { ok: false, error: 'Daily quantity must be positive.' }
    const id = `hh-${Date.now().toString(36)}`
    const now = new Date().toISOString()
    const household: Household = {
      id,
      name,
      userId: null,
      address: input.address.trim(),
      dailyQuantity: input.dailyQuantity,
      subscriptionStatus: 'active',
      createdAt: now,
      updatedAt: now,
    }
    this.set({ ...this.db, households: [...this.db.households, household] })
    this.audit(String(input.actor), 'household.created', 'household', id)
    // materialize deliveries for the current demo month going forward
    this.ensureMonthDeliveries(monthOf(todayKolkata()), id)
    return { ok: true }
  }

  updateHousehold(
    id: string,
    patch: Partial<Pick<Household, 'name' | 'address' | 'dailyQuantity' | 'subscriptionStatus'>>,
    actor: Role | `customer:${string}`,
  ): { ok: boolean; error?: string } {
    const h = this.db.households.find((x) => x.id === id)
    if (!h) return { ok: false, error: 'Household not found.' }
    if (patch.dailyQuantity !== undefined && !(patch.dailyQuantity > 0)) {
      return { ok: false, error: 'Daily quantity must be positive.' }
    }
    const updated: Household = { ...h, ...patch, updatedAt: new Date().toISOString() }
    this.set({
      ...this.db,
      households: this.db.households.map((x) => (x.id === id ? updated : x)),
    })
    this.audit(String(actor), 'household.updated', 'household', id)
    return { ok: true }
  }

  // ---------------- Pause / resume ----------------

  schedulePause(
    householdId: string,
    startDate: string,
    endDate: string,
    reason: string,
    actor: Role | `customer:${string}`,
  ): { ok: boolean; error?: string } {
    const check = validatePauseRequest(
      householdId,
      startDate,
      endDate,
      this.db.pauseRequests,
      todayKolkata(),
    )
    if (!check.valid) return { ok: false, error: check.error }
    const now = new Date().toISOString()
    const pause: PauseRequest = {
      id: `pause-${Date.now().toString(36)}`,
      householdId,
      startDate,
      endDate,
      status: 'scheduled',
      reason: reason.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    }
    this.set({ ...this.db, pauseRequests: [...this.db.pauseRequests, pause] })
    this.audit(String(actor), 'pause.scheduled', 'pause_request', pause.id)
    // re-materialize affected future deliveries as 'paused'
    this.refreshPausedDeliveries(householdId)
    return { ok: true }
  }

  cancelPause(id: string, actor: Role | `customer:${string}`) {
    const p = this.db.pauseRequests.find((x) => x.id === id)
    if (!p) return
    const updated = { ...p, status: 'cancelled' as const, updatedAt: new Date().toISOString() }
    this.set({
      ...this.db,
      pauseRequests: this.db.pauseRequests.map((x) => (x.id === id ? updated : x)),
    })
    this.audit(String(actor), 'pause.cancelled', 'pause_request', id)
    this.refreshPausedDeliveries(p.householdId)
  }

  shortenPause(id: string, newEndDate: string, actor: Role | `customer:${string}`): { ok: boolean; error?: string } {
    const p = this.db.pauseRequests.find((x) => x.id === id)
    if (!p) return { ok: false, error: 'Pause not found.' }
    if (compareISO(newEndDate, p.startDate) < 0) {
      return { ok: false, error: 'New end date cannot be before the pause start date.' }
    }
    const updated = { ...p, endDate: newEndDate, updatedAt: new Date().toISOString() }
    this.set({
      ...this.db,
      pauseRequests: this.db.pauseRequests.map((x) => (x.id === id ? updated : x)),
    })
    this.audit(String(actor), 'pause.shortened', 'pause_request', id)
    this.refreshPausedDeliveries(p.householdId)
    return { ok: true }
  }

  /** Resume = cancel all upcoming/scheduled pauses for the household. */
  resumeHousehold(householdId: string, actor: Role | `customer:${string}`) {
    const today = todayKolkata()
    const upcoming = this.db.pauseRequests.filter(
      (p) =>
        p.householdId === householdId &&
        (p.status === 'scheduled' || p.status === 'active') &&
        compareISO(p.endDate, today) >= 0,
    )
    const ids = new Set(upcoming.map((p) => p.id))
    const now = new Date().toISOString()
    this.set({
      ...this.db,
      pauseRequests: this.db.pauseRequests.map((p) =>
        ids.has(p.id) ? { ...p, status: 'cancelled' as const, updatedAt: now } : p,
      ),
    })
    this.updateHousehold(householdId, { subscriptionStatus: 'active' }, actor)
    this.audit(String(actor), 'subscription.resumed', 'household', householdId)
    this.refreshPausedDeliveries(householdId)
  }

  private refreshPausedDeliveries(householdId: string) {
    // For pending deliveries inside pause windows -> status 'paused'.
    // For deliveries wrongly marked 'paused' but no longer covered -> 'pending'.
    const h = this.db.households.find((x) => x.id === householdId)
    if (!h) return
    const today = todayKolkata()
    const deliveries = this.db.deliveries.map((d) => {
      if (d.householdId !== householdId) return d
      if (d.status === 'delivered' || d.status === 'missed') return d
      const covered = this.db.pauseRequests.some(
        (p) =>
          p.householdId === householdId &&
          (p.status === 'scheduled' || p.status === 'active') &&
          compareISO(d.deliveryDate, p.startDate) >= 0 &&
          compareISO(d.deliveryDate, p.endDate) <= 0,
      )
      const isFuture = compareISO(d.deliveryDate, today) > 0
      if (covered && d.status === 'pending') {
        return { ...d, status: 'paused' as const }
      }
      if (!covered && d.status === 'paused' && isFuture) {
        return { ...d, status: 'pending' as const }
      }
      return d
    })
    this.set({ ...this.db, deliveries })
  }

  // ---------------- Delivery materialization & marking ----------------

  /**
   * Ensure delivery rows exist for every household for each day of `month`.
   * Existing rows are never overwritten (idempotent, duplicate-safe).
   */
  ensureMonthDeliveries(month: string, onlyHouseholdId?: string) {
    const households = onlyHouseholdId
      ? this.db.households.filter((h) => h.id === onlyHouseholdId)
      : this.db.households
    const [y, m] = month.split('-').map(Number)
    const dim = new Date(y, m, 0).getDate()
    const existingIds = new Set(this.db.deliveries.map((d) => d.id))
    const additions: Delivery[] = []
    const today = todayKolkata()

    for (const h of households) {
      for (let day = 1; day <= dim; day++) {
        const date = `${month}-${String(day).padStart(2, '0')}`
        const id = `${h.id}-${date}`
        if (existingIds.has(id)) continue
        const { delivery } = computeDelivery(
          h,
          this.db.pauseRequests,
          date,
          this.db.settings.milkPricePerLitre,
          today,
        )
        additions.push(delivery)
      }
    }
    if (additions.length) {
      this.set({ ...this.db, deliveries: [...this.db.deliveries, ...additions] })
    }
  }

  /**
   * Mark a delivery delivered/missed. Guards:
   *  - idempotent: re-marking the same status is a no-op (no duplicates)
   *  - paused deliveries cannot be marked delivered
   *  - delivered/missed are terminal (cannot be changed without owner override)
   */
  markDelivery(
    deliveryId: string,
    status: 'delivered' | 'missed',
    actor: string,
  ): { ok: boolean; error?: string } {
    const d = this.db.deliveries.find((x) => x.id === deliveryId)
    if (!d) return { ok: false, error: 'Delivery not found.' }
    if (d.status === 'paused') {
      return { ok: false, error: 'This delivery is paused and cannot be marked.' }
    }
    if (d.status === status) return { ok: true } // idempotent repeat click
    if (d.status === 'delivered' || d.status === 'missed') {
      return { ok: false, error: `Delivery already marked as ${d.status}.` }
    }
    const updated: Delivery = {
      ...d,
      status,
      deliveredQuantity: status === 'delivered' ? d.scheduledQuantity : 0,
      deliveredAt: status === 'delivered' ? new Date().toISOString() : null,
      markedBy: actor,
    }
    this.set({
      ...this.db,
      deliveries: this.db.deliveries.map((x) => (x.id === deliveryId ? updated : x)),
    })
    this.audit(actor, `delivery.${status}`, 'delivery', deliveryId)
    return { ok: true }
  }

  /** Owner override to correct a terminal status (delivered <-> missed). */
  correctDeliveryStatus(
    deliveryId: string,
    status: 'delivered' | 'missed',
    actor: string,
  ): { ok: boolean; error?: string } {
    const d = this.db.deliveries.find((x) => x.id === deliveryId)
    if (!d) return { ok: false, error: 'Delivery not found.' }
    if (d.status === 'paused' || d.status === 'pending') {
      return { ok: false, error: 'Only completed/missed records can be corrected.' }
    }
    const updated: Delivery = {
      ...d,
      status,
      deliveredQuantity: status === 'delivered' ? d.scheduledQuantity : 0,
      deliveredAt: status === 'delivered' ? new Date().toISOString() : null,
      markedBy: actor,
    }
    this.set({
      ...this.db,
      deliveries: this.db.deliveries.map((x) => (x.id === deliveryId ? updated : x)),
    })
    this.audit(actor, 'delivery.corrected', 'delivery', deliveryId)
    return { ok: true }
  }

  // ---------------- Billing ----------------

  generateMonthInvoices(month: string, actor: Role | `customer:${string}`, refresh = false) {
    this.ensureMonthDeliveries(month)
    const bills = this.db.households.map((h) =>
      computeHouseholdBill(h, this.db.deliveries, month),
    )
    let created = 0
    const invoices: Invoice[] = [...this.db.invoices]
    for (const bill of bills) {
      const { invoice, created: wasCreated } = generateInvoice(invoices, bill, refresh)
      if (wasCreated) {
        invoices.push(invoice)
        created += 1
      } else {
        const idx = invoices.findIndex((i) => i.id === invoice.id)
        if (idx >= 0) invoices[idx] = invoice
      }
    }
    this.set({ ...this.db, invoices })
    this.audit(String(actor), refresh ? 'billing.refreshed' : 'billing.generated', 'invoice_batch', month)
    return { created, total: bills.length }
  }

  updateSettings(patch: Partial<Database['settings']>, actor: Role) {
    this.set({
      ...this.db,
      settings: { ...this.db.settings, ...patch, updatedAt: new Date().toISOString() },
    })
    this.audit(String(actor), 'settings.updated', 'settings', 'global')
  }

  resetDemo() {
    const seeded = seedDatabase()
    this.set(seeded)
  }
}

export const store = new Store()

// ---------------- React hook ----------------

import { useSyncExternalStore } from 'react'

export function useDatabase(): Database {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState)
}
