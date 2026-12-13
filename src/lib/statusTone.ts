import type { BadgeTone } from '../components/ui'

export const statusTone: Record<string, BadgeTone> = {
  delivered: 'green',
  pending: 'amber',
  missed: 'red',
  paused: 'slate',
  active: 'green',
  scheduled: 'blue',
  completed: 'green',
  cancelled: 'slate',
  generated: 'blue',
  paid: 'green',
}
