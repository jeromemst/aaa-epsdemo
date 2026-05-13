/**
 * EPC schema migration — run this once to add EPC fields to the shared DB.
 * Usage: ts-node --project tsconfig.seed.json --transpile-only prisma/migrate.ts
 */

import { Client } from 'pg'
import * as dotenv from 'dotenv'

dotenv.config()

const client = new Client({ connectionString: process.env.DIRECT_URL })

async function run() {
  await client.connect()
  console.log('Connected to database. Applying EPC migrations…\n')

  const steps: { name: string; sql: string }[] = [
    // ── Policy: add EPC balance fields ─────────────────────────────────────────
    {
      name: 'Policy.minimumDue',
      sql: `ALTER TABLE "Policy" ADD COLUMN IF NOT EXISTS "minimumDue" DOUBLE PRECISION NOT NULL DEFAULT 0;`,
    },
    {
      name: 'Policy.currentBalance',
      sql: `ALTER TABLE "Policy" ADD COLUMN IF NOT EXISTS "currentBalance" DOUBLE PRECISION NOT NULL DEFAULT 0;`,
    },
    {
      name: 'Policy.paymentInTransit',
      sql: `ALTER TABLE "Policy" ADD COLUMN IF NOT EXISTS "paymentInTransit" DOUBLE PRECISION NOT NULL DEFAULT 0;`,
    },

    // ── AutoPaySetting: add EPC status + token fields ───────────────────────────
    {
      name: 'AutoPaySetting.autopayStatus',
      sql: `ALTER TABLE "AutoPaySetting" ADD COLUMN IF NOT EXISTS "autopayStatus" TEXT NOT NULL DEFAULT 'ENROLLED';`,
    },
    {
      name: 'AutoPaySetting.authorizationToken (unique)',
      sql: `
        ALTER TABLE "AutoPaySetting" ADD COLUMN IF NOT EXISTS "authorizationToken" TEXT;
        DO $$ BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_indexes WHERE tablename='AutoPaySetting' AND indexname='AutoPaySetting_authorizationToken_key'
          ) THEN
            CREATE UNIQUE INDEX "AutoPaySetting_authorizationToken_key" ON "AutoPaySetting"("authorizationToken");
          END IF;
        END $$;
      `,
    },
    {
      name: 'AutoPaySetting.authorizedAt',
      sql: `ALTER TABLE "AutoPaySetting" ADD COLUMN IF NOT EXISTS "authorizedAt" TIMESTAMP(3);`,
    },
    {
      name: 'AutoPaySetting.billPlanCode',
      sql: `ALTER TABLE "AutoPaySetting" ADD COLUMN IF NOT EXISTS "billPlanCode" TEXT;`,
    },

    // ── PaymentMethod: make stripePaymentMethodId nullable, add echeck fields ───
    {
      name: 'PaymentMethod.stripePaymentMethodId nullable',
      sql: `ALTER TABLE "PaymentMethod" ALTER COLUMN "stripePaymentMethodId" DROP NOT NULL;`,
    },
    {
      name: 'PaymentMethod.isEcheck',
      sql: `ALTER TABLE "PaymentMethod" ADD COLUMN IF NOT EXISTS "isEcheck" BOOLEAN NOT NULL DEFAULT false;`,
    },
    {
      name: 'PaymentMethod.eCheckRoutingNumber',
      sql: `ALTER TABLE "PaymentMethod" ADD COLUMN IF NOT EXISTS "eCheckRoutingNumber" TEXT;`,
    },

    // ── BillingHistory: add EPC fields ──────────────────────────────────────────
    {
      name: 'BillingHistory.inTransit',
      sql: `ALTER TABLE "BillingHistory" ADD COLUMN IF NOT EXISTS "inTransit" BOOLEAN NOT NULL DEFAULT false;`,
    },
    {
      name: 'BillingHistory.agentId',
      sql: `ALTER TABLE "BillingHistory" ADD COLUMN IF NOT EXISTS "agentId" TEXT;`,
    },

    // ── Agent table ─────────────────────────────────────────────────────────────
    {
      name: 'Agent table',
      sql: `
        CREATE TABLE IF NOT EXISTS "Agent" (
          "id"           TEXT NOT NULL,
          "email"        TEXT NOT NULL,
          "passwordHash" TEXT NOT NULL,
          "firstName"    TEXT NOT NULL,
          "lastName"     TEXT NOT NULL,
          "role"         TEXT NOT NULL DEFAULT 'agent',
          "market"       TEXT,
          "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "Agent_pkey" PRIMARY KEY ("id")
        );
        CREATE UNIQUE INDEX IF NOT EXISTS "Agent_email_key" ON "Agent"("email");
      `,
    },

    // ── AgentAuditLog table ─────────────────────────────────────────────────────
    {
      name: 'AgentAuditLog table',
      sql: `
        CREATE TABLE IF NOT EXISTS "AgentAuditLog" (
          "id"          TEXT NOT NULL,
          "agentId"     TEXT NOT NULL,
          "memberId"    TEXT,
          "policyId"    TEXT,
          "action"      TEXT NOT NULL,
          "amount"      DOUBLE PRECISION,
          "methodLast4" TEXT,
          "notes"       TEXT,
          "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "AgentAuditLog_pkey" PRIMARY KEY ("id")
        );
      `,
    },
  ]

  let passed = 0
  let failed = 0

  for (const step of steps) {
    try {
      await client.query(step.sql)
      console.log(`  ✅  ${step.name}`)
      passed++
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      // "already exists" errors are fine
      if (msg.includes('already exists') || msg.includes('duplicate')) {
        console.log(`  ⏭️   ${step.name} (already exists, skipped)`)
        passed++
      } else {
        console.error(`  ❌  ${step.name}: ${msg}`)
        failed++
      }
    }
  }

  console.log(`\nMigration complete — ${passed} passed, ${failed} failed.`)
  if (failed > 0) process.exit(1)
}

run()
  .catch(err => { console.error(err); process.exit(1) })
  .finally(() => client.end())
