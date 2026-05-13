'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { formatCurrency, formatDate, getBillPlanLabel, getPlanTypeIcon } from '@/lib/utils'

// ─── Types ──────────────────────────────────────────────────────────────────────

interface PaymentMethod {
  id: string; last4: string; brand: string; expMonth: number | null; expYear: number | null
  isDefault: boolean; cardType: string; isEcheck: boolean; eCheckRoutingNumber: string | null
}

interface AutoPaySetting {
  id: string; autopayStatus: string; billPlanCode: string | null; authorizationToken: string | null
  authorizedAt: string | null; enabled: boolean
  paymentMethod: PaymentMethod
}

interface Policy {
  id: string; policyNumber: string; status: string; renewalDate: string
  minimumDue: number; currentBalance: number; paymentInTransit: number
  plan: { id: string; name: string; type: string; premium: number; productCode: string | null; stateRestriction: string | null }
  autoPaySetting: AutoPaySetting | null
  billingHistory: { id: string; amount: number; status: string; description: string | null; paidAt: string | null; createdAt: string }[]
}

interface Member {
  id: string; firstName: string; lastName: string; email: string; phone: string | null
  state: string | null; eligibilityStatus: number
  paymentMethods: PaymentMethod[]
  policies: Policy[]
}

// ─── Helpers ────────────────────────────────────────────────────────────────────

function autopayBadge(status: string) {
  if (status === 'ENROLLED')
    return <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded-full"><span className="w-1.5 h-1.5 rounded-full bg-green-500" />Enrolled</span>
  if (status === 'PENDING')
    return <span className="inline-flex items-center gap-1 text-xs font-medium text-yellow-700 bg-yellow-50 border border-yellow-200 px-2 py-0.5 rounded-full"><span className="w-1.5 h-1.5 rounded-full bg-yellow-500 animate-pulse" />Pending</span>
  return <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 bg-gray-100 border border-gray-200 px-2 py-0.5 rounded-full">Not Enrolled</span>
}

function methodLabel(pm: PaymentMethod) {
  if (pm.isEcheck) return `eCheck •••• ${pm.last4}`
  const brand = pm.brand.charAt(0).toUpperCase() + pm.brand.slice(1)
  return `${brand} •••• ${pm.last4}${pm.expMonth ? ` ${pm.expMonth}/${pm.expYear}` : ''}`
}

// ─── Product Card ────────────────────────────────────────────────────────────────

function ProductCard({
  policy,
  member,
  recentMethodId,
  onProcessed,
}: {
  policy: Policy
  member: Member
  recentMethodId: string | null
  onProcessed: (methodId: string) => void
}) {
  const { accessToken } = useAuth()
  const router = useRouter()

  const [paymentOption, setPaymentOption] = useState<'autopay' | 'onetime' | ''>('')
  const [amount, setAmount] = useState('0.00')
  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    recentMethodId ?? policy.autoPaySetting?.paymentMethod.id ?? member.paymentMethods[0]?.id ?? ''
  )
  const [newEcheck, setNewEcheck] = useState(false)
  const [routingNumber, setRoutingNumber] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [processing, setProcessing] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [authUrl, setAuthUrl] = useState<string | null>(null)
  const [currentAutopay, setCurrentAutopay] = useState(policy.autoPaySetting)

  // When a recent method is passed in from a sibling card, pre-select it
  useEffect(() => {
    if (recentMethodId && recentMethodId !== selectedMethodId) {
      setSelectedMethodId(recentMethodId)
    }
  }, [recentMethodId])

  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` }

  async function handleProcess() {
    if (!paymentOption) { setMessage({ type: 'error', text: 'Please select a payment option.' }); return }
    setProcessing(true)
    setMessage(null)

    try {
      const pmId = newEcheck ? '' : selectedMethodId
      const amt = parseFloat(amount) || 0

      // Step 1: Process payment (if amount > 0 or one-time)
      if (paymentOption === 'onetime' && amt > 0) {
        const res = await fetch('/api/payment', {
          method: 'POST', headers,
          body: JSON.stringify({
            policyId: policy.id, memberId: member.id,
            amount: amt, paymentMethodId: pmId,
            paymentType: 'ONE_TIME',
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)
        onProcessed(pmId)
      }

      // Step 2: Setup autopay if selected
      if (paymentOption === 'autopay') {
        const body: Record<string, unknown> = {
          policyId: policy.id, memberId: member.id,
          paymentMethodId: pmId,
        }
        if (newEcheck) {
          body.paymentMethodId = ''
          body.newEcheck = { routingNumber, accountLast4: accountNumber.slice(-4) }
        }
        const res = await fetch('/api/autopay/setup', { method: 'POST', headers, body: JSON.stringify(body) })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)
        setCurrentAutopay({ ...data.setting, paymentMethod: data.paymentMethod })
        setAuthUrl(data.authUrl)
        if (!newEcheck && pmId) onProcessed(pmId)
        setMessage({ type: 'success', text: 'AutoPay setup initiated — awaiting customer authorization.' })
      } else {
        setMessage({ type: 'success', text: amt > 0 ? `Payment of ${formatCurrency(amt)} processed successfully.` : 'Payment processed.' })
        setTimeout(() => router.push(`/${member.id}/wrap-up`), 800)
      }
    } catch (err: unknown) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Processing failed' })
    } finally {
      setProcessing(false)
    }
  }

  async function handleResend() {
    try {
      const res = await fetch(`/api/autopay/resend/${policy.id}`, { method: 'POST', headers })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setAuthUrl(data.authUrl)
      setMessage({ type: 'success', text: 'New authorization link generated.' })
    } catch (err: unknown) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to resend' })
    }
  }

  const autopayStatus = currentAutopay?.autopayStatus ?? 'NOT_ENROLLED'
  const canProcess = paymentOption !== ''
  const blocked = member.eligibilityStatus === 4

  return (
    <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden flex-1 min-w-0">
      {/* Card header */}
      <div className="bg-[#1a5ea8] text-white px-4 py-2.5 flex items-center gap-2">
        <span className="text-base">{getPlanTypeIcon(policy.plan.type)}</span>
        <span className="font-semibold text-sm">{policy.plan.name}</span>
      </div>

      <div className="p-4 space-y-3 text-sm">
        {/* Policy info */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
          <div><span className="text-gray-400">Policy #: </span><span className="font-mono font-medium">{policy.policyNumber}</span></div>
          <div><span className="text-gray-400">Product Status: </span><span className="font-medium capitalize">{policy.status.toLowerCase()}</span></div>
          <div><span className="text-gray-400">Expiration Date: </span><span className="font-medium">{formatDate(policy.renewalDate)}</span></div>
          <div><span className="text-gray-400">Due Date: </span><span className="font-medium text-gray-500">—</span></div>
        </div>

        {/* Payment in transit */}
        {policy.paymentInTransit > 0 && (
          <div className="text-xs bg-blue-50 border border-blue-200 rounded px-3 py-2 text-blue-700">
            Payment in Transit: <span className="font-semibold">{formatCurrency(policy.paymentInTransit)}</span>
          </div>
        )}

        <hr className="border-gray-100" />

        {/* AutoPay status */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-gray-400">Auto pay status:</span>
            {autopayBadge(autopayStatus)}
          </div>
          <div>
            {currentAutopay && (
              <>
                <span className="text-gray-400">Auto pay method: </span>
                <span className="font-medium">{methodLabel(currentAutopay.paymentMethod)}</span>
              </>
            )}
          </div>
          <div><span className="text-gray-400">Bill plan: </span><span className="font-medium">{getBillPlanLabel(currentAutopay?.billPlanCode)}</span></div>
          <div><span className="text-gray-400">Minimum Due: </span><span className="font-medium">{formatCurrency(policy.minimumDue)}</span></div>
          <div className="col-span-2"><span className="text-gray-400">Current Balance: </span><span className="font-semibold text-gray-900">{formatCurrency(policy.currentBalance)}</span></div>
        </div>

        <hr className="border-gray-100" />

        {/* Blocked warning */}
        {blocked && (
          <div className="bg-red-50 border border-red-200 rounded px-3 py-2 text-xs text-red-700 font-medium">
            ⛔ Member account blocked (eligibilityStatus=4). Payments and autopay setup are disabled.
          </div>
        )}

        {!blocked && (
          <>
            {/* Payment options */}
            <div>
              <p className="text-xs font-medium text-gray-600 mb-2">Payment Option <span className="text-red-500">*</span></p>
              <div className="flex gap-4">
                {['autopay', 'onetime'].map(opt => (
                  <label key={opt} className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name={`opt-${policy.id}`}
                      value={opt}
                      checked={paymentOption === opt}
                      onChange={() => setPaymentOption(opt as 'autopay' | 'onetime')}
                      className="accent-[#1a5ea8]"
                    />
                    {opt === 'autopay' ? 'Manage Auto Pay' : 'One Time Payment'}
                  </label>
                ))}
              </div>
            </div>

            {/* Payment amount */}
            {paymentOption === 'onetime' && (
              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1">Payment Amount <span className="text-red-500">*</span></label>
                <select
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1a5ea8]"
                >
                  <option value="0.00">$0.00</option>
                  {policy.minimumDue > 0 && <option value={policy.minimumDue.toFixed(2)}>Minimum Due — {formatCurrency(policy.minimumDue)}</option>}
                  {policy.currentBalance > 0 && <option value={policy.currentBalance.toFixed(2)}>Full Balance — {formatCurrency(policy.currentBalance)}</option>}
                  <option value="1.00">$1.00</option>
                  <option value="custom">Custom…</option>
                </select>
              </div>
            )}

            {/* Payment method */}
            {paymentOption && (
              <div>
                <label className="text-xs font-medium text-gray-600 block mb-1">Payment Method <span className="text-red-500">*</span></label>
                <select
                  value={newEcheck ? 'echeck_new' : selectedMethodId}
                  onChange={e => {
                    if (e.target.value === 'echeck_new') { setNewEcheck(true); setSelectedMethodId('') }
                    else { setNewEcheck(false); setSelectedMethodId(e.target.value) }
                  }}
                  className="w-full border border-gray-300 rounded px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1a5ea8]"
                >
                  {member.paymentMethods.map(pm => (
                    <option key={pm.id} value={pm.id}>
                      {pm.isDefault ? 'Recent: ' : ''}{methodLabel(pm)}
                    </option>
                  ))}
                  <option value="echeck_new">New Electronic Check</option>
                </select>

                {newEcheck && (
                  <div className="mt-2 space-y-2">
                    <input
                      type="text"
                      placeholder="Routing number (9 digits)"
                      maxLength={9}
                      value={routingNumber}
                      onChange={e => setRoutingNumber(e.target.value.replace(/\D/g, ''))}
                      className="w-full border border-gray-300 rounded px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1a5ea8]"
                    />
                    <input
                      type="text"
                      placeholder="Account number"
                      value={accountNumber}
                      onChange={e => setAccountNumber(e.target.value.replace(/\D/g, ''))}
                      className="w-full border border-gray-300 rounded px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1a5ea8]"
                    />
                  </div>
                )}
              </div>
            )}

            {message && (
              <div className={`text-xs px-3 py-2 rounded border ${message.type === 'success' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
                {message.text}
              </div>
            )}

            {/* Auth link display */}
            {authUrl && (
              <div className="bg-blue-50 border border-blue-200 rounded px-3 py-2 text-xs text-blue-800">
                <p className="font-medium mb-1">Send this authorization link to the customer:</p>
                <a href={authUrl} target="_blank" rel="noopener noreferrer" className="break-all underline hover:text-blue-900">{authUrl}</a>
              </div>
            )}

            {/* Buttons */}
            <div className="flex flex-col gap-2">
              <button
                onClick={handleProcess}
                disabled={!canProcess || processing}
                className="w-full bg-[#1a5ea8] hover:bg-[#154d8e] disabled:bg-gray-300 disabled:cursor-not-allowed text-white text-xs font-medium py-2 rounded transition-colors"
              >
                {processing ? 'Processing…' : 'Process'}
              </button>

              {(autopayStatus === 'PENDING' || authUrl) && (
                <button
                  onClick={handleResend}
                  className="w-full border border-[#1a5ea8] text-[#1a5ea8] hover:bg-blue-50 text-xs font-medium py-2 rounded transition-colors"
                >
                  Resend Authorization
                </button>
              )}
            </div>
          </>
        )}

        {/* Recent billing */}
        {policy.billingHistory.length > 0 && (
          <div className="pt-1">
            <p className="text-xs text-gray-400 font-medium mb-1">Recent payments</p>
            {policy.billingHistory.slice(0, 3).map(b => (
              <div key={b.id} className="flex justify-between text-xs py-1 border-b border-gray-50 last:border-0">
                <span className="text-gray-500 truncate">{formatDate(b.paidAt ?? b.createdAt)}</span>
                <span className="font-medium text-gray-800 ml-2">{formatCurrency(b.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Main EPC Page ───────────────────────────────────────────────────────────────

export default function EpcMemberPage() {
  const { accessToken } = useAuth()
  const params = useParams()
  const memberId = params.memberId as string

  const [member, setMember] = useState<Member | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [recentMethodId, setRecentMethodId] = useState<string | null>(null)

  const loadMember = useCallback(async () => {
    if (!accessToken) return
    try {
      const res = await fetch(`/api/members/${memberId}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setMember(data.member)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load member')
    } finally {
      setLoading(false)
    }
  }, [accessToken, memberId])

  useEffect(() => { loadMember() }, [loadMember])

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#1a5ea8]" />
    </div>
  )

  if (error || !member) return (
    <div className="text-center py-16 text-red-600 text-sm">{error || 'Member not found'}</div>
  )

  const eligLabels: Record<number, { label: string; color: string }> = {
    0: { label: 'Active', color: 'bg-green-50 text-green-700 border-green-200' },
    4: { label: 'Blocked', color: 'bg-red-50 text-red-700 border-red-200' },
  }
  const elig = eligLabels[member.eligibilityStatus] ?? { label: `Status ${member.eligibilityStatus}`, color: 'bg-yellow-50 text-yellow-700 border-yellow-200' }

  return (
    <div className="max-w-6xl mx-auto">
      {/* Member header */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm px-5 py-3 mb-5 flex items-center gap-4">
        <div className="w-10 h-10 rounded-full bg-[#1a5ea8] flex items-center justify-center text-white font-semibold text-sm flex-shrink-0">
          {member.firstName[0]}{member.lastName[0]}
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <p className="font-semibold text-gray-900">{member.firstName} {member.lastName}</p>
            <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${elig.color}`}>{elig.label}</span>
          </div>
          <p className="text-xs text-gray-500">{member.email} {member.phone ? `· ${member.phone}` : ''} {member.state ? `· ${member.state}` : ''}</p>
        </div>
        <button
          onClick={loadMember}
          className="text-xs text-[#1a5ea8] border border-[#1a5ea8] hover:bg-blue-50 px-3 py-1.5 rounded transition-colors"
        >
          ↻ Refresh
        </button>
      </div>

      {/* Product cards grid */}
      {member.policies.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center text-sm text-gray-400">
          No active policies found for this member.
        </div>
      ) : (
        <div className="flex gap-4 flex-wrap">
          {member.policies.map(policy => (
            <div key={policy.id} className="flex-1 min-w-[300px] max-w-[400px]">
              <ProductCard
                policy={policy}
                member={member}
                recentMethodId={recentMethodId}
                onProcessed={setRecentMethodId}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
