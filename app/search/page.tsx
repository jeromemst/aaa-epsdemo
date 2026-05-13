'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'

interface MemberResult {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string | null
  state: string | null
  eligibilityStatus: number
  _count: { policies: number }
}

const ELIGIBILITY_LABELS: Record<number, { label: string; color: string }> = {
  0: { label: 'Active', color: 'text-green-700 bg-green-50 border-green-200' },
  1: { label: 'Pending', color: 'text-yellow-700 bg-yellow-50 border-yellow-200' },
  2: { label: 'Suspended', color: 'text-orange-600 bg-orange-50 border-orange-200' },
  3: { label: 'On Notice', color: 'text-orange-700 bg-orange-50 border-orange-200' },
  4: { label: 'Blocked', color: 'text-red-700 bg-red-50 border-red-200' },
}

export default function SearchPage() {
  const { agent, isLoading, logout } = useAuth()
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<MemberResult[]>([])
  const [searching, setSearching] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!isLoading && !agent) router.replace('/login')
    else inputRef.current?.focus()
  }, [agent, isLoading, router])

  useEffect(() => {
    if (query.trim().length < 2) { setResults([]); return }
    const t = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await fetch(`/api/members?search=${encodeURIComponent(query)}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('epc_token')}` },
        })
        const data = await res.json()
        setResults(data.members ?? [])
      } finally {
        setSearching(false)
      }
    }, 300)
    return () => clearTimeout(t)
  }, [query])

  if (isLoading || !agent) return null

  return (
    <div className="min-h-screen bg-gray-100">
      {/* EPC Header */}
      <header className="bg-[#1a5ea8] text-white px-4 py-2 flex items-center gap-4 shadow-md">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 bg-white rounded flex items-center justify-center">
            <span className="text-[#1a5ea8] font-bold text-xs">EPC</span>
          </div>
          <span className="font-semibold text-sm tracking-wide">Enterprise Payment Center</span>
        </div>
        <div className="ml-auto flex items-center gap-4">
          <div className="text-right">
            <p className="text-xs font-medium">{agent.firstName} {agent.lastName}</p>
            <p className="text-blue-300 text-xs">{agent.market ?? agent.role}</p>
          </div>
          <button
            onClick={() => { logout(); router.replace('/login') }}
            className="text-blue-200 hover:text-white text-xs border border-blue-400 hover:border-white px-2.5 py-1 rounded transition-colors"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-12">
        <div className="text-center mb-8">
          <h1 className="text-xl font-semibold text-gray-800 mb-1">Member Search</h1>
          <p className="text-sm text-gray-500">Search by member name, email, or policy number to open EPC.</p>
        </div>

        {/* Search box */}
        <div className="relative">
          <svg className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search name, email, or policy number…"
            className="w-full bg-white border border-gray-300 rounded-xl pl-11 pr-4 py-3.5 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-[#1a5ea8] focus:border-transparent"
          />
          {searching && (
            <div className="absolute right-4 top-1/2 -translate-y-1/2">
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-[#1a5ea8]" />
            </div>
          )}
        </div>

        {/* Results */}
        {results.length > 0 && (
          <div className="mt-3 bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            {results.map((m, i) => {
              const elig = ELIGIBILITY_LABELS[m.eligibilityStatus] ?? ELIGIBILITY_LABELS[0]
              return (
                <button
                  key={m.id}
                  onClick={() => router.push(`/${m.id}`)}
                  className={`w-full text-left px-5 py-4 hover:bg-blue-50 transition-colors flex items-center justify-between gap-4 ${i > 0 ? 'border-t border-gray-100' : ''}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#1a5ea8] flex items-center justify-center text-white font-semibold text-sm flex-shrink-0">
                      {m.firstName[0]}{m.lastName[0]}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900 text-sm">{m.firstName} {m.lastName}</p>
                      <p className="text-xs text-gray-500 truncate">{m.email} {m.state ? `· ${m.state}` : ''}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-xs text-gray-400">{m._count.policies} {m._count.policies === 1 ? 'policy' : 'policies'}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${elig.color}`}>{elig.label}</span>
                    <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </button>
              )
            })}
          </div>
        )}

        {query.length >= 2 && !searching && results.length === 0 && (
          <div className="mt-3 text-center py-8 text-sm text-gray-400">
            No members found for &ldquo;{query}&rdquo;
          </div>
        )}
      </main>
    </div>
  )
}
