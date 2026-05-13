import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { signAgentToken } from '@/lib/auth'

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json()
    if (!email || !password)
      return NextResponse.json({ error: 'Email and password required' }, { status: 400 })

    const agent = await prisma.agent.findUnique({ where: { email } })
    if (!agent || !(await bcrypt.compare(password, agent.passwordHash)))
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 })

    const token = signAgentToken({
      sub: agent.id,
      email: agent.email,
      firstName: agent.firstName,
      lastName: agent.lastName,
      role: agent.role,
      market: agent.market ?? undefined,
    })

    return NextResponse.json({
      token,
      agent: {
        id: agent.id,
        email: agent.email,
        firstName: agent.firstName,
        lastName: agent.lastName,
        role: agent.role,
        market: agent.market,
      },
    })
  } catch (err) {
    console.error('[login]', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      { status: 500 }
    )
  }
}
