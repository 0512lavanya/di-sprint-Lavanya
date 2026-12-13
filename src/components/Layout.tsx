import { useState, type ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { clsx } from 'clsx'
import { Milk, Menu, X, LogOut, Home } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon?: ReactNode
  end?: boolean
}

export function Layout({
  title,
  subtitle,
  nav,
  roleLabel,
  onExit,
  children,
  wide = false,
}: {
  title: string
  subtitle?: string
  nav: NavItem[]
  roleLabel: string
  onExit: () => void
  children: ReactNode
  wide?: boolean
}) {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-5 py-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
          <Milk size={20} />
        </span>
        <div>
          <p className="text-lg font-bold text-slate-900">DairyFlow</p>
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Gokula Fresh Dairy</p>
        </div>
      </div>
      <nav className="mt-2 flex-1 space-y-1 px-3" aria-label="Main navigation">
        {nav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100',
              )
            }
          >
            {item.icon}
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-slate-200 p-3">
        <div className="mb-2 rounded-lg bg-cream px-3 py-2 text-xs text-slate-500">
          Signed in as <span className="font-semibold text-slate-700">{roleLabel}</span>
          <span className="mt-0.5 block text-[10px] text-slate-400">Demo mode — local data</span>
        </div>
        <button
          onClick={() => {
            onExit()
            navigate('/')
          }}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
        >
          <LogOut size={16} /> Exit demo
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-cream">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white lg:block">
        {sidebar}
      </aside>
      {/* Mobile sidebar */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-white shadow-xl">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu size={20} />
            </button>
            <div>
              <h1 className="text-lg font-bold text-slate-900">{title}</h1>
              {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
            </div>
          </div>
          <button
            onClick={() => navigate('/')}
            className="hidden items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-slate-500 hover:bg-slate-100 sm:flex"
          >
            <Home size={15} /> Home
            {open && <X size={16} />}
          </button>
        </header>
        <main className={clsx('mx-auto p-4 lg:p-8', wide ? 'max-w-[1400px]' : 'max-w-6xl')}>{children}</main>
      </div>
    </div>
  )
}
