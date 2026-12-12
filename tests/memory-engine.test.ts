import test from 'node:test'
import assert from 'node:assert/strict'
import * as fs from 'node:fs/promises'
import * as os from 'node:os'
import * as path from 'node:path'
import { MemoryEngine, getSecurityDirective, shieldContext } from '../src/index.js'

test('shieldContext redacts emails, GitHub PATs, and MongoDB connection strings', () => {
  const raw =
    'Contact ir@fund.example with token ghp_1234567890abcdef1234567890abcdef1234 and db mongodb+srv://user:pass@cluster.example/db'
  const shielded = shieldContext(raw)

  assert.equal(shielded.includes('ir@fund.example'), false)
  assert.equal(shielded.includes('ghp_1234567890abcdef1234567890abcdef1234'), false)
  assert.equal(shielded.includes('mongodb+srv://user:pass@cluster.example/db'), false)
  assert.match(shielded, /\[REDACTED:email\]/)
  assert.match(shielded, /\[REDACTED:github-pat\]/)
  assert.match(shielded, /\[REDACTED:mongodb-srv\]/)
})

test('MemoryEngine keeps verbatim logs on disk while shielding LLM context reads', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'memory-engine-test-'))
  try {
    const engine = new MemoryEngine({ rootDir: tmpDir })
    await engine.ensureLayout()

    const today = new Date()
    await engine.appendStreamLine(today, 'Custodian sync: ops@endowment.example')

    const safeStream = await engine.readStreamDayForContext(today)
    assert.equal(safeStream.includes('ops@endowment.example'), false)
    assert.match(safeStream, /\[REDACTED:email\]/)

    await engine.writeTopic(
      'ic-watch.md',
      { name: 'IC Watch', description: 'Manager update', type: 'finding', refs: 'IC-1' },
      'Reach out to manager@alpha.example'
    )
    const safeTopic = await engine.readTopic('ic-watch.md')
    assert.equal(safeTopic.includes('manager@alpha.example'), false)
    assert.match(safeTopic, /\[REDACTED:email\]/)

    const directive = getSecurityDirective()
    assert.match(directive, /REDACTED/)
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true })
  }
})
