import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { agentAuthMiddleware, unauthorized } from '@/lib/auth'
import { generateToken } from '@/lib/utils'

// POST /api/autopay/resend/:policyId — generate a fresh auth token and return the link
export async function POST(req: NextRequest, { params }: { params: { policyId: string } }) {
  const agent = agentAuthMiddleware(req)
  if (!agent) return unauthorized()

  const setting = await prisma.autoPaySetting.findUnique({
    where: { policyId: params.policyId },
    include: { member: { select: { email: true, firstName: true } } },
  })

  if (!setting)
    return NextResponse.json({ error: 'No autopay setting found for this policy' }, { status: 404 })

  if (setting.autopayStatus === 'ENROLLED')
    return NextResponse.json({ error: 'AutoPay is already enrolled' }, { status: 400 })

  const newToken = generateToken()
  await prisma.autoPaySetting.update({
    where: { id: setting.id },
    data: { authorizationToken: newToken },
  })

  await prisma.agentAuditLog.create({
    data: {
      agentId: agent.sub,
      memberId: setting.memberId,
      policyId: params.policyId,
      action: 'AUTH_SENT',
      notes: 'Authorization link resent',
    },
  })

  const authUrl = `${process.env.NEXT_PUBLIC_EPC_URL ?? 'http://localhost:3003'}/authorize/${newToken}`
  return NextResponse.json({ ok: true, authUrl, token: newToken })
}
