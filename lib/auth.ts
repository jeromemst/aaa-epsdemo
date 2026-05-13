import jwt from 'jsonwebtoken'
import { NextRequest, NextResponse } from 'next/server'

const SECRET = process.env.JWT_SECRET!
const EXPIRES = '8h'

export interface AgentJwtPayload {
  sub: string   // agent id
  email: string
  firstName: string
  lastName: string
  role: string
  market?: string
  iat?: number
  exp?: number
}

export function signAgentToken(agent: Omit<AgentJwtPayload, 'iat' | 'exp'>): string {
  return jwt.sign(agent, SECRET, { expiresIn: EXPIRES })
}

export function verifyAgentToken(token: string): AgentJwtPayload {
  return jwt.verify(token, SECRET) as AgentJwtPayload
}

export function agentAuthMiddleware(req: NextRequest): AgentJwtPayload | null {
  try {
    const header = req.headers.get('authorization') || ''
    if (!header.startsWith('Bearer ')) return null
    return verifyAgentToken(header.slice(7))
  } catch {
    return null
  }
}

export function unauthorized(msg = 'Unauthorized') {
  return NextResponse.json({ error: msg }, { status: 401 })
}
