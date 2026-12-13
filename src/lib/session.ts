import { useSyncExternalStore } from 'react'

export type SessionRole = 'owner' | 'staff' | `customer:${string}`

const ROLE_KEY = 'dairyflow-role'
const HH_KEY = 'dairyflow-household'

type Listener = () => void
const listeners = new Set<Listener>()

function emit() {
  listeners.forEach((l) => l())
}

export function getSessionRole(): SessionRole | null {
  try {
    const v = localStorage.getItem(ROLE_KEY)
    return (v as SessionRole) ?? null
  } catch {
    return null
  }
}

export function getSessionHousehold(): string | null {
  try {
    return localStorage.getItem(HH_KEY)
  } catch {
    return null
  }
}

export function setSession(role: SessionRole, householdId?: string) {
  try {
    localStorage.setItem(ROLE_KEY, role)
    if (householdId) localStorage.setItem(HH_KEY, householdId)
    else if (role !== 'owner' && !role.startsWith('customer:')) localStorage.removeItem(HH_KEY)
    emit()
  } catch {
    // ignore
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(ROLE_KEY)
    localStorage.removeItem(HH_KEY)
    emit()
  } catch {
    // ignore
  }
}

function subscribe(fn: Listener) {
  listeners.add(fn)
  window.addEventListener('storage', fn)
  return () => {
    listeners.delete(fn)
    window.removeEventListener('storage', fn)
  }
}

export function useSession(): { role: SessionRole | null; householdId: string | null } {
  const role = useSyncExternalStore(subscribe, getSessionRole, () => null)
  const householdId = useSyncExternalStore(subscribe, getSessionHousehold, () => null)
  return { role, householdId }
}
