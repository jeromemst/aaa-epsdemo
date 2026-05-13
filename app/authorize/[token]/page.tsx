'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { formatDate } from '@/lib/utils'

interface AutopaySetting {
  id: string
  autopayStatus: string
  billPlanCode: string | null
  paymentMethod: {
    last4: string; brand: string; expMonth: number | null; expYear: number | null; isEcheck: boolean
  }
  policy: {
    policyNumber: string
    plan: { name: string; type: string }
  }
  member: { firstName: string; lastName: string; email: string }
}

function methodLabel(pm: AutopaySetting['paymentMethod']) {
  if (pm.isEcheck) return `eCheck •••• ${pm.last4}`
  const brand = pm.brand.charAt(0).toUpperCase() + pm.brand.slice(1)
  return `${brand} •••• ${pm.last4}${pm.expMonth ? ` (${pm.expMonth}/${pm.expYear})` : ''}`
}

export default function AuthorizePage() {
  const params = useParams()
  const token = params.token as string

  const [setting, setSetting] = useState<AutopaySetting | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [confirmed, setConfirmed] = useState(false)

  useEffect(() => {
    fetch(`/api/autopay/authorize/${token}`)
      .then(r => r.json())
      .then(data => {
        if (data.error) setError(data.alreadyEnrolled ? 'already_enrolled' : data.error)
        else setSetting(data.setting)
      })
      .catch(() => setError('Failed to load authorization details.'))
      .finally(() => setLoading(false))
  }, [token])

  async function handleConfirm() {
    setConfirming(true)
    try {
      const res = await fetch(`/api/autopay/authorize/${token}`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setConfirmed(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Confirmation failed')
    } finally {
      setConfirming(false)
    }
  }

  if (loading) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#1a5ea8]" />
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
      {/* Header */}
      <div className="w-full max-w-md mb-4">
        <div className="bg-[#1a5ea8] rounded-t-xl px-5 py-3 flex items-center gap-3">
          <div className="w-8 h-8 bg-white rounded flex items-center justify-center">
            <span className="text-[#1a5ea8] font-bold text-xs">AAA</span>
          </div>
          <div>
            <p className="text-white font-semibold text-sm">AutoPay Enrollment</p>
            <p className="text-blue-200 text-xs">Secure customer authorization</p>
          </div>
        </div>
      </div>

      <div className="bg-white w-full max-w-md rounded-b-xl shadow-lg p-6">
        {/* Already enrolled */}
        {error === 'already_enrolled' && (
          <div className="text-center py-6">
            <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-7 h-7 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="font-semibold text-gray-900 mb-2">Already Enrolled</h2>
            <p className="text-sm text-gray-500">This policy is already enrolled in AutoPay.</p>
          </div>
        )}

        {/* Error */}
        {error && error !== 'already_enrolled' && (
          <div className="text-center py-6">
            <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-7 h-7 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h2 className="font-semibold text-gray-900 mb-2">Link Not Found</h2>
            <p className="text-sm text-gray-500">{error}</p>
          </div>
        )}

        {/* Confirmed */}
        {confirmed && setting && (
          <div className="text-center py-6">
            <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-7 h-7 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="font-semibold text-gray-900 mb-1">AutoPay Enrollment Confirmed!</h2>
            <p className="text-sm text-gray-500 mb-6">
              Thank you, {setting.member.firstName}. You are now enrolled in AutoPay for:
            </p>
            <div className="bg-gray-50 rounded-lg p-4 text-left text-sm space-y-2 mb-4">
              <div className="flex justify-between">
                <span className="text-gray-500">Policy</span>
                <span className="font-medium font-mono">{setting.policy.policyNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Plan</span>
                <span className="font-medium">{setting.policy.plan.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Payment method</span>
                <span className="font-medium">{methodLabel(setting.paymentMethod)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Enrolled on</span>
                <span className="font-medium">{formatDate(new Date().toISOString())}</span>
              </div>
            </div>
            <p className="text-xs text-gray-400">A confirmation email has been sent to {setting.member.email}.</p>
          </div>
        )}

        {/* Authorization form */}
        {!error && !confirmed && setting && (
          <>
            <h2 className="font-semibold text-gray-900 mb-1">AutoPay Authorization</h2>
            <p className="text-sm text-gray-500 mb-5">
              Hi {setting.member.firstName}, please review the details below and confirm your AutoPay enrollment.
            </p>

            <div className="bg-gray-50 rounded-lg p-4 text-sm space-y-3 mb-5 border border-gray-200">
              <div className="flex justify-between">
                <span className="text-gray-500">Policy</span>
                <span className="font-medium font-mono">{setting.policy.policyNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Plan</span>
                <span className="font-medium">{setting.policy.plan.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Payment method</span>
                <div className="flex items-center gap-2">
                  <span className="text-lg">{setting.paymentMethod.isEcheck ? '🏦' : '💳'}</span>
                  <span className="font-medium">{methodLabel(setting.paymentMethod)}</span>
                </div>
              </div>
            </div>

            <p className="text-xs text-gray-500 mb-5 leading-relaxed">
              By clicking <strong>Confirm AutoPay</strong>, you authorize automatic payments for the above policy using the payment method shown. You can cancel at any time by contacting your agent.
            </p>

            <button
              onClick={handleConfirm}
              disabled={confirming}
              className="w-full bg-[#1a5ea8] hover:bg-[#154d8e] disabled:opacity-50 text-white font-semibold py-3 rounded-lg text-sm transition-colors"
            >
              {confirming ? 'Confirming…' : 'Confirm AutoPay Enrollment'}
            </button>

            <button
              onClick={() => setError('User declined authorization')}
              className="w-full mt-3 text-gray-400 hover:text-gray-600 text-sm py-2 transition-colors"
            >
              Decline
            </button>
          </>
        )}
      </div>
    </div>
  )
}
