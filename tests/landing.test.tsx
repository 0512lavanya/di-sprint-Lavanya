import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import LandingPage from '../src/pages/LandingPage'

describe('LandingPage', () => {
  it('renders branding, tagline and demo access for three roles', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )
    expect(screen.getByText('DairyFlow')).toBeInTheDocument()
    expect(screen.getByText(/From paper notebooks to intelligent dairy management/i)).toBeInTheDocument()
    expect(screen.getByText('Dairy Owner')).toBeInTheDocument()
    expect(screen.getByText('Customer')).toBeInTheDocument()
    expect(screen.getByText('Delivery Staff')).toBeInTheDocument()
    expect(screen.getByText(/₹56\/L/)).toBeInTheDocument()
  })
})
