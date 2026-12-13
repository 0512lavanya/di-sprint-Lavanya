import { Link } from 'react-router-dom'
import {
  Milk, ClipboardList, Smartphone, BarChart3, PauseCircle, ReceiptIndianRupee,
  CheckCircle2, Users, ArrowRight, ShieldCheck,
} from 'lucide-react'
import { Card } from '../components/ui'
import { setSession } from '../lib/session'
import { useDatabase } from '../services/store'
import { useNavigate } from 'react-router-dom'
import { useState } from 'react'

const features = [
  { icon: <PauseCircle size={22} />, title: 'Pause & resume portal', text: 'Customers schedule pauses themselves — no more missed WhatsApp messages.' },
  { icon: <Smartphone size={22} />, title: 'Mobile delivery app', text: 'Staff mark deliveries with big touch-friendly buttons, even on cheap phones.' },
  { icon: <ReceiptIndianRupee size={22} />, title: 'Automatic billing', text: 'Bills are computed from actual delivered litres — paused days are never charged.' },
  { icon: <BarChart3 size={22} />, title: 'Owner analytics', text: 'Completion trends, billing summaries and subscription distribution in one place.' },
]

export default function LandingPage() {
  const db = useDatabase()
  const navigate = useNavigate()
  const [hh, setHh] = useState(db.households[0]?.id ?? '')

  const enter = (role: 'owner' | 'staff', householdId?: string) => {
    setSession(role, householdId)
    navigate(role === 'owner' ? '/owner' : role === 'staff' ? '/delivery' : '/customer')
  }
  const enterCustomer = () => {
    if (!hh) return
    setSession(`customer:${hh}`, hh)
    navigate('/customer')
  }

  return (
    <div className="min-h-screen bg-cream">
      {/* Nav */}
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
              <Milk size={20} />
            </span>
            <span className="text-xl font-bold text-slate-900">DairyFlow</span>
          </div>
          <nav className="flex items-center gap-4 text-sm">
            <Link to="/impact" className="text-slate-600 hover:text-brand-700">Business Impact</Link>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">Demo mode</span>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 text-center">
        <span className="inline-flex items-center gap-2 rounded-full bg-brand-100 px-4 py-1.5 text-sm font-medium text-brand-800">
          <ShieldCheck size={15} /> Built for Gokula Fresh Dairy · Vijayanagar, Mysuru
        </span>
        <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          From paper notebooks to intelligent dairy management
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-600">
          DairyFlow digitizes milk delivery tracking, customer pauses and monthly billing for a
          180-household dairy — so deliveries are never missed and bills are never wrong.
        </p>
      </section>

      {/* Problem */}
      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: <ClipboardList size={20} />, stat: '180', label: 'households on daily milk subscriptions' },
            { icon: <ReceiptIndianRupee size={20} />, stat: '2 days', label: 'spent every month on manual billing' },
            { icon: <PauseCircle size={20} />, stat: '~12', label: 'billing disputes every month' },
            { icon: <Milk size={20} />, stat: '₹56/L', label: 'milk price, billed manually in notebooks' },
          ].map((s) => (
            <Card key={s.label} className="p-5 text-center">
              <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-500">{s.icon}</div>
              <p className="text-2xl font-bold text-slate-900">{s.stat}</p>
              <p className="mt-1 text-sm text-slate-500">{s.label}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-4 pb-16">
        <h2 className="text-center text-2xl font-bold text-slate-900">How DairyFlow helps</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <Card key={f.title} className="p-5">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">{f.icon}</div>
              <h3 className="font-semibold text-slate-900">{f.title}</h3>
              <p className="mt-1 text-sm text-slate-500">{f.text}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Demo access */}
      <section className="mx-auto max-w-6xl px-4 pb-20">
        <Card className="overflow-hidden">
          <div className="border-b border-slate-100 bg-brand-700 px-6 py-5 text-white">
            <h2 className="text-xl font-bold">Try the live demo</h2>
            <p className="mt-1 text-sm text-brand-100">
              No signup needed. Pick a role — all three dashboards share the same live data.
            </p>
          </div>
          <div className="grid gap-6 p-6 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-200 p-5">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white"><Users size={20} /></div>
              <h3 className="font-semibold text-slate-900">Dairy Owner</h3>
              <p className="mt-1 text-sm text-slate-500">Households, deliveries, monthly billing and analytics.</p>
              <button onClick={() => enter('owner')} className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">
                Open owner dashboard <ArrowRight size={15} />
              </button>
            </div>
            <div className="rounded-xl border border-slate-200 p-5">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white"><Milk size={20} /></div>
              <h3 className="font-semibold text-slate-900">Customer</h3>
              <p className="mt-1 text-sm text-slate-500">View bill, deliveries and schedule pauses.</p>
              <div className="mt-4 flex gap-2">
                <select
                  aria-label="Choose household"
                  value={hh}
                  onChange={(e) => setHh(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 px-2 py-2 text-sm"
                >
                  {db.households.map((h) => (
                    <option key={h.id} value={h.id}>Household {h.name}</option>
                  ))}
                </select>
                <button onClick={enterCustomer} disabled={!hh} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
                  Open
                </button>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 p-5">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white"><Smartphone size={20} /></div>
              <h3 className="font-semibold text-slate-900">Delivery Staff</h3>
              <p className="mt-1 text-sm text-slate-500">Mobile-friendly daily delivery list with one-tap status.</p>
              <button onClick={() => enter('staff')} className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">
                Open delivery app <ArrowRight size={15} />
              </button>
            </div>
          </div>
          <div className="border-t border-slate-100 bg-slate-50 px-6 py-4 text-center text-xs text-slate-500">
            <CheckCircle2 size={13} className="mr-1 inline text-brand-600" />
            Demo data: 8 fictional households · December 2026 · ₹56/litre · changes sync instantly across all roles.
          </div>
        </Card>
      </section>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-sm text-slate-400">
        DairyFlow — Digital Innovators Summer AI Internship 2027 · Brief 2: Gokula Fresh Dairy
      </footer>
    </div>
  )
}
