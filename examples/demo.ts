/**
 * Runnable demo: stream ingest → topic → MEMORY.md index, with redaction preview.
 *
 * Run: `npm run demo` from package root (requires `npm install` once).
 */

import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  MemoryEngine,
  generateIndexFromKnowledge,
  shieldContext,
  getSecurityDirective,
} from '../src/index.ts'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const DEMO_ROOT = join(__dirname, '.demo-memory')

async function main(): Promise<void> {
  console.log('Privacy-First Memory Engine — demo\n')
  console.log(getSecurityDirective())
  console.log('\n---\n')

  await mkdir(DEMO_ROOT, { recursive: true })

  const engine = new MemoryEngine({ rootDir: DEMO_ROOT })
  await engine.ensureLayout()

  const now = new Date()
  const dirtyLine = [
    'ALERT: possible exfil',
    'contact=ceo@acmecorp.test',
    'token=sk-superfakelongkeythatlookslikeasecretkey1234567890',
  ].join(' ')
  await engine.appendStreamLine(now, dirtyLine)
  console.log('Layer 1 (stream): appended one line with fake PII/secrets to logs/')

  const knowledgeSample = `# Runbook

Contact: ops@internal.example — staging Mongo: mongodb+srv://user:pass@cluster.example/db
`
  await writeFile(
    join(DEMO_ROOT, 'knowledge', 'runbook.md'),
    knowledgeSample,
    'utf-8',
  )
  console.log('Layer 2 (knowledge): wrote knowledge/runbook.md with fake key (on disk; will be shielded for LLM)')

  await engine.writeTopic(
    'finding-2026-001.md',
    {
      name: 'Suspicious login',
      description: 'OAuth token in log line',
      type: 'finding',
      refs: 'INC-42',
    },
    'Observed ghp_123456789012345678901234567890123456 in stderr — rotate immediately.',
  )
  console.log('Layer 2 (topics): wrote topics/finding-2026-001.md')

  const idx = await generateIndexFromKnowledge(DEMO_ROOT)
  console.log('\nLayer 3 (MEMORY.md): regenerated from knowledge/ (hooks are shielded):\n')
  console.log(idx.content.slice(0, 1200))
  if (idx.wasLineTruncated || idx.wasByteTruncated) {
    console.log('\n(index was truncated — expected only for huge indexes)\n')
  }

  const safeTopic = await engine.readTopic('finding-2026-001.md')
  console.log('\n--- Safe read of topic (shielded for LLM) ---\n')
  console.log(safeTopic)

  const safeKnow = await engine.readKnowledgeFile('runbook.md')
  console.log('\n--- Safe read of knowledge (shielded) ---\n')
  console.log(safeKnow)

  const bundle = await engine.loadIndexWithTopics()
  console.log('\n--- loadIndexWithTopics: first topic preview (shielded) ---\n')
  const first = bundle.topics.find(t => t.content)
  console.log(first?.content?.slice(0, 500) ?? '(no content)')

  console.log('\n--- Raw redaction example ---\n')
  console.log(shieldContext('Email: user@example.com token: ghp_000000000000000000000000000000000000'))

  console.log(`\nDemo data directory (delete when done): ${DEMO_ROOT}\n`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
