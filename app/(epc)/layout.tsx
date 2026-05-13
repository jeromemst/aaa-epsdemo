'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'

export default function EpcLayout({ children }: { children: React.ReactNode }) {
  const { agent, isLoading, logout } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!isLoading && !agent) router.replace('/login')
  }, [agent, isLoading, router])

  if (isLoading || !agent) {
    return (
      <div className="min-h-screen bg-[#1a5ea8] flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-100">
      {/* EPC top bar — matches the blue header from demo screenshots */}
      <header className="bg-[#1a5ea8] text-white px-4 py-2 flex items-center gap-4 shadow-md">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 bg-white rounded flex items-center justify-center">
            <span className="text-[#1a5ea8] font-bold text-xs">EPC</span>
          </div>
          <span className="font-semibold text-sm tracking-wide">Enterprise Payment Center</span>
        </div>
        <div className="h-4 w-px bg-blue-400 mx-2" />
        <button
          onClick={() => router.push('/search')}
          className="text-blue-200 hover:text-white text-xs transition-colors"
        >
          ← New Search
        </button>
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

      <main className="p-6">{children}</main>
    </div>
  )
}
