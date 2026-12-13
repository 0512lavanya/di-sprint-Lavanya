import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Clock, IndianRupee, ShieldCheck, Gauge, Info } from 'lucide-react'
import { Card, CardHeader, Button, Input, Field, Stat } from '../components/ui'
import { formatINR } from '../lib/dates'
import { computeAllBills } from '../lib/billing'
import type { Household } from '../types'

const BASELINE = {
  households: 180,
  billingHoursBefore: 16, // 2 working days x 8 hours
  disputesPerMonth: 12,
  milkPrice: 56,
}

const TARGET_HOURS = 0.5 // 30 minutes — estimated target, labelled as such

export default function BusinessImpact() {
  const [hourlyCost, setHourlyCost] = useState(150)
  const [bench, setBench] = useState<{ households: number; ms: number; env: string; date: string } | null>(null)
  const [benchRunning, setBenchRunning] = useState(false)

  const hoursSavedMonth = BASELINE.billingHoursBefore - TARGET_HOURS
  const pctReduction = (hoursSavedMonth / BASELINE.billingHoursBefore) * 100
  const hoursSavedYear = hoursSavedMonth * 12
  const monthlyLabourValue = hoursSavedMonth * hourlyCost
  const annualLabourValue = monthlyLabourValue * 12

  // Eight-household full-month simulation (official test case)
  const sim = simulateEightHouseholds()

  const runBenchmark = () => {
    setBenchRunning(true)
    // run on next tick so UI can paint "running" state
    setTimeout(() => {
      const households: Household[] = Array.from({ length: 180 }, (_, i) => ({
        id: `bench-${i}`,
        name: `Synthetic ${i + 1}`,
        userId: null,
        address: 'Benchmark address',
        dailyQuantity: [0.5, 1, 1.5, 2][i % 4],
        subscriptionStatus: 'active',
        createdAt: '',
        updatedAt: '',
      }))
      const deliveries = households.flatMap((h) =>
        Array.from({ length: 31 }, (_, d) => {
          const status: 'delivered' | 'pending' = d < 20 ? 'delivered' : 'pending'
          return {
            id: `${h.id}-${d}`,
            householdId: h.id,
            deliveryDate: `2026-12-${String(d + 1).padStart(2, '0')}`,
            scheduledQuantity: h.dailyQuantity,
            deliveredQuantity: status === 'delivered' ? h.dailyQuantity : 0,
            unitPrice: 56,
            status,
            deliveredAt: null,
            markedBy: null,
            createdAt: '',
          }
        }),
      )
      const t0 = performance.now()
      const bills = computeAllBills(households, deliveries, '2026-12')
      const ms = performance.now() - t0
      setBench({ households: households.length, ms: Math.round(ms * 100) / 100, env: navigator.userAgent.includes('Headless') ? 'CI/headless' : 'Browser (demo)', date: new Date().toISOString().slice(0, 10) })
      void bills
      setBenchRunning(false)
    }, 30)
  }

  return (
    <div className="min-h-screen bg-cream">
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <Link to="/" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><ArrowLeft size={18} /></Link>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Business Impact</h1>
              <p className="text-xs text-slate-500">Gokula Fresh Dairy · transparent before/after calculations</p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        {/* Billing time */}
        <Card>
          <CardHeader title="1. Billing time reduction" subtitle="Official baseline: owner spends 2 working days/month on manual billing" />
          <div className="grid gap-4 p-5 sm:grid-cols-3">
            <Stat label="Before (manual)" value="16 hrs/month" hint="2 days × 8 working hours" icon={<Clock size={18} />} />
            <Stat label="After (DairyFlow)" value="0.5 hrs/month" hint="~30 min review — estimated target, not yet measured" icon={<Gauge size={18} />} />
            <Stat label="Potential saving" value={`${hoursSavedMonth} hrs/mo`} hint={`${hoursSavedYear} hrs/year · ${pctReduction.toFixed(1)}% reduction`} icon={<ShieldCheck size={18} />} />
          </div>
          <div className="border-t border-slate-100 px-5 py-4">
            <Field label={`Labour cost assumption (₹/hour)`} hint="Editable assumption — not an actual payroll figure">
              <Input type="number" min="0" value={hourlyCost} onChange={(e) => setHourlyCost(Number(e.target.value) || 0)} className="w-40" />
            </Field>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Potential monthly labour value</p>
                <p className="text-xl font-bold text-slate-900">{formatINR(monthlyLabourValue)}</p>
                <p className="text-xs text-slate-400">{hoursSavedMonth} hrs × ₹{hourlyCost}/hr</p>
              </div>
              <div className="rounded-xl bg-brand-600 p-4 text-white">
                <p className="text-xs text-brand-100">Potential annual labour value</p>
                <p className="text-xl font-bold">{formatINR(annualLabourValue)}</p>
                <p className="text-xs text-brand-100">{hoursSavedYear} hrs × ₹{hourlyCost}/hr</p>
              </div>
            </div>
            <p className="mt-3 flex items-start gap-2 text-xs text-amber-700">
              <Info size={14} className="mt-0.5 shrink-0" />
              These are <b>estimated potential</b> savings based on the official baseline and an assumed hourly cost.
              They are not measured realised savings.
            </p>
          </div>
        </Card>

        {/* Billing accuracy */}
        <Card>
          <CardHeader title="2. Billing accuracy & disputes" subtitle="Baseline: ~12 billing disputes per month, mostly charges for paused days" />
          <div className="space-y-3 p-5 text-sm text-slate-600">
            <p>
              In the paper process, pause requests arrive by phone/WhatsApp and are frequently missed, so customers
              are billed for days they weren't home. DairyFlow removes this failure mode:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Customers schedule pauses themselves in the portal — the request is recorded instantly.</li>
              <li>Paused days are marked <b>paused</b> in the delivery schedule and are structurally excluded from billing.</li>
              <li>Staff see paused households clearly and cannot accidentally mark them delivered.</li>
              <li>Bills are computed from actual delivered litres at the recorded price — no manual arithmetic.</li>
              <li>Every household can view its running bill and delivery history, reducing "why was I charged?" calls.</li>
            </ul>
            <p className="rounded-lg bg-brand-50 px-4 py-3 text-brand-800">
              <b>Honest claim:</b> the mechanism removes the main dispute cause, but we do not claim disputes drop to
              zero without pilot evidence.
            </p>
          </div>
        </Card>

        {/* ₹616 simulation */}
        <Card>
          <CardHeader title="3. Demonstrable billing improvement" subtitle="Eight-household full-month simulation — December 2026, ₹56/litre" />
          <div className="overflow-x-auto p-5">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase text-slate-400">
                  <th className="py-2 pr-4">Household</th><th className="py-2 pr-4">Qty/day</th>
                  <th className="py-2 pr-4">Pause</th><th className="py-2 pr-4">Chargeable days</th>
                  <th className="py-2 pr-4">Correct bill</th><th className="py-2">Bill w/o pause logic</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {sim.rows.map((r) => (
                  <tr key={r.name}>
                    <td className="py-2.5 pr-4 font-medium">{r.name}</td>
                    <td className="py-2.5 pr-4">{r.qty} L</td>
                    <td className="py-2.5 pr-4 text-slate-500">{r.pause}</td>
                    <td className="py-2.5 pr-4">{r.days}</td>
                    <td className="py-2.5 pr-4 font-semibold">{formatINR(r.correct)}</td>
                    <td className="py-2.5 text-slate-500">{formatINR(r.naive)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-slate-200 font-bold">
                  <td className="py-3 pr-4" colSpan={4}>Total (31-day month)</td>
                  <td className="py-3 pr-4 text-brand-700">{formatINR(sim.totalCorrect)}</td>
                  <td className="py-3 text-slate-500">{formatINR(sim.totalNaive)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 p-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-red-50 p-4">
                <p className="text-xs text-red-600">Incorrect charges without pause logic</p>
                <p className="text-xl font-bold text-red-700">{formatINR(sim.prevented)}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Paused litres correctly excluded</p>
                <p className="text-xl font-bold text-slate-900">{sim.pausedLitres} L</p>
              </div>
              <div className="rounded-xl bg-brand-50 p-4">
                <p className="text-xs text-brand-700">Working</p>
                <p className="text-sm font-medium text-brand-900">Khan 5d×1L×₹56=₹280 · Reddy 3d×2L×₹56=₹336 → ₹616</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-400">
              This ₹616 is a <b>billing accuracy benefit</b> (charges customers should never have paid), not additional dairy revenue.
              Simulation assumes all eligible days delivered; actual elapsed-day billing is visible in the app.
            </p>
          </div>
        </Card>

        {/* Benchmark */}
        <Card>
          <CardHeader
            title="4. Performance benchmark"
            subtitle="Billing 180 synthetic households × 31 days — measures software execution time only"
            action={<Button onClick={runBenchmark} disabled={benchRunning}>{benchRunning ? 'Running…' : 'Run benchmark'}</Button>}
          />
          <div className="p-5 text-sm text-slate-600">
            {bench ? (
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Records processed</p><p className="text-lg font-bold">{bench.households * 31 + bench.households} ({bench.households} households, 5,580 deliveries)</p></div>
                <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Billing calc time</p><p className="text-lg font-bold">{bench.ms} ms</p></div>
                <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Environment</p><p className="text-lg font-bold">{bench.env}</p></div>
                <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Measured on</p><p className="text-lg font-bold">{bench.date}</p></div>
              </div>
            ) : (
              <p>Click "Run benchmark" to compute monthly bills for 180 synthetic households in this browser and measure execution time. This measures only the billing calculation — not human review time.</p>
            )}
            <p className="mt-3 flex items-start gap-2 text-xs text-slate-400">
              <Info size={14} className="mt-0.5 shrink-0" />
              Limitation: in-browser JavaScript timing, single run, demo dataset. A production benchmark should run server-side with repeated trials.
            </p>
          </div>
        </Card>

        <p className="pb-8 text-center text-xs text-slate-400">
          <IndianRupee size={12} className="mr-1 inline" />
          All figures trace to the official sprint baseline (180 households, 2 billing days, ~12 disputes, ₹56/L) and the 8-household demo dataset.
        </p>
      </main>
    </div>
  )
}

// Full-month simulation matching the official expected test cases.
function simulateEightHouseholds() {
  const households = [
    { name: 'Sharma', qty: 1, pauseDays: 0 },
    { name: 'Rao', qty: 0.5, pauseDays: 0 },
    { name: 'Iyer', qty: 2, pauseDays: 0 },
    { name: 'Khan', qty: 1, pauseDays: 5 },
    { name: 'Gowda', qty: 1.5, pauseDays: 0 },
    { name: 'Thomas', qty: 0.5, pauseDays: 0 },
    { name: 'Bhat', qty: 1, pauseDays: 0 },
    { name: 'Reddy', qty: 2, pauseDays: 3 },
  ]
  const price = 56
  const days = 31
  let totalCorrect = 0
  let totalNaive = 0
  let pausedLitres = 0
  const rows = households.map((h) => {
    const chargeable = days - h.pauseDays
    const correct = chargeable * h.qty * price
    const naive = days * h.qty * price
    totalCorrect += correct
    totalNaive += naive
    pausedLitres += h.pauseDays * h.qty
    return {
      name: h.name,
      qty: h.qty,
      pause: h.pauseDays ? `${h.pauseDays} day(s)` : 'None',
      days: chargeable,
      correct: Math.round(correct * 100) / 100,
      naive: Math.round(naive * 100) / 100,
    }
  })
  return {
    rows,
    totalCorrect: Math.round(totalCorrect * 100) / 100,
    totalNaive: Math.round(totalNaive * 100) / 100,
    prevented: Math.round((totalNaive - totalCorrect) * 100) / 100,
    pausedLitres,
  }
}
