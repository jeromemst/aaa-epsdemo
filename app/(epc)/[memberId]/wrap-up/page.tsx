'use client'

import { useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'

export default function WrapUpPage() {
  const { accessToken, agent } = useAuth()
  const router = useRouter()
  const params = useParams()
  const memberId = params.memberId as string

  const [channel, setChannel] = useState<'email' | 'sms'>('email')
  const [contactValue, setContactValue] = useState('')
  const [updateProfile, setUpdateProfile] = useState(false)
  const [receiptSent, setReceiptSent] = useState(false)
  const [authSent, setAuthSent] = useState(false)
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` }

  async function handleSendAuth() {
    setSending(true)
    setMessage(null)
    try {
      await fetch('/api/receipt', {
        method: 'POST', headers,
        body: JSON.stringify({ memberId, method: `auth_${channel}` }),
      })
      setAuthSent(true)
      setMessage({ type: 'success', text: `AutoPay authorization ${channel === 'email' ? 'email' : 'SMS'} sent successfully.` })
    } catch {
      setMessage({ type: 'error', text: 'Failed to send. Please try again.' })
    } finally {
      setSending(false)
    }
  }

  async function handleSendReceipt(via: 'email' | 'print') {
    try {
      await fetch('/api/receipt', {
        method: 'POST', headers,
        body: JSON.stringify({ memberId, method: via }),
      })
      setReceiptSent(true)
      setMessage({ type: 'success', text: via === 'email' ? 'Receipt emailed to the customer.' : 'Receipt sent to printer.' })
      if (via === 'print') window.print()
    } catch {
      setMessage({ type: 'error', text: 'Failed to send receipt.' })
    }
  }

  return (
    <div className="max-w-xl mx-auto">
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        {/* Header */}
        <div className="bg-[#1a5ea8] text-white px-5 py-3">
          <p className="font-semibold text-sm">Wrap-up</p>
          <p className="text-blue-200 text-xs">Complete the transaction and send notifications</p>
        </div>

        <div className="p-6 space-y-6">
          {message && (
            <div className={`px-4 py-3 rounded-lg text-sm border ${message.type === 'success' ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-700'}`}>
              {message.text}
            </div>
          )}

          {/* AutoPay Authorization */}
          <section>
            <h3 className="text-sm font-semibold text-gray-800 mb-3">Send AutoPay Authorization</h3>
            <div className="flex gap-3 mb-3">
              {(['email', 'sms'] as const).map(ch => (
                <label key={ch} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="radio" name="channel" value={ch} checked={channel === ch} onChange={() => setChannel(ch)} className="accent-[#1a5ea8]" />
                  {ch === 'email' ? 'Email' : 'Text (SMS)'}
                </label>
              ))}
            </div>
            <input
              type={channel === 'email' ? 'email' : 'tel'}
              value={contactValue}
              onChange={e => setContactValue(e.target.value)}
              placeholder={channel === 'email' ? 'customer@email.com' : '555-000-0000'}
              className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-[#1a5ea8] focus:border-transparent"
            />
            <label className="flex items-center gap-2 text-xs text-gray-600 mb-3 cursor-pointer">
              <input type="checkbox" checked={updateProfile} onChange={e => setUpdateProfile(e.target.checked)} className="accent-[#1a5ea8]" />
              Update this {channel === 'email' ? 'email address' : 'phone number'} permanently in the member profile
            </label>
            <button
              onClick={handleSendAuth}
              disabled={sending || !contactValue || authSent}
              className="w-full bg-[#1a5ea8] hover:bg-[#154d8e] disabled:bg-gray-300 disabled:cursor-not-allowed text-white text-sm font-medium py-2.5 rounded-lg transition-colors"
            >
              {authSent ? '✓ Authorization Sent' : sending ? 'Sending…' : `Send AutoPay Authorization`}
            </button>
          </section>

          <hr className="border-gray-100" />

          {/* Receipt */}
          <section>
            <h3 className="text-sm font-semibold text-gray-800 mb-3">Receipt</h3>
            <div className="flex gap-3">
              <button
                onClick={() => handleSendReceipt('email')}
                disabled={receiptSent}
                className="flex-1 border border-[#1a5ea8] text-[#1a5ea8] hover:bg-blue-50 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium py-2.5 rounded-lg transition-colors"
              >
                📧 Email Receipt
              </button>
              <button
                onClick={() => handleSendReceipt('print')}
                className="flex-1 border border-gray-300 text-gray-600 hover:bg-gray-50 text-sm font-medium py-2.5 rounded-lg transition-colors"
              >
                🖨️ Print Receipt
              </button>
            </div>
          </section>

          <hr className="border-gray-100" />

          {/* Done */}
          <div className="flex gap-3">
            <button
              onClick={() => router.push(`/${memberId}`)}
              className="flex-1 border border-gray-300 text-gray-600 hover:bg-gray-50 text-sm font-medium py-2.5 rounded-lg transition-colors"
            >
              ← Back to EPC
            </button>
            <button
              onClick={() => router.push('/search')}
              className="flex-1 bg-gray-800 hover:bg-gray-900 text-white text-sm font-medium py-2.5 rounded-lg transition-colors"
            >
              Close EPC
            </button>
          </div>

          <p className="text-center text-xs text-gray-400">
            Agent: {agent?.firstName} {agent?.lastName} · {new Date().toLocaleString()}
          </p>
        </div>
      </div>
    </div>
  )
}
