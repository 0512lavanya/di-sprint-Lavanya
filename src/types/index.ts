export type Role = 'owner' | 'customer' | 'staff'

export type SubscriptionStatus = 'active' | 'paused'

export type DeliveryStatus = 'pending' | 'delivered' | 'missed' | 'paused'

export type PauseStatus = 'scheduled' | 'active' | 'completed' | 'cancelled'

export type InvoiceStatus = 'generated' | 'paid'

export interface Household {
  id: string
  name: string
  userId: string | null
  address: string
  dailyQuantity: number // litres per day
  subscriptionStatus: SubscriptionStatus
  createdAt: string
  updatedAt: string
}

export interface PauseRequest {
  id: string
  householdId: string
  startDate: string // ISO yyyy-mm-dd, inclusive
  endDate: string // ISO yyyy-mm-dd, inclusive
  status: PauseStatus
  reason?: string
  createdAt: string
  updatedAt: string
}

export interface Delivery {
  id: string
  householdId: string
  deliveryDate: string // ISO yyyy-mm-dd
  scheduledQuantity: number
  deliveredQuantity: number
  unitPrice: number // INR per litre at time of scheduling
  status: DeliveryStatus
  deliveredAt: string | null
  markedBy: string | null
  createdAt: string
}

export interface Invoice {
  id: string
  householdId: string
  billingMonth: string // yyyy-mm
  totalDeliveredLitres: number
  chargeableDays: number
  pausedDays: number
  missedDays: number
  totalAmount: number // INR, paise-precise stored as number rounded to 2dp
  status: InvoiceStatus
  generatedAt: string
}

export interface Settings {
  milkPricePerLitre: number
  currency: string
  timezone: string
  updatedAt: string
}

export interface AuditLog {
  id: string
  actorId: string
  action: string
  entityType: string
  entityId: string
  createdAt: string
}

export interface Database {
  households: Household[]
  pauseRequests: PauseRequest[]
  deliveries: Delivery[]
  invoices: Invoice[]
  settings: Settings
  auditLogs: AuditLog[]
}

export type RoleContext = 'owner' | 'staff' | `customer:${string}`
