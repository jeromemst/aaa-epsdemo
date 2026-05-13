'use client'

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react'

interface Agent {
  id: string
  email: string
  firstName: string
  lastName: string
  role: string
  market?: string
}

interface AuthCtx {
  agent: Agent | null
  accessToken: string | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [agent, setAgent] = useState<Agent | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const stored = localStorage.getItem('epc_token')
    const storedAgent = localStorage.getItem('epc_agent')
    if (stored && storedAgent) {
      setAccessToken(stored)
      setAgent(JSON.parse(storedAgent))
    }
    setIsLoading(false)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Login failed')
    setAccessToken(data.token)
    setAgent(data.agent)
    localStorage.setItem('epc_token', data.token)
    localStorage.setItem('epc_agent', JSON.stringify(data.agent))
  }, [])

  const logout = useCallback(() => {
    setAgent(null)
    setAccessToken(null)
    localStorage.removeItem('epc_token')
    localStorage.removeItem('epc_agent')
  }, [])

  return (
    <AuthContext.Provider value={{ agent, accessToken, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
