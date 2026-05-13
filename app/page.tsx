'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'

export default function Root() {
  const { agent, isLoading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!isLoading) {
      router.replace(agent ? '/search' : '/login')
    }
  }, [agent, isLoading, router])

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#1a5ea8]">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white" />
    </div>
  )
}
