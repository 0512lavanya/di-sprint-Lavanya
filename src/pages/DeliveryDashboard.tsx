import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, XCircle, PauseCircle, Search, Truck } from 'lucide-react'
import { Layout } from '../components/Layout'
import { Badge, Button, Card, Input, Toast } from '../components/ui'
import { statusTone } from '../lib/statusTone'
import { useDatabase, store } from '../services/store'
import { clearSession, useSession } from '../lib/session'
import { todayKolkata, formatDateLong, monthOf } from '../lib/dates'
import { deliverySummaryForDate } from '../lib/billing'
import type { DeliveryStatus } from '../types'

export default function DeliveryDashboard() {
  const db = useDatabase()
  const { role } = useSession()
  const navigate = useNavigate()
  const [date, setDate] = useState(todayKolkata())
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'pending' | 'delivered' | 'missed' | 'paused'>('pending')
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null)

  const today = todayKolkata()
  const summary = deliverySummaryForDate(db.deliveries, date)

  const list = useMemo(() => {
    const q = search.trim().toLowerCase()
    return db.deliveries
      .filter((d) => d.deliveryDate === date)
      .filter((d) => {
        const h = db.households.find((x) => x.id === d.householdId)
        if (q && !(h?.name.toLowerCase().includes(q) || h?.address.toLowerCase().includes(q))) return false
        if (filter !== 'all' && d.status !== filter) return false
        return true
      })
      .sort((a, b) => {
        const ha = db.households.find((x) => x.id === a.householdId)?.name ?? ''
        const hb = db.households.find((x) => x.id === b.householdId)?.name ?? ''
        return ha.localeCompare(hb)
      })
  }, [db.deliveries, db.households, date, search, filter])

  const mark = (deliveryId: string, status: 'delivered' | 'missed', name: string) => {
    const r = store.markDelivery(deliveryId, status, 'staff')
    if (r.ok) {
      setToast({ msg: `${name} marked as ${status}`, tone: 'success' })
    } else {
      setToast({ msg: r.error ?? 'Action failed', tone: 'error' })
    }
  }

  const nav = [{ to: '/delivery', label: 'Today\'s route', icon: <Truck size={17} />, end: true }]

  return (
    <Layout
      title="Delivery Staff"
      subtitle={formatDateLong(date)}
      nav={nav}
      roleLabel="Delivery Staff"
      onExit={() => { clearSession(); navigate('/') }}
    >
      {/* Summary strip */}
      <div className="mb-4 grid grid-cols-4 gap-2">
        <MiniStat label="Pending" value={summary.pending} tone="text-amber-600" />
        <MiniStat label="Delivered" value={summary.delivered} tone="text-brand-600" />
        <MiniStat label="Missed" value={summary.missed} tone="text-red-600" />
        <MiniStat label="Paused" value={summary.paused} tone="text-slate-500" />
      </div>

      {/* Controls */}
      <div className="mb-4 space-y-3">
        <div className="flex gap-2">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Delivery date" className="flex-1" />
          {date !== today && (
            <Button variant="secondary" onClick={() => setDate(today)}>Today</Button>
          )}
        </div>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" placeholder="Search household…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search households" />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Filter by status">
          {(['pending', 'delivered', 'missed', 'paused', 'all'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium capitalize transition-colors ${
                filter === f ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Delivery cards — large touch targets */}
      <div className="space-y-3 pb-10">
        {list.length === 0 && (
          <Card className="p-8 text-center text-sm text-slate-500">No deliveries match this filter.</Card>
        )}
        {list.map((d) => {
          const h = db.households.find((x) => x.id === d.householdId)
          const isPaused = d.status === 'paused'
          const isDone = d.status === 'delivered' || d.status === 'missed'
          return (
            <Card key={d.id} className={`p-4 ${isPaused ? 'border-slate-200 bg-slate-50' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-slate-900">{h?.name ?? 'Unknown'}</p>
                  <p className="truncate text-xs text-slate-500">{h?.address}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <Badge tone={statusTone[d.status as DeliveryStatus]}>{d.status}</Badge>
                    <span className="text-sm text-slate-600">{d.scheduledQuantity} L</span>
                  </div>
                </div>
              </div>
              {isPaused ? (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-slate-200/60 px-3 py-2.5 text-sm font-medium text-slate-600">
                  <PauseCircle size={16} /> Paused — do not deliver, no charge applies
                </div>
              ) : isDone ? (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2.5 text-sm text-slate-500">
                  {d.status === 'delivered' ? <CheckCircle2 size={16} className="text-brand-600" /> : <XCircle size={16} className="text-red-500" />}
                  {d.status === 'delivered' ? `Delivered ${d.deliveredQuantity} L` : 'Marked missed'} · {d.markedBy}
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button
                    className="min-h-[52px] text-base"
                    onClick={() => mark(d.id, 'delivered', 'staff')}
                    aria-label={`Mark ${h?.name} delivery as completed`}
                  >
                    <CheckCircle2 size={20} /> Delivered
                  </Button>
                  <Button
                    variant="secondary"
                    className="min-h-[52px] text-base"
                    onClick={() => mark(d.id, 'missed', 'staff')}
                    aria-label={`Mark ${h?.name} delivery as missed`}
                  >
                    <XCircle size={20} /> Missed
                  </Button>
                </div>
              )}
            </Card>
          )
        })}
      </div>
      <span className="hidden">{role}{monthOf(date)}</span>
      {toast && <Toast message={toast.msg} tone={toast.tone} onClose={() => setToast(null)} />}
    </Layout>
  )
}

function MiniStat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <Card className="p-3 text-center">
      <p className={`text-xl font-bold ${tone}`}>{value}</p>
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
    </Card>
  )
}
