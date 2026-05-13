import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import * as dotenv from 'dotenv'
dotenv.config()

const prisma = new PrismaClient({
  datasourceUrl: process.env.DIRECT_URL,
})

async function main() {
  console.log('Seeding EPC agents and demo member data...')

  // ── Seed agents ──────────────────────────────────────────────────────────────
  const agents = [
    { email: 'agent@epc.demo', firstName: 'Sarah', lastName: 'Chen', role: 'agent', market: 'California' },
    { email: 'admin@epc.demo', firstName: 'Marcus', lastName: 'Rivera', role: 'admin', market: 'All Markets' },
    { email: 'rajan@epc.demo', firstName: 'Rajan', lastName: 'Subramani', role: 'agent', market: 'Texas' },
  ]

  for (const a of agents) {
    const passwordHash = await bcrypt.hash('EPC@1234', 12)
    await prisma.agent.upsert({
      where: { email: a.email },
      update: {},
      create: { ...a, passwordHash },
    })
  }
  console.log('✅ Agents seeded (password: EPC@1234)')

  // ── Ensure demo members exist with varied autopay states ──────────────────────

  // Member 1 — Darmaryl Martinezmarmolejo (matches demo screenshots)
  //   Auto-PPA enrolled on Visa, Membership enrolled on Visa
  const m1 = await prisma.member.upsert({
    where: { email: 'darmaryl@demo.com' },
    update: {},
    create: {
      email: 'darmaryl@demo.com',
      passwordHash: await bcrypt.hash('Demo@1234', 12),
      firstName: 'Darmaryl',
      lastName: 'Martinezmarmolejo',
      phone: '555-0201',
      state: 'CA',
      eligibilityStatus: 0,
    },
  })

  // Member 2 — Alex Johnson (autopay NOT set up)
  const m2 = await prisma.member.upsert({
    where: { email: 'demo@insuranceportal.com' },
    update: {},
    create: {
      email: 'demo@insuranceportal.com',
      passwordHash: await bcrypt.hash('Demo@1234', 12),
      firstName: 'Alex',
      lastName: 'Johnson',
      phone: '555-0100',
      state: 'TX',
      eligibilityStatus: 0,
    },
  })

  // Member 3 — Maria Santos (one policy pending, one enrolled)
  const m3 = await prisma.member.upsert({
    where: { email: 'maria.santos@demo.com' },
    update: {},
    create: {
      email: 'maria.santos@demo.com',
      passwordHash: await bcrypt.hash('Demo@1234', 12),
      firstName: 'Maria',
      lastName: 'Santos',
      phone: '555-0303',
      state: 'MO',
      eligibilityStatus: 0,
    },
  })

  // Member 4 — Blocked member (eligibilityStatus=4)
  const m4 = await prisma.member.upsert({
    where: { email: 'blocked@demo.com' },
    update: {},
    create: {
      email: 'blocked@demo.com',
      passwordHash: await bcrypt.hash('Demo@1234', 12),
      firstName: 'Robert',
      lastName: 'Blocked',
      phone: '555-0404',
      state: 'CA',
      eligibilityStatus: 4,
    },
  })

  console.log('✅ Demo members seeded')

  // ── Ensure insurance plans exist ──────────────────────────────────────────────
  const autoPlan = await prisma.insurancePlan.upsert({
    where: { id: 'auto-guard-standard' },
    update: {},
    create: {
      id: 'auto-guard-standard',
      name: 'Auto Guard Standard',
      type: 'AUTO',
      description: 'Reliable auto insurance covering liability, collision, and comprehensive damage.',
      premium: 89.99,
      coverageAmount: 50000,
      deductible: 1000,
      billingCycle: 'MONTHLY',
      features: ['Liability coverage', 'Collision damage', 'Comprehensive coverage', 'Roadside assistance'],
      productCode: 'CAC',
      stateRestriction: 'CA',
    },
  })

  const homePlan = await prisma.insurancePlan.upsert({
    where: { id: 'home-protect-complete' },
    update: {},
    create: {
      id: 'home-protect-complete',
      name: 'Home Protect Complete',
      type: 'HOME',
      description: 'Full homeowners insurance covering structure, belongings, and liability.',
      premium: 119.99,
      coverageAmount: 300000,
      deductible: 1500,
      billingCycle: 'MONTHLY',
      features: ['Dwelling coverage', 'Personal property', 'Liability protection'],
    },
  })

  const lifePlan = await prisma.insurancePlan.upsert({
    where: { id: 'life-secure-term' },
    update: {},
    create: {
      id: 'life-secure-term',
      name: 'Life Secure Term',
      type: 'LIFE',
      description: '20-year term life insurance.',
      premium: 29.99,
      coverageAmount: 250000,
      deductible: 0,
      billingCycle: 'MONTHLY',
      features: ['$250K death benefit', '20-year term', 'Level premiums'],
    },
  })

  console.log('✅ Plans ensured')

  // ── Member 1 policies + payment methods ───────────────────────────────────────
  // Visa card ending 3132
  const pm1Visa = await prisma.paymentMethod.upsert({
    where: { stripePaymentMethodId: 'demo_pm_m1_visa3132' },
    update: {},
    create: {
      memberId: m1.id,
      stripePaymentMethodId: 'demo_pm_m1_visa3132',
      last4: '3132',
      brand: 'visa',
      expMonth: 1,
      expYear: 2030,
      isDefault: true,
      cardType: 'CREDIT',
    },
  })

  // Auto-PPA policy (CAA prefix = Yuan/legacy)
  const pol1Auto = await prisma.policy.upsert({
    where: { policyNumber: 'CAA275321855' },
    update: { currentBalance: 715.80, minimumDue: 0 },
    create: {
      policyNumber: 'CAA275321855',
      memberId: m1.id,
      planId: autoPlan.id,
      status: 'ACTIVE',
      startDate: new Date('2024-09-26'),
      renewalDate: new Date('2026-09-26'),
      minimumDue: 0,
      currentBalance: 715.80,
      paymentInTransit: 0,
    },
  })

  // Auto-PPA autopay — enrolled on Visa
  await prisma.autoPaySetting.upsert({
    where: { policyId: pol1Auto.id },
    update: { autopayStatus: 'ENROLLED', billPlanCode: 'EAC', enabled: true },
    create: {
      memberId: m1.id,
      policyId: pol1Auto.id,
      paymentMethodId: pm1Visa.id,
      enabled: true,
      autopayStatus: 'ENROLLED',
      billPlanCode: 'EAC',
      authorizedAt: new Date('2024-09-28'),
    },
  })

  // Premier Membership policy
  const pol1Membership = await prisma.policy.upsert({
    where: { policyNumber: 'MEM49314904' },
    update: { currentBalance: 0, minimumDue: 0 },
    create: {
      policyNumber: 'MEM49314904',
      memberId: m1.id,
      planId: lifePlan.id,
      status: 'ACTIVE',
      startDate: new Date('2025-02-18'),
      renewalDate: new Date('2027-02-18'),
      minimumDue: 0,
      currentBalance: 0,
      paymentInTransit: 0,
    },
  })

  await prisma.autoPaySetting.upsert({
    where: { policyId: pol1Membership.id },
    update: { autopayStatus: 'ENROLLED', billPlanCode: 'EAC', enabled: true },
    create: {
      memberId: m1.id,
      policyId: pol1Membership.id,
      paymentMethodId: pm1Visa.id,
      enabled: true,
      autopayStatus: 'ENROLLED',
      billPlanCode: 'EAC',
      authorizedAt: new Date('2025-02-20'),
    },
  })

  // ── Member 2 policies — NO autopay ────────────────────────────────────────────
  const pm2Mc = await prisma.paymentMethod.upsert({
    where: { stripePaymentMethodId: 'demo_pm_m2_mc5567' },
    update: {},
    create: {
      memberId: m2.id,
      stripePaymentMethodId: 'demo_pm_m2_mc5567',
      last4: '5567',
      brand: 'mastercard',
      expMonth: 8,
      expYear: 2027,
      isDefault: true,
      cardType: 'DEBIT',
    },
  })

  const pol2Auto = await prisma.policy.upsert({
    where: { policyNumber: 'ACA100220033' },
    update: { currentBalance: 267.00, minimumDue: 89.99 },
    create: {
      policyNumber: 'ACA100220033',
      memberId: m2.id,
      planId: autoPlan.id,
      status: 'ACTIVE',
      startDate: new Date('2025-01-15'),
      renewalDate: new Date('2026-01-15'),
      minimumDue: 89.99,
      currentBalance: 267.00,
      paymentInTransit: 0,
    },
  })
  // No autopay for m2 pol2Auto intentionally

  // ── Member 3 — one enrolled, one pending ──────────────────────────────────────
  const pm3Visa = await prisma.paymentMethod.upsert({
    where: { stripePaymentMethodId: 'demo_pm_m3_visa9901' },
    update: {},
    create: {
      memberId: m3.id,
      stripePaymentMethodId: 'demo_pm_m3_visa9901',
      last4: '9901',
      brand: 'visa',
      expMonth: 11,
      expYear: 2028,
      isDefault: true,
      cardType: 'CREDIT',
    },
  })

  const pol3Auto = await prisma.policy.upsert({
    where: { policyNumber: 'MOR550112244' },
    update: { currentBalance: 359.96, minimumDue: 119.99 },
    create: {
      policyNumber: 'MOR550112244',
      memberId: m3.id,
      planId: homePlan.id,
      status: 'ACTIVE',
      startDate: new Date('2024-11-01'),
      renewalDate: new Date('2025-11-01'),
      minimumDue: 119.99,
      currentBalance: 359.96,
      paymentInTransit: 0,
    },
  })

  // Enrolled on Visa
  await prisma.autoPaySetting.upsert({
    where: { policyId: pol3Auto.id },
    update: { autopayStatus: 'ENROLLED', billPlanCode: 'EAC', enabled: true },
    create: {
      memberId: m3.id,
      policyId: pol3Auto.id,
      paymentMethodId: pm3Visa.id,
      enabled: true,
      autopayStatus: 'ENROLLED',
      billPlanCode: 'EAC',
      authorizedAt: new Date('2024-11-03'),
    },
  })

  const pol3Life = await prisma.policy.upsert({
    where: { policyNumber: 'MOR660223355' },
    update: { currentBalance: 89.97, minimumDue: 29.99 },
    create: {
      policyNumber: 'MOR660223355',
      memberId: m3.id,
      planId: lifePlan.id,
      status: 'ACTIVE',
      startDate: new Date('2025-03-01'),
      renewalDate: new Date('2026-03-01'),
      minimumDue: 29.99,
      currentBalance: 89.97,
      paymentInTransit: 0,
    },
  })

  // Pending autopay on life policy (awaiting customer auth)
  await prisma.autoPaySetting.upsert({
    where: { policyId: pol3Life.id },
    update: {
      autopayStatus: 'PENDING',
      billPlanCode: 'EAC',
      enabled: false,
      authorizationToken: 'demo-token-pending-m3-life',
    },
    create: {
      memberId: m3.id,
      policyId: pol3Life.id,
      paymentMethodId: pm3Visa.id,
      enabled: false,
      autopayStatus: 'PENDING',
      billPlanCode: 'EAC',
      authorizationToken: 'demo-token-pending-m3-life',
    },
  })

  // ── Member 4 — blocked, one policy ────────────────────────────────────────────
  await prisma.policy.upsert({
    where: { policyNumber: 'CAA999000001' },
    update: {},
    create: {
      policyNumber: 'CAA999000001',
      memberId: m4.id,
      planId: autoPlan.id,
      status: 'ACTIVE',
      startDate: new Date('2024-06-01'),
      renewalDate: new Date('2026-06-01'),
      minimumDue: 89.99,
      currentBalance: 539.94,
    },
  })

  console.log('✅ All policies, payment methods, and autopay settings seeded')
  console.log('')
  console.log('Demo accounts:')
  console.log('  EPC agents (port 3003):')
  console.log('    agent@epc.demo / EPC@1234  (California agent)')
  console.log('    admin@epc.demo / EPC@1234  (Admin)')
  console.log('  Member portal (port 3000):')
  console.log('    darmaryl@demo.com / Demo@1234  (2 policies, both enrolled)')
  console.log('    demo@insuranceportal.com / Demo@1234  (1 policy, no autopay)')
  console.log('    maria.santos@demo.com / Demo@1234  (2 policies: enrolled + pending)')
  console.log('    blocked@demo.com / Demo@1234  (eligibilityStatus=4, blocked)')
}

main()
  .catch(e => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
