import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(amount: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount)
}

export function formatDate(date: string | Date | null | undefined) {
  if (!date) return '—'
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function getBillPlanLabel(code: string | null | undefined) {
  if (!code) return '—'
  if (code === 'EAC') return 'Autopay with CC'
  if (code === 'EAH') return 'Autopay with ACH'
  return code
}

export function getAutopayStatusColor(status: string) {
  if (status === 'ENROLLED') return 'text-green-700 bg-green-50 border-green-200'
  if (status === 'PENDING') return 'text-yellow-700 bg-yellow-50 border-yellow-200'
  return 'text-gray-500 bg-gray-100 border-gray-200'
}

export function generateToken(): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
  return Array.from({ length: 32 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

export function getPlanTypeIcon(type: string) {
  switch (type) {
    case 'AUTO': return '🚗'
    case 'HOME': return '🏠'
    case 'LIFE': return '❤️'
    case 'HEALTH': return '🏥'
    default: return '📋'
  }
}
