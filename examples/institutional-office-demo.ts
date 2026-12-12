/**
 * Institutional Investment Office — AI Solutions Showcase
 *
 * Simulates an AI Solutions Specialist onboarding an endowment/foundation
 * investment office: unifying disconnected system feeds into a 3-layer
 * shared brain while redacting sensitive credentials and LP/contact PII
 * before LLM context assembly.
 *
 * Run: npm run demo:ic
 */

import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MemoryEngine, generateIndexFromKnowledge, getSecurityDirective, shieldContext } from '../src/index.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const demoRoot = path.join(__dirname, '.demo-institutional-office')

async function main(): Promise<void> {
  await fs.rm(demoRoot, { recursive: true, force: true })

  const engine = new MemoryEngine({ rootDir: demoRoot })
  await engine.ensureLayout()

  console.log('=== Institutional Investment Office — Shared Brain Demo ===\n')
  console.log(getSecurityDirective())
  console.log('\n---\n')

  const today = new Date()

  // 1. Layer 1 (Stream): Unify feeds from 5 disconnected systems (Custodian, CRM, Manager Portal, Email, IC Notes)
  await engine.appendStreamLine(
    today,
    '[Custodian Feed] Northern Trust sync OK (token: ghp_1234567890abcdef1234567890abcdef1234) — Q3 NAV updated for Sequoia Growth XII.'
  )
  await engine.appendStreamLine(
    today,
    '[Manager Watch] Horizon Credit Partners Q3 letter received from ir@horizoncredit.example — net IRR 11.4%, 140bps above benchmark.'
  )
  await engine.appendStreamLine(
    today,
    '[CRM / IC Prep] CIO requested fee-drag sensitivity check ahead of Thursday Investment Committee.'
  )
  console.log('1. Layer 1 (Stream): Unified Custodian, Manager Portal, and CRM feeds into logs/')

  // 2. Layer 2 (Knowledge): Long-form diligence playbook
  await fs.writeFile(
    path.join(demoRoot, 'knowledge', 'ic-diligence-playbook.md'),
    [
      '# Investment Committee Diligence Playbook',
      '',
      'Escalation contact: cio-office@endowment.example | Data warehouse: mongodb+srv://readonly:secret@vault.internal/ic',
      '',
      '## Pre-IC Checklist',
      '- Reconcile custodian NAV against manager capital account statement.',
      '- Flag any style drift, key-person event, or fee-tier variance > 15bps.',
      '- Cite primary source pointers in MEMORY.md before presenting to IC.',
    ].join('\n'),
    'utf8'
  )
  console.log('2. Layer 2 (Knowledge): Wrote knowledge/ic-diligence-playbook.md (verbatim on disk, shielded for LLM)')

  // 3. Layer 2 (Topics): Structured Manager Watch & IC Memo
  await engine.writeTopic(
    'manager-watch-horizon-credit.md',
    {
      name: 'Horizon Credit Partners — Q3 Watch',
      description: 'Quarterly performance & covenant watch for IC',
      type: 'finding',
      refs: 'IC-2026-Q3',
    },
    'Net IRR 11.4% (+140bps vs benchmark). Primary IR contact: ir@horizoncredit.example. Action: include in Thursday IC packet.'
  )
  console.log('3. Layer 2 (Topics): Wrote topics/manager-watch-horizon-credit.md')

  // 4. Layer 3 (Index): Pointer-only MEMORY.md
  await generateIndexFromKnowledge(demoRoot)
  const index = await fs.readFile(path.join(demoRoot, 'MEMORY.md'), 'utf8')
  console.log('\n4. Layer 3 (MEMORY.md): Regenerated pointer-only index (shielded):')
  console.log(index.trim())

  // 5. Assemble shielded context for the AI Agent
  console.log('\n--- AI Agent Context: Today’s Unified Stream (Shielded) ---\n')
  const safeStream = await engine.readStreamDayForContext(today)
  console.log(safeStream.trim())

  console.log('\n--- AI Agent Context: Manager Watch Topic (Shielded) ---\n')
  const safeTopic = await engine.readTopic('manager-watch-horizon-credit.md')
  console.log(safeTopic.trim())

  console.log('\n--- AI Agent Context: IC Diligence Playbook (Shielded) ---\n')
  const safePlaybook = await engine.readKnowledgeFile('ic-diligence-playbook.md')
  console.log(safePlaybook.trim())

  // Quick sanity check on raw redaction
  const sample = 'Wire contact: ops@foundation.example | API: ghp_1234567890abcdef1234567890abcdef1234'
  console.log('\n--- Inline Redaction Check ---')
  console.log(shieldContext(sample))
  console.log(`\nDemo store created at: ${demoRoot}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
