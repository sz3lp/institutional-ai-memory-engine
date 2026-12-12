import { readFile, readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'

import { shieldContext } from '../../../src/utils/PrivacyShield.ts'

async function readMemoryRoot(): Promise<string> {
  const raw = process.env.MEMORY_ENGINE_ROOT
  if (!raw?.trim()) {
    return ''
  }
  return resolve(raw.trim())
}

export default async function Page() {
  const root = await readMemoryRoot()
  let memoryMd = ''
  let topics: string[] = []
  let error: string | null = null

  if (!root) {
    error =
      'Set MEMORY_ENGINE_ROOT to your memory directory (same root you pass to MemoryEngine).'
  } else {
    try {
      memoryMd = await readFile(join(root, 'MEMORY.md'), 'utf-8').catch(
        () => '',
      )
      const tdir = join(root, 'topics')
      try {
        topics = (await readdir(tdir)).filter(f => f.endsWith('.md')).sort()
      } catch {
        topics = []
      }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
    }
  }

  const safeIndex = memoryMd ? shieldContext(memoryMd) : ''

  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: '2rem' }}>
      <header style={{ marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 600, margin: '0 0 0.5rem' }}>
          Privacy-First Memory — Dashboard
        </h1>
        <p style={{ opacity: 0.75, margin: 0, fontSize: '0.95rem' }}>
          Server-rendered. MEMORY.md is passed through{' '}
          <code style={{ color: '#79c0ff' }}>shieldContext</code> before display.
        </p>
      </header>

      {error && (
        <aside
          style={{
            padding: '1rem',
            borderRadius: 8,
            background: '#3d2115',
            border: '1px solid #a371f7',
            marginBottom: '1.5rem',
          }}
        >
          {error}
        </aside>
      )}

      {root && (
        <p style={{ fontSize: '0.85rem', opacity: 0.7 }}>
          Root: <code>{root}</code>
        </p>
      )}

      <section style={{ marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1.1rem', color: '#58a6ff' }}>MEMORY.md (redacted)</h2>
        <pre
          style={{
            background: '#161b22',
            padding: '1rem',
            borderRadius: 8,
            overflow: 'auto',
            fontSize: '0.85rem',
            border: '1px solid #30363d',
          }}
        >
          {safeIndex || '(empty or missing)'}
        </pre>
      </section>

      <section>
        <h2 style={{ fontSize: '1.1rem', color: '#58a6ff' }}>topics/*.md</h2>
        <ul style={{ lineHeight: 1.8 }}>
          {topics.length === 0 ? (
            <li style={{ opacity: 0.6 }}>No topic files found.</li>
          ) : (
            topics.map(f => (
              <li key={f}>
                <code>{f}</code>
              </li>
            ))
          )}
        </ul>
        <p style={{ fontSize: '0.8rem', opacity: 0.55, marginTop: '1rem' }}>
          To view full topic bodies with redaction, add a route that reads each file
          through PrivacyShield — keep this example minimal.
        </p>
      </section>
    </main>
  )
}
