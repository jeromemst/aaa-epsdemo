import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { agentAuthMiddleware, unauthorized } from '@/lib/auth'

// POST /api/receipt — mark receipt as sent and log the action
export async function POST(req: NextRequest) {
  const agent = agentAuthMiddleware(req)
  if (!agent) return unauthorized()

  const { billingId, memberId, method } = await req.json()

  if (billingId) {
    await prisma.billingHistory.update({
      where: { id: billingId },
      data: { inTransit: false },
    })
  }

  await prisma.agentAuditLog.create({
    data: {
      agentId: agent.sub,
      memberId: memberId ?? null,
      action: 'RECEIPT_SENT',
      notes: `Receipt sent via ${method ?? 'email'}`,
    },
  })

  return NextResponse.json({ ok: true })
}
