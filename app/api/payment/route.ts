import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { agentAuthMiddleware, unauthorized } from '@/lib/auth'

const schema = z.object({
  policyId:        z.string(),
  memberId:        z.string(),
  amount:          z.number().min(0),
  paymentMethodId: z.string(),   // existing DB payment method id
  paymentType:     z.enum(['ONE_TIME', 'AUTOPAY_CHANGE']),
  description:     z.string().optional(),
})

// POST /api/payment — process a one-time payment or $0 autopay-only change
export async function POST(req: NextRequest) {
  const agent = agentAuthMiddleware(req)
  if (!agent) return unauthorized()

  const body = await req.json()
  const parsed = schema.safeParse(body)
  if (!parsed.success)
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })

  const { policyId, memberId, amount, paymentMethodId, paymentType, description } = parsed.data

  // Validate policy exists and belongs to member
  const policy = await prisma.policy.findFirst({
    where: { id: policyId, memberId },
    include: { plan: true, member: true },
  })
  if (!policy) return NextResponse.json({ error: 'Policy not found' }, { status: 404 })

  // Validate payment method exists and belongs to member
  const pm = await prisma.paymentMethod.findFirst({ where: { id: paymentMethodId, memberId } })
  if (!pm) return NextResponse.json({ error: 'Payment method not found' }, { status: 404 })

  // Block blocked members
  if (policy.member.eligibilityStatus === 4)
    return NextResponse.json({ error: 'Member account is blocked (eligibilityStatus=4)' }, { status: 403 })

  // CA credit card restriction
  const isCaProduct = policy.plan.productCode === 'CAC' || policy.plan.stateRestriction === 'CA'
  const isCaState   = policy.member.state === 'CA'
  if (isCaProduct && isCaState && pm.cardType === 'CREDIT' && !pm.isEcheck)
    return NextResponse.json({
      error: 'Credit cards are not accepted for California (CAC) products. Please use a debit card or electronic check.',
    }, { status: 422 })

  // Create billing history record (skip for $0 autopay-change)
  let billing = null
  if (amount > 0) {
    billing = await prisma.billingHistory.create({
      data: {
        memberId,
        policyId,
        amount,
        status: 'SUCCEEDED',
        description: description ?? `Payment — ${policy.plan.name}`,
        paidAt: new Date(),
        inTransit: true,
        agentId: agent.sub,
      },
    })

    // Update policy paymentInTransit
    await prisma.policy.update({
      where: { id: policyId },
      data: { paymentInTransit: { increment: amount } },
    })
  }

  // Update the "recent" payment method flag so it auto-populates on other products
  await prisma.paymentMethod.updateMany({ where: { memberId }, data: { isDefault: false } })
  await prisma.paymentMethod.update({ where: { id: paymentMethodId }, data: { isDefault: true } })

  // Audit log
  await prisma.agentAuditLog.create({
    data: {
      agentId: agent.sub,
      memberId,
      policyId,
      action: 'PAYMENT_PROCESSED',
      amount,
      methodLast4: pm.last4,
      notes: `${paymentType} — ${description ?? policy.plan.name}`,
    },
  })

  return NextResponse.json({ ok: true, billing, paymentMethod: pm })
}
