import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Home, Milk, PauseCircle, PlayCircle, CalendarDays, ReceiptIndianRupee, Truck } from 'lucide-react'
import { Layout } from '../components/Layout'
import { Badge, Button, Card, CardHeader, Field, Input, Modal, Stat, Toast } from '../components/ui'
import { statusTone } from '../lib/statusTone'
import { useDatabase, store } from '../services/store'
import { useSession, setSession, clearSession } from '../lib/session'
import { todayKolkata, formatINR, formatDateLong, monthOf, monthRange, compareISO, addDays } from '../lib/dates'
import { computeHouseholdBill } from '../lib/billing'
import { pausedDatesForHousehold } from '../lib/pause'
import type { Household } from '../types'

export default function CustomerDashboard() {
  const db = useDatabase()
  const { householdId } = useSession()
  const navigate = useNavigate()
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null)
  const [showPause, setShowPause] = useState(false)
  const [pauseStart, setPauseStart] = useState('')
  const [pauseEnd, setPauseEnd] = useState('')
  const [pauseReason, setPauseReason] = useState('')
  const [shortenTarget, setShortenTarget] = useState<string | null>(null)
  const [shortenEnd, setShortenEnd] = useState('')

  const household: Household | undefined = db.households.find((h) => h.id === householdId)

  const today = todayKolkata()
  const month = monthOf(today)
  const { start: mStart, end: mEnd } = monthRange(month)
  const pausedDates = useMemo(
    () => pausedDatesForHousehold(householdId ?? '', db.pauseRequests, mStart, mEnd),
    [householdId, db.pauseRequests, mStart, mEnd],
  )

  if (!household) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream p-4">
        <Card className="max-w-md p-8 text-center">
          <h1 className="text-xl font-bold text-slate-900">No household selected</h1>
          <p className="mt-2 text-sm text-slate-500">Pick a demo household from the landing page to view the customer portal.</p>
          <Button className="mt-4" onClick={() => navigate('/')}>Back to demo access</Button>
        </Card>
      </div>
    )
  }

  const bill = computeHouseholdBill(household, db.deliveries, month)
  const todaysDelivery = db.deliveries.find((d) => d.householdId === household.id && d.deliveryDate === today)
  const monthDeliveries = db.deliveries.filter(
    (d) => d.householdId === household.id && d.deliveryDate >= mStart && d.deliveryDate <= mEnd,
  )
  const upcomingPauses = db.pauseRequests.filter(
    (p) => p.householdId === household.id && (p.status === 'scheduled' || p.status === 'active') && p.endDate >= today,
  )
  const pastPauses = db.pauseRequests.filter(
    (p) => p.householdId === household.id && (p.status === 'completed' || p.status === 'cancelled' || p.endDate < today),
  )
  const switchHousehold = (id: string) => {
    setSession(`customer:${id}`, id)
  }

  const submitPause = () => {
    const r = store.schedulePause(household.id, pauseStart, pauseEnd, pauseReason, `customer:${household.id}`)
    if (r.ok) {
      setToast({ msg: `Pause scheduled ${pauseStart} → ${pauseEnd}. You won't be billed for these days.`, tone: 'success' })
      setShowPause(false)
      setPauseStart(''); setPauseEnd(''); setPauseReason('')
    } else {
      setToast({ msg: r.error ?? 'Could not schedule pause', tone: 'error' })
    }
  }

  const nav = [{ to: '/customer', label: 'My Dashboard', icon: <Home size={17} />, end: true }]

  return (
    <Layout
      title="Customer Portal"
      subtitle={`${household.name} household · ${household.address}`}
      nav={nav}
      roleLabel={`Customer — ${household.name}`}
      onExit={clearSession}
      wide
    >
      {/* household switcher (demo convenience) */}
      <div className="mb-4 flex items-center gap-2">
        <label htmlFor="hh-switch" className="text-sm text-slate-500">Demo household:</label>
        <select
          id="hh-switch"
          value={household.id}
          onChange={(e) => switchHousehold(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        >
          {db.households.map((h) => <option key={h.id} value={h.id}>{h.name} ({h.dailyQuantity} L/day)</option>)}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Daily subscription" value={`${household.dailyQuantity} L`} hint={`₹${db.settings.milkPricePerLitre}/litre`} icon={<Milk size={18} />} />
        <Stat label="Today's delivery" value={todaysDelivery ? todaysDelivery.status : 'not scheduled'} hint={todaysDelivery ? formatDateLong(today) : ''} icon={<Truck size={18} />} />
        <Stat label={`Running bill — ${month}`} value={formatINR(bill.totalAmount)} hint={`${bill.totalDeliveredLitres} L received · ${bill.chargeableDays} days`} icon={<ReceiptIndianRupee size={18} />} />
        <Stat label="Subscription status" value={upcomingPauses.length ? 'Pause scheduled' : 'Active'} hint={upcomingPauses.length ? `${upcomingPauses.length} upcoming pause(s)` : 'Deliveries on schedule'} icon={<CalendarDays size={18} />} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Pause & resume deliveries"
            subtitle="Schedule a pause for travel — you are never billed for paused days"
            action={<Button onClick={() => setShowPause(true)}><PauseCircle size={16} /> Schedule pause</Button>}
          />
          <div className="space-y-3 p-5">
            {upcomingPauses.length === 0 && (
              <p className="rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-800">
                No upcoming pauses. Deliveries are active.
              </p>
            )}
            {upcomingPauses.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                <div>
                  <p className="font-medium text-slate-900">{formatDateLong(p.startDate)} → {formatDateLong(p.endDate)}</p>
                  <p className="text-xs text-slate-500">
                    {Math.round((new Date(p.endDate).getTime() - new Date(p.startDate).getTime()) / 86400000) + 1} day(s) · {p.reason ?? 'no reason given'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => { setShortenTarget(p.id); setShortenEnd(p.endDate) }}>
                    Shorten
                  </Button>
                  <Button variant="secondary" onClick={() => {
                    if (window.confirm('Cancel this pause and resume deliveries?')) {
                      store.cancelPause(p.id, `customer:${household.id}`)
                      setToast({ msg: 'Pause cancelled', tone: 'success' })
                    }
                  }}>
                    Cancel
                  </Button>
                </div>
              </div>
            ))}
            {pastPauses.length > 0 && (
              <details className="text-sm">
                <summary className="cursor-pointer text-slate-500">Past pause history ({pastPauses.length})</summary>
                <ul className="mt-2 space-y-1 text-slate-600">
                  {pastPauses.map((p) => (
                    <li key={p.id}>• {formatDateLong(p.startDate)} → {formatDateLong(p.endDate)} <Badge tone="slate">{p.status}</Badge></li>
                  ))}
                </ul>
              </details>
            )}
            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <p className="text-sm text-slate-500">Paused days this month: <b className="text-slate-700">{pausedDates.length}</b> — never billed.</p>
              {upcomingPauses.length > 0 && (
                <Button variant="secondary" onClick={() => {
                  if (window.confirm('Resume deliveries now? All upcoming pauses will be cancelled (history is kept).')) {
                    store.resumeHousehold(household.id, `customer:${household.id}`)
                    setToast({ msg: 'Deliveries resumed', tone: 'success' })
                  }
                }}>
                  <PlayCircle size={16} /> Resume deliveries
                </Button>
              )}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="This month's bill" subtitle={month} />
          <div className="space-y-2 p-5 text-sm">
            <Row label="Litres delivered" value={String(bill.totalDeliveredLitres)} />
            <Row label="Chargeable days" value={String(bill.chargeableDays)} />
            <Row label="Paused days (free)" value={String(bill.pausedDays)} />
            <Row label="Missed days (not billed)" value={String(bill.missedDays)} />
            <Row label="Pending days" value={String(bill.pendingDays)} />
            <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
              <span>Running total</span><span>{formatINR(bill.totalAmount)}</span>
            </div>
            <p className="text-xs text-slate-400">Running bill updates live as deliveries are completed. Final invoice generated by the dairy owner.</p>
          </div>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader title="Delivery history" subtitle={`${month} — latest first`} />
        <div className="max-h-96 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Qty</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {[...monthDeliveries].sort((a, b) => b.deliveryDate.localeCompare(a.deliveryDate)).map((d) => (
                <tr key={d.id}>
                  <td className="px-5 py-2.5">{formatDateLong(d.deliveryDate)}</td>
                  <td className="px-5 py-2.5">{d.status === 'delivered' ? d.deliveredQuantity : d.scheduledQuantity} L</td>
                  <td className="px-5 py-2.5"><Badge tone={statusTone[d.status]}>{d.status}</Badge></td>
                  <td className="px-5 py-2.5">{d.status === 'delivered' ? formatINR(d.deliveredQuantity * d.unitPrice) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Schedule pause modal */}
      <Modal open={showPause} onClose={() => setShowPause(false)} title="Schedule a delivery pause">
        <div className="space-y-4">
          <Field label="Start date" hint="Inclusive. Cannot be in the past.">
            <Input type="date" min={addDays(today, 1)} value={pauseStart} onChange={(e) => setPauseStart(e.target.value)} />
          </Field>
          <Field label="End date" hint="Inclusive.">
            <Input type="date" min={pauseStart || addDays(today, 1)} value={pauseEnd} onChange={(e) => setPauseEnd(e.target.value)} />
          </Field>
          <Field label="Reason (optional)">
            <Input value={pauseReason} onChange={(e) => setPauseReason(e.target.value)} placeholder="e.g. travelling, function" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowPause(false)}>Cancel</Button>
            <Button onClick={submitPause} disabled={!pauseStart || !pauseEnd}>Schedule pause</Button>
          </div>
        </div>
      </Modal>

      {/* Shorten pause modal */}
      <Modal open={!!shortenTarget} onClose={() => setShortenTarget(null)} title="Shorten pause">
        <div className="space-y-4">
          <Field label="New end date" hint="Deliveries resume the day after this date.">
            <Input type="date" value={shortenEnd} onChange={(e) => setShortenEnd(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShortenTarget(null)}>Cancel</Button>
            <Button
              onClick={() => {
                if (!shortenTarget) return
                const r = store.shortenPause(shortenTarget, shortenEnd, `customer:${household.id}`)
                setToast(r.ok ? { msg: 'Pause shortened', tone: 'success' } : { msg: r.error ?? 'Failed', tone: 'error' })
                setShortenTarget(null)
              }}
              disabled={!shortenEnd}
            >
              Save
            </Button>
          </div>
        </div>
      </Modal>

      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
      <span className="hidden">{compareISO(today, today)}</span>
    </Layout>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium text-slate-800">{value}</span>
    </div>
  )
}
