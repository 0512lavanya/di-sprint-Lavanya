import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import LandingPage from './pages/LandingPage'
import OwnerDashboard from './pages/OwnerDashboard'
import CustomerDashboard from './pages/CustomerDashboard'
import DeliveryDashboard from './pages/DeliveryDashboard'
import BusinessImpact from './pages/BusinessImpact'
import { useSession } from './lib/session'
import type { ReactNode } from 'react'

function RequireRole({ allow, children }: { allow: (role: string | null) => boolean; children: ReactNode }) {
  const { role } = useSession()
  if (!role || !allow(role)) return <Navigate to="/" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/owner"
          element={
            <RequireRole allow={(r) => r === 'owner'}>
              <OwnerDashboard />
            </RequireRole>
          }
        />
        <Route
          path="/customer"
          element={
            <RequireRole allow={(r) => !!r && r.startsWith('customer:')}>
              <CustomerDashboard />
            </RequireRole>
          }
        />
        <Route
          path="/delivery"
          element={
            <RequireRole allow={(r) => r === 'staff'}>
              <DeliveryDashboard />
            </RequireRole>
          }
        />
        <Route path="/impact" element={<BusinessImpact />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
