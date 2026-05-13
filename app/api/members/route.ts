import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { agentAuthMiddleware, unauthorized } from '@/lib/auth'

// GET /api/members?search=... — search members by name or email
export async function GET(req: NextRequest) {
  const agent = agentAuthMiddleware(req)
  if (!agent) return unauthorized()

  const { searchParams } = new URL(req.url)
  const search = searchParams.get('search')?.trim() ?? ''

  if (!search || search.length < 2)
    return NextResponse.json({ members: [] })

  const members = await prisma.member.findMany({
    where: {
      OR: [
        { email: { contains: search, mode: 'insensitive' } },
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { policies: { some: { policyNumber: { contains: search, mode: 'insensitive' } } } },
      ],
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      state: true,
      eligibilityStatus: true,
      _count: { select: { policies: true } },
    },
    take: 10,
    orderBy: { lastName: 'asc' },
  })

  return NextResponse.json({ members })
}
