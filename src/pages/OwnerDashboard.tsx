import { useMemo, useState } from 'react'
import {
  LayoutDashboard, Users, Truck, ReceiptIndianRupee, BarChart3, Plus, Search,
  Pencil, Download, Printer, RefreshCw, PauseCircle, CheckCircle2, Milk,
} from 'lucide-react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts'
import { Layout } from '../components/Layout'
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, Select, Stat, Toast } from '../components/ui'
import { statusTone } from '../lib/statusTone'
import { useDatabase, store } from '../services/store'
import { todayKolkata, formatINR, formatDateLong, monthRange, daysInMonth } from '../lib/dates'
import { computeAllBills, deliverySummaryForDate } from '../lib/billing'
import { pauseCoversDate } from '../lib/pause'
import type { DeliveryStatus, Household } from '../types'
import { clearSession } from '../lib/session'

type Tab = 'overview' | 'households' | 'deliveries' | 'billing' | 'analytics'

const nav = [
  { to: '/owner', label: 'Overview', icon: <LayoutDashboard size={17} />, end: true },
]
// tabs rendered inside page instead of routes for simplicity

export default function OwnerDashboard() {
  const db = useDatabase()
  const [tab, setTab] = useState<Tab>('overview')
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null)
  const [selectedMonth, setSelectedMonth] = useState('2026-12')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all')
  const [showAdd, setShowAdd] = useState(false)
  const [editing, setEditing] = useState<Household | null>(null)
  const [deliveryDate, setDeliveryDate] = useState(todayKolkata())
  const [hhFilter, setHhFilter] = useState('all')
  const [dStatusFilter, setDStatusFilter] = useState<'all' | DeliveryStatus>('all')

  const today = todayKolkata()

  // ensure deliveries exist for viewed month
  const bills = useMemo(
    () => computeAllBills(db.households, db.deliveries, selectedMonth),
    [db.households, db.deliveries, selectedMonth],
  )
  const monthTotal = bills.reduce((s, b) => s + b.totalAmount, 0)
  const todaySummary = deliverySummaryForDate(db.deliveries, today)
  const todayLitres = db.deliveries
    .filter((d) => d.deliveryDate === today && d.status === 'delivered')
    .reduce((s, d) => s + d.deliveredQuantity, 0)

  const pausedToday = db.households.filter((h) =>
    db.pauseRequests.some((p) => p.householdId === h.id && pauseCoversDate(p, today)),
  ).length

  const filteredHouseholds = db.households.filter((h) => {
    const q = search.toLowerCase()
    const matchSearch = !q || h.name.toLowerCase().includes(q) || h.address.toLowerCase().includes(q)
    const isPaused = db.pauseRequests.some((p) => p.householdId === h.id && pauseCoversDate(p, today))
    const matchStatus = statusFilter === 'all' || (statusFilter === 'paused' ? isPaused : !isPaused)
    return matchSearch && matchStatus
  })

  const dayDeliveries = db.deliveries
    .filter(
      (d) =>
        d.deliveryDate === deliveryDate &&
        (hhFilter === 'all' || d.householdId === hhFilter) &&
        (dStatusFilter === 'all' || d.status === dStatusFilter),
    )
    .sort((a, b) => a.id.localeCompare(b.id))

  // completion % for selected month among elapsed days
  const { start: mStart, end: mEnd } = monthRange(selectedMonth)
  const elapsedDeliveries = db.deliveries.filter(
    (d) => d.deliveryDate >= mStart && d.deliveryDate <= mEnd && d.deliveryDate <= today && d.status !== 'paused',
  )
  const completed = elapsedDeliveries.filter((d) => d.status === 'delivered').length
  const completionPct = elapsedDeliveries.length ? Math.round((completed / elapsedDeliveries.length) * 100) : 0

  // analytics: last 12 months trend (synthetic-lite: use delivery statuses per month for Dec only + projections)
  const statusDist = useMemo(() => {
    const counts = { active: 0, paused: 0 }
    for (const h of db.households) {
      const paused = db.pauseRequests.some((p) => p.householdId === h.id && (p.status === 'scheduled' || p.status === 'active'))
      counts[paused ? 'paused' : 'active'] += 1
    }
    return [
      { name: 'Active', value: counts.active },
      { name: 'With pause scheduled', value: counts.paused },
    ]
  }, [db.households, db.pauseRequests])

  const PIE_COLORS = ['#059669', '#f59e0b']

  const exportCSV = () => {
    const header = 'Household,Address,Daily Qty (L),Chargeable Days,Paused Days,Missed Days,Litres,Bill (INR)\n'
    const rows = bills
      .map((b) =>
        [
          b.household.name,
          `"${b.household.address}"`,
          b.household.dailyQuantity,
          b.chargeableDays,
          b.pausedDays,
          b.missedDays,
          b.totalDeliveredLitres,
          b.totalAmount.toFixed(2),
        ].join(','),
      )
      .join('\n')
    const blob = new Blob([header + rows], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `dairyflow-billing-${selectedMonth}.csv`
    a.click()
    URL.revokeObjectURL(url)
    setToast({ msg: 'Billing CSV downloaded', tone: 'success' })
  }

  const printInvoice = (householdId: string) => {
    const h = db.households.find((x) => x.id === householdId)
    const bill = bills.find((b) => b.household.id === householdId)
    if (!h || !bill) return
    const win = window.open('', '_blank', 'width=800,height=900')
    if (!win) return
    win.document.write(`<!doctype html><html><head><title>Invoice ${h.name} ${selectedMonth}</title>
      <style>body{font-family:Arial,sans-serif;padding:40px;color:#111}h1{color:#047857}.row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #eee}.total{font-size:20px;font-weight:bold}</style></head><body>
      <h1>DairyFlow — Tax Invoice</h1>
      <p>Gokula Fresh Dairy · Vijayanagar, Mysuru · Milk ₹56/litre</p>
      <p><b>Household:</b> ${h.name} (${h.address})<br/><b>Billing month:</b> ${selectedMonth}</p>
      <div class="row"><span>Chargeable days</span><span>${bill.chargeableDays}</span></div>
      <div class="row"><span>Paused days</span><span>${bill.pausedDays}</span></div>
      <div class="row"><span>Missed days</span><span>${bill.missedDays}</span></div>
      <div class="row"><span>Litres delivered</span><span>${bill.totalDeliveredLitres}</span></div>
      <div class="row total"><span>Total payable</span><span>₹${bill.totalAmount.toFixed(2)}</span></div>
      <p style="margin-top:30px;color:#666;font-size:12px">Generated by DairyFlow demo · ${new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p>
      </body></html>`)
    win.document.close()
    win.print()
  }

  const tabs: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={15} /> },
    { id: 'households', label: 'Households', icon: <Users size={15} /> },
    { id: 'deliveries', label: 'Deliveries', icon: <Truck size={15} /> },
    { id: 'billing', label: 'Billing', icon: <ReceiptIndianRupee size={15} /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 size={15} /> },
  ]

  return (
    <Layout
      title="Owner Dashboard"
      subtitle="Gokula Fresh Dairy — manage households, deliveries and billing"
      nav={nav}
      roleLabel="Dairy Owner"
      onExit={clearSession}
      wide
    >
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-200">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              tab === t.id ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Households" value={String(db.households.length)} hint="8 demo · 180 in production baseline" icon={<Users size={18} />} />
            <Stat label="Active subscriptions" value={String(db.households.length - pausedToday)} hint={`${pausedToday} paused today`} icon={<CheckCircle2 size={18} />} />
            <Stat label="Today's deliveries" value={String(todaySummary.total)} hint={`${todaySummary.delivered} delivered · ${todaySummary.pending} pending · ${todaySummary.paused} paused · ${todaySummary.missed} missed`} icon={<Truck size={18} />} />
            <Stat label="Litres delivered today" value={String(todayLitres)} hint="completed deliveries only" icon={<Milk size={18} />} />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label={`Billed — ${selectedMonth}`} value={formatINR(monthTotal)} hint="from generated bills" icon={<ReceiptIndianRupee size={18} />} />
            <Stat label="Delivery completion" value={`${completionPct}%`} hint="elapsed days, current month" icon={<BarChart3 size={18} />} />
            <Stat label="Paused days (month)" value={String(bills.reduce((s, b) => s + b.pausedDays, 0))} hint="never billed" icon={<PauseCircle size={18} />} />
            <Stat label="Billing disputes baseline" value="~12/mo" hint="manual process — target near zero" icon={<ReceiptIndianRupee size={18} />} />
          </div>
          <Card>
            <CardHeader title="Today's deliveries" subtitle={formatDateLong(today)} />
            <div className="divide-y divide-slate-100">
              {db.deliveries
                .filter((d) => d.deliveryDate === today)
                .slice(0, 8)
                .map((d) => {
                  const h = db.households.find((x) => x.id === d.householdId)
                  return (
                    <div key={d.id} className="flex items-center justify-between px-5 py-3">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{h?.name}</p>
                        <p className="text-xs text-slate-500">{d.scheduledQuantity} L scheduled</p>
                      </div>
                      <Badge tone={statusTone[d.status]}>{d.status}</Badge>
                    </div>
                  )
                })}
            </div>
          </Card>
        </div>
      )}

      {tab === 'households' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input className="pl-9" placeholder="Search households…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search households" />
            </div>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="w-40" aria-label="Filter subscription status">
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="paused">Paused today</option>
            </Select>
            <Button onClick={() => setShowAdd(true)}><Plus size={16} /> Add household</Button>
          </div>
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-5 py-3">Household</th>
                    <th className="px-5 py-3">Address</th>
                    <th className="px-5 py-3">Daily qty</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Upcoming pauses</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {filteredHouseholds.map((h) => {
                    const paused = db.pauseRequests.some((p) => p.householdId === h.id && pauseCoversDate(p, today))
                    const upcoming = db.pauseRequests.filter(
                      (p) => p.householdId === h.id && (p.status === 'scheduled' || p.status === 'active') && p.endDate >= today,
                    )
                    return (
                      <tr key={h.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-medium text-slate-900">{h.name}</td>
                        <td className="px-5 py-3 text-slate-500">{h.address}</td>
                        <td className="px-5 py-3">{h.dailyQuantity} L</td>
                        <td className="px-5 py-3"><Badge tone={paused ? 'amber' : 'green'}>{paused ? 'paused' : 'active'}</Badge></td>
                        <td className="px-5 py-3 text-slate-500">
                          {upcoming.length ? upcoming.map((p) => `${p.startDate} → ${p.endDate}`).join(', ') : '—'}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <Button variant="ghost" className="px-2" onClick={() => setEditing(h)} aria-label={`Edit ${h.name}`}><Pencil size={15} /></Button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {!filteredHouseholds.length && <div className="p-6"><EmptyState title="No households match" hint="Try a different search or filter." /></div>}
            </div>
          </Card>
        </div>
      )}

      {tab === 'deliveries' && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Delivery date">
                <Input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
              </Field>
              <Field label="Household">
                <Select value={hhFilter} onChange={(e) => setHhFilter(e.target.value)}>
                  <option value="all">All households</option>
                  {db.households.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </Select>
              </Field>
              <Field label="Status">
                <Select value={dStatusFilter} onChange={(e) => setDStatusFilter(e.target.value as typeof dStatusFilter)}>
                  <option value="all">All statuses</option>
                  {(['pending', 'delivered', 'missed', 'paused'] as const).map((s) => <option key={s} value={s}>{s}</option>)}
                </Select>
              </Field>
              <div className="flex items-end">
                <div className="w-full rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                  {dayDeliveries.length} record{dayDeliveries.length === 1 ? '' : 's'}
                </div>
              </div>
            </div>
          </Card>
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-5 py-3">Household</th>
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3">Qty</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Marked by</th>
                    <th className="px-5 py-3 text-right">Correct</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {dayDeliveries.map((d) => {
                    const h = db.households.find((x) => x.id === d.householdId)
                    return (
                      <tr key={d.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-medium">{h?.name}</td>
                        <td className="px-5 py-3 text-slate-500">{formatDateLong(d.deliveryDate)}</td>
                        <td className="px-5 py-3">{d.deliveredQuantity || d.scheduledQuantity} L</td>
                        <td className="px-5 py-3"><Badge tone={statusTone[d.status]}>{d.status}</Badge></td>
                        <td className="px-5 py-3 text-slate-500">{d.markedBy ?? '—'}</td>
                        <td className="px-5 py-3 text-right">
                          {(d.status === 'delivered' || d.status === 'missed') && (
                            <Button
                              variant="ghost"
                              className="px-2 text-xs"
                              onClick={() => {
                                if (window.confirm(`Change ${h?.name}'s ${d.deliveryDate} delivery from "${d.status}" to "${d.status === 'delivered' ? 'missed' : 'delivered'}"?`)) {
                                  const r = store.correctDeliveryStatus(d.id, d.status === 'delivered' ? 'missed' : 'delivered', 'owner')
                                  setToast(r.ok ? { msg: 'Delivery status corrected', tone: 'success' } : { msg: r.error ?? 'Failed', tone: 'error' })
                                }
                              }}
                            >
                              <RefreshCw size={14} /> Fix
                            </Button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {!dayDeliveries.length && <div className="p-6"><EmptyState title="No deliveries for this filter" /></div>}
            </div>
          </Card>
        </div>
      )}

      {tab === 'billing' && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Billing month">
                <Input type="month" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} />
              </Field>
              <Button onClick={() => { const r = store.generateMonthInvoices(selectedMonth, 'owner'); setToast({ msg: `Generated ${r.created} new invoice(s)`, tone: 'success' }) }}>
                <ReceiptIndianRupee size={16} /> Generate / refresh bills
              </Button>
              <Button variant="secondary" onClick={exportCSV}><Download size={16} /> Export CSV</Button>
              <div className="ml-auto rounded-lg bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-800">
                Month total: {formatINR(monthTotal)}
              </div>
            </div>
          </Card>
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-5 py-3">Household</th>
                    <th className="px-5 py-3">Chargeable days</th>
                    <th className="px-5 py-3">Paused days</th>
                    <th className="px-5 py-3">Missed</th>
                    <th className="px-5 py-3">Litres</th>
                    <th className="px-5 py-3">Amount</th>
                    <th className="px-5 py-3 text-right">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {bills.map((b) => (
                    <tr key={b.household.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-medium">{b.household.name}</td>
                      <td className="px-5 py-3">{b.chargeableDays}</td>
                      <td className="px-5 py-3 text-slate-500">{b.pausedDays}</td>
                      <td className="px-5 py-3 text-slate-500">{b.missedDays}</td>
                      <td className="px-5 py-3">{b.totalDeliveredLitres}</td>
                      <td className="px-5 py-3 font-semibold">{formatINR(b.totalAmount)}</td>
                      <td className="px-5 py-3 text-right">
                        <Button variant="ghost" className="px-2" onClick={() => printInvoice(b.household.id)} aria-label={`Print invoice for ${b.household.name}`}>
                          <Printer size={15} />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 font-semibold text-slate-900">
                    <td className="px-5 py-3">Total</td>
                    <td className="px-5 py-3">{bills.reduce((s, b) => s + b.chargeableDays, 0)}</td>
                    <td className="px-5 py-3">{bills.reduce((s, b) => s + b.pausedDays, 0)}</td>
                    <td className="px-5 py-3">{bills.reduce((s, b) => s + b.missedDays, 0)}</td>
                    <td className="px-5 py-3">{bills.reduce((s, b) => s + b.totalDeliveredLitres, 0)}</td>
                    <td className="px-5 py-3">{formatINR(monthTotal)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
              Bills charge only <b>delivered</b> litres at the price recorded on each delivery (₹56/L). Paused, missed, pending and future deliveries are never billed. Generating twice never duplicates invoices.
            </p>
          </Card>
        </div>
      )}

      {tab === 'analytics' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader title="Subscription distribution" subtitle="Households with upcoming pauses vs active" />
            <div className="h-64 p-4">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusDist} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={3}>
                    {statusDist.map((_, i) => <Cell key={i} fill={PIE_COLORS[i]} />)}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card>
            <CardHeader title="Delivery status — selected month" subtitle={selectedMonth} />
            <div className="h-64 p-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={statusTrend(db.deliveries, selectedMonth, today)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Area type="monotone" dataKey="delivered" stackId="1" stroke="#059669" fill="#059669" fillOpacity={0.7} name="Delivered" />
                  <Area type="monotone" dataKey="missed" stackId="1" stroke="#dc2626" fill="#dc2626" fillOpacity={0.6} name="Missed" />
                  <Area type="monotone" dataKey="paused" stackId="1" stroke="#94a3b8" fill="#94a3b8" fillOpacity={0.5} name="Paused" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader title="Business impact — official baseline vs DairyFlow" subtitle="Transparent calculations; see Business Impact page for full detail" />
            <div className="grid gap-4 p-5 sm:grid-cols-3">
              <ImpactMini label="Billing time before" value="16 hrs/month" sub="2 working days × 8 hrs" />
              <ImpactMini label="Target after" value="0.5 hrs/month" sub="estimated — 30 min review" />
              <ImpactMini label="Potential saving" value="15.5 hrs/mo · 96.9%" sub="186 hrs/year" accent />
            </div>
          </Card>
        </div>
      )}

      {/* Add / edit household modal */}
      <HouseholdModal
        open={showAdd || !!editing}
        household={editing}
        onClose={() => { setShowAdd(false); setEditing(null) }}
        onSubmit={(data) => {
          if (editing) {
            const r = store.updateHousehold(editing.id, data, 'owner')
            setToast(r.ok ? { msg: 'Household updated', tone: 'success' } : { msg: r.error ?? 'Failed', tone: 'error' })
          } else {
            const r = store.addHousehold({ ...data, actor: 'owner' })
            setToast(r.ok ? { msg: 'Household added', tone: 'success' } : { msg: r.error ?? 'Failed', tone: 'error' })
          }
          setShowAdd(false); setEditing(null)
        }}
      />
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </Layout>
  )
}

function ImpactMini({ label, value, sub, accent }: { label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <div className={`rounded-xl p-4 ${accent ? 'bg-brand-600 text-white' : 'bg-slate-50'}`}>
      <p className={`text-xs font-medium ${accent ? 'text-brand-100' : 'text-slate-500'}`}>{label}</p>
      <p className="mt-1 text-xl font-bold">{value}</p>
      <p className={`mt-1 text-xs ${accent ? 'text-brand-100' : 'text-slate-400'}`}>{sub}</p>
    </div>
  )
}

function statusTrend(deliveries: ReturnType<typeof useDatabase>['deliveries'], month: string, today: string) {
  const [y, m] = month.split('-').map(Number)
  const dim = daysInMonth(y, m)
  const data: Array<{ day: number; delivered: number; missed: number; paused: number }> = []
  for (let d = 1; d <= dim; d++) {
    const iso = `${month}-${String(d).padStart(2, '0')}`
    const dayDeliveries = deliveries.filter((x) => x.deliveryDate === iso)
    data.push({
      day: d,
      delivered: dayDeliveries.filter((x) => x.status === 'delivered').length,
      missed: dayDeliveries.filter((x) => x.status === 'missed').length,
      paused: dayDeliveries.filter((x) => x.status === 'paused').length,
    })
  }
  void today
  return data
}

function HouseholdModal({
  open, household, onClose, onSubmit,
}: {
  open: boolean
  household: Household | null
  onClose: () => void
  onSubmit: (data: { name: string; address: string; dailyQuantity: number }) => void
}) {
  const [name, setName] = useState(household?.name ?? '')
  const [address, setAddress] = useState(household?.address ?? '')
  const [qty, setQty] = useState(String(household?.dailyQuantity ?? 1))
  const [error, setError] = useState('')

  // reset when opened for a different household
  const [prevKey, setPrevKey] = useState<string | null>(null)
  const key = household?.id ?? 'new'
  if (open && prevKey !== key) {
    setPrevKey(key)
    setName(household?.name ?? '')
    setAddress(household?.address ?? '')
    setQty(String(household?.dailyQuantity ?? 1))
    setError('')
  }
  if (!open && prevKey !== null) setPrevKey(null)

  return (
    <Modal open={open} onClose={onClose} title={household ? `Edit ${household.name}` : 'Add household'}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          const q = Number(qty)
          if (!name.trim()) { setError('Name is required'); return }
          if (!(q > 0)) { setError('Daily quantity must be greater than 0'); return }
          onSubmit({ name, address, dailyQuantity: q })
        }}
      >
        <Field label="Household name">
          <Input value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <Field label="Address">
          <Input value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
        <Field label="Daily milk quantity (litres)" hint="e.g. 0.5, 1, 1.5, 2">
          <Input type="number" min="0.1" step="0.1" value={qty} onChange={(e) => setQty(e.target.value)} required />
        </Field>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">{household ? 'Save changes' : 'Add household'}</Button>
        </div>
      </form>
    </Modal>
  )
}
