import { describe, it, expect, beforeAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import OwnerDashboard from '../src/pages/OwnerDashboard'
import CustomerDashboard from '../src/pages/CustomerDashboard'
import DeliveryDashboard from '../src/pages/DeliveryDashboard'
import { store } from '../src/services/store'
import { setSession } from '../src/lib/session'

beforeAll(() => {
  store.resetDemo()
})

function wrap(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>)
}

describe('dashboards render without crashing', () => {
  it('owner dashboard renders overview stats', () => {
    setSession('owner')
    wrap(<OwnerDashboard />)
    expect(screen.getByText('Owner Dashboard')).toBeInTheDocument()
    expect(screen.getAllByText('Households').length).toBeGreaterThan(0)
  })

  it('customer dashboard renders for a household', () => {
    const hh = store.getState().households[0]
    setSession(`customer:${hh.id}`, hh.id)
    wrap(<CustomerDashboard />)
    expect(screen.getByText('Customer Portal')).toBeInTheDocument()
    expect(screen.getByText(/Daily subscription/)).toBeInTheDocument()
  })

  it('delivery dashboard renders today route', () => {
    setSession('staff')
    wrap(<DeliveryDashboard />)
    expect(screen.getByText("Today's route")).toBeInTheDocument()
  })
})
