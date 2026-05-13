import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { agentAuthMiddleware, unauthorized } from '@/lib/auth'

// GET /api/members/:id — load full member + all products for EPC multi-product view
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const agent = agentAuthMiddleware(req)
  if (!agent) return unauthorized()

  const member = await prisma.member.findUnique({
    where: { id: params.id },
    include: {
      paymentMethods: {
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      },
      policies: {
        where: { status: { in: ['ACTIVE', 'PENDING'] } },
        orderBy: { createdAt: 'asc' },
        include: {
          plan: true,
          autoPaySetting: {
            include: {
              paymentMethod: true,
            },
          },
          billingHistory: {
            orderBy: { createdAt: 'desc' },
            take: 5,
          },
        },
      },
    },
  })

  if (!member) return NextResponse.json({ error: 'Member not found' }, { status: 404 })

  const { passwordHash: _pw, ...safe } = member
  return NextResponse.json({ member: safe })
}
