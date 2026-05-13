import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { agentAuthMiddleware, unauthorized } from '@/lib/auth'
import { generateToken } from '@/lib/utils'

const schema = z.object({
  policyId:        z.string(),
  memberId:        z.string(),
  paymentMethodId: z.string(),
  // For new echeck: pass these instead of an existing paymentMethodId
  newEcheck: z.object({
    routingNumber: z.string().min(9).max(9),
    accountLast4:  z.string().length(4),
  }).optional(),
})

// POST /api/autopay/setup — agent initiates autopay → creates PENDING record + auth token
export async function POST(req: NextRequest) {
  const agent = agentAuthMiddleware(req)
  if (!agent) return unauthorized()

  const body = await req.json()
  const parsed = schema.safeParse(body)
  if (!parsed.success)
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })

  const { policyId, memberId, paymentMethodId, newEcheck } = parsed.data

  const policy = await prisma.policy.findFirst({
    where: { id: policyId, memberId },
    include: { plan: true, member: true },
  })
  if (!policy) return NextResponse.json({ error: 'Policy not found' }, { status: 404 })

  // Block blocked members
  if (policy.member.eligibilityStatus === 4)
    return NextResponse.json({ error: 'Member account is blocked (eligibilityStatus=4)' }, { status: 403 })

  // Determine the payment method to use
  let pm = await prisma.paymentMethod.findFirst({ where: { id: paymentMethodId, memberId } })

  // If creating a new echeck
  if (newEcheck && !pm) {
    pm = await prisma.paymentMethod.create({
      data: {
        memberId,
        last4: newEcheck.accountLast4,
        brand: 'echeck',
        isEcheck: true,
        eCheckRoutingNumber: newEcheck.routingNumber,
        eCheckLast4: newEcheck.accountLast4,
        cardType: 'DEBIT',
        isDefault: false,
      },
    })
  }
  if (!pm) return NextResponse.json({ error: 'Payment method not found' }, { status: 404 })

  // CA credit card restriction
  const isCaRestricted = policy.plan.productCode === 'CAC' || policy.plan.stateRestriction === 'CA' || policy.member.state === 'CA'
  if (isCaRestricted && pm.cardType === 'CREDIT' && !pm.isEcheck)
    return NextResponse.json({
      error: 'Credit cards are not accepted for California (CAC) products.',
    }, { status: 422 })

  // Determine bill plan code
  const billPlanCode = pm.isEcheck ? 'EAH' : (pm.cardType === 'CREDIT' ? 'EAC' : 'EAD')

  // Generate authorization token
  const authorizationToken = generateToken()

  // Upsert the autopay setting as PENDING
  const setting = await prisma.autoPaySetting.upsert({
    where: { policyId },
    update: {
      paymentMethodId: pm.id,
      autopayStatus: 'PENDING',
      authorizationToken,
      authorizedAt: null,
      billPlanCode,
      enabled: false,
    },
    create: {
      memberId,
      policyId,
      paymentMethodId: pm.id,
      enabled: false,
      autopayStatus: 'PENDING',
      authorizationToken,
      billPlanCode,
    },
  })

  // Audit log
  await prisma.agentAuditLog.create({
    data: {
      agentId: agent.sub,
      memberId,
      policyId,
      action: 'AUTOPAY_SETUP',
      methodLast4: pm.last4,
      notes: `AutoPay setup initiated — awaiting customer authorization. Bill plan: ${billPlanCode}`,
    },
  })

  const authUrl = `${process.env.NEXT_PUBLIC_EPC_URL ?? 'http://localhost:3003'}/authorize/${authorizationToken}`

  return NextResponse.json({ ok: true, setting, authorizationToken, authUrl, paymentMethod: pm })
}
