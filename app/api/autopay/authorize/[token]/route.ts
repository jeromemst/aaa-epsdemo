import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

// GET /api/autopay/authorize/:token — load pending autopay details for customer
export async function GET(_req: NextRequest, { params }: { params: { token: string } }) {
  const setting = await prisma.autoPaySetting.findUnique({
    where: { authorizationToken: params.token },
    include: {
      policy: { include: { plan: true } },
      paymentMethod: true,
      member: { select: { id: true, firstName: true, lastName: true, email: true } },
    },
  })

  if (!setting)
    return NextResponse.json({ error: 'Authorization link not found or expired' }, { status: 404 })

  if (setting.autopayStatus === 'ENROLLED')
    return NextResponse.json({ error: 'This autopay has already been authorized', alreadyEnrolled: true }, { status: 410 })

  return NextResponse.json({ setting })
}

// POST /api/autopay/authorize/:token — customer confirms enrollment
export async function POST(_req: NextRequest, { params }: { params: { token: string } }) {
  const setting = await prisma.autoPaySetting.findUnique({
    where: { authorizationToken: params.token },
    include: {
      policy: { include: { plan: true } },
      paymentMethod: true,
      member: { select: { id: true, firstName: true, lastName: true, email: true } },
    },
  })

  if (!setting)
    return NextResponse.json({ error: 'Authorization link not found or expired' }, { status: 404 })

  if (setting.autopayStatus === 'ENROLLED')
    return NextResponse.json({ error: 'Already enrolled', alreadyEnrolled: true }, { status: 410 })

  // Mark as enrolled
  const updated = await prisma.autoPaySetting.update({
    where: { id: setting.id },
    data: {
      autopayStatus: 'ENROLLED',
      enabled: true,
      authorizedAt: new Date(),
    },
    include: {
      policy: { include: { plan: true } },
      paymentMethod: true,
    },
  })

  // Log the enrollment
  await prisma.agentAuditLog.create({
    data: {
      agentId: 'system',
      memberId: setting.memberId,
      policyId: setting.policyId,
      action: 'AUTOPAY_ENROLLED',
      methodLast4: setting.paymentMethod.last4,
      notes: `Customer authorized AutoPay enrollment. Bill plan: ${setting.billPlanCode}`,
    },
  })

  return NextResponse.json({ ok: true, setting: updated })
}
