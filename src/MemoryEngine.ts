/**
 * Privacy-First Security Memory Engine — three-layer file-backed memory for AI agents.
 *
 * **Layers**
 * 1. **Stream** — Append-only dated logs (`logs/YYYY/MM/YYYY-MM-DD.md`) for raw ingest.
 * 2. **Topics** — Structured markdown with YAML frontmatter (findings, IOCs, playbooks, …).
 * 3. **Index** — `MEMORY.md` pointer list (truncated to max lines/bytes); detail lives in topic/knowledge files.
 *
 * **Privacy:** Text read from `topics/` or `knowledge/` for LLM context is passed through
 * {@link shieldContext} before it is returned. On-disk files remain unchanged unless you
 * overwrite them yourself.
 */

import {
  mkdir,
  readFile,
  readdir,
  writeFile,
  appendFile,
} from 'node:fs/promises'
import { dirname, join, normalize, relative, resolve, sep } from 'node:path'

import { shieldContext } from './utils/PrivacyShield.js'

// ─── Index (MEMORY.md) ─────────────────────────────────────────────────────

export const INDEX_FILENAME = 'MEMORY.md'
export const MAX_INDEX_LINES = 200
export const MAX_INDEX_BYTES = 25_000

export type IndexTruncation = {
  content: string
  lineCount: number
  byteCount: number
  wasLineTruncated: boolean
  wasByteTruncated: boolean
}

/**
 * Truncate index: line cap first, then byte cap at last newline before limit.
 */
export function truncateIndexContent(raw: string): IndexTruncation {
  const trimmed = raw.trim()
  const contentLines = trimmed.split('\n')
  const lineCount = contentLines.length
  const byteCount = trimmed.length

  const wasLineTruncated = lineCount > MAX_INDEX_LINES
  const wasByteTruncated = byteCount > MAX_INDEX_BYTES

  if (!wasLineTruncated && !wasByteTruncated) {
    return {
      content: trimmed,
      lineCount,
      byteCount,
      wasLineTruncated,
      wasByteTruncated,
    }
  }

  let truncated = wasLineTruncated
    ? contentLines.slice(0, MAX_INDEX_LINES).join('\n')
    : trimmed

  if (truncated.length > MAX_INDEX_BYTES) {
    const cutAt = truncated.lastIndexOf('\n', MAX_INDEX_BYTES)
    truncated = truncated.slice(0, cutAt > 0 ? cutAt : MAX_INDEX_BYTES)
  }

  const reason =
    wasByteTruncated && !wasLineTruncated
      ? `${byteCount} bytes (limit: ${MAX_INDEX_BYTES})`
      : wasLineTruncated && !wasByteTruncated
        ? `${lineCount} lines (limit: ${MAX_INDEX_LINES})`
        : `${lineCount} lines and ${byteCount} bytes`

  return {
    content:
      truncated +
      `\n\n> WARNING: ${INDEX_FILENAME} exceeds limits (${reason}). Only part loaded. Keep entries one short line each; put detail in topic/knowledge files.`,
    lineCount,
    byteCount,
    wasLineTruncated,
    wasByteTruncated,
  }
}

export type IndexPointer = {
  title: string
  target: string
  hook: string
  rawLine: string
}

/** Parse `- [Title](path.md) — hook` list items */
export function parseIndexPointers(indexMarkdown: string): IndexPointer[] {
  const lines = indexMarkdown.split('\n')
  const out: IndexPointer[] = []
  const re =
    /^\s*-\s*\[([^\]]*)\]\(([^)\s]+)\)\s*(?:[—–-]\s*(.*))?\s*$/

  for (const line of lines) {
    const m = line.match(re)
    if (!m) continue
    out.push({
      title: m[1].trim(),
      target: m[2].trim(),
      hook: (m[3] ?? '').trim(),
      rawLine: line.trimEnd(),
    })
  }
  return out
}

export function formatIndexPointer(
  title: string,
  relativePath: string,
  hook: string,
): string {
  const h = hook.trim() ? ` — ${hook.trim()}` : ''
  return `- [${title}](${relativePath})${h}`
}

// ─── Topic taxonomy (security auditing) ─────────────────────────────────────

export const AUDIT_TOPIC_TYPES = [
  'finding',
  'ioc',
  'false_positive',
  'playbook',
  'source',
  'context',
] as const

export type AuditTopicType = (typeof AUDIT_TOPIC_TYPES)[number]

export function parseAuditTopicType(raw: unknown): AuditTopicType | undefined {
  if (typeof raw !== 'string') return undefined
  return AUDIT_TOPIC_TYPES.find(t => t === raw)
}

export type TopicFrontmatter = {
  name: string
  description: string
  type: AuditTopicType
  updated?: string
  refs?: string
}

function escapeYamlScalar(s: string): string {
  if (/[:#\n"']/.test(s)) {
    return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
  }
  return s
}

export function serializeTopicDocument(
  fm: TopicFrontmatter,
  body: string,
): string {
  const lines = [
    '---',
    `name: ${escapeYamlScalar(fm.name)}`,
    `description: ${escapeYamlScalar(fm.description)}`,
    `type: ${fm.type}`,
  ]
  if (fm.updated) lines.push(`updated: ${escapeYamlScalar(fm.updated)}`)
  if (fm.refs) lines.push(`refs: ${escapeYamlScalar(fm.refs)}`)
  lines.push('---', '', body.trimEnd(), '')
  return lines.join('\n')
}

export const AuditMemoryLayer = {
  Stream: 'stream',
  Topic: 'topic',
  Index: 'index',
} as const

export type AuditMemoryLayerId =
  (typeof AuditMemoryLayer)[keyof typeof AuditMemoryLayer]

const DEFAULT_KNOWLEDGE_SUBDIR = 'knowledge'
const DEFAULT_HOOK_MAX = 120

function titleFromFirstLine(firstLine: string): string {
  return firstLine.replace(/^\s*#+\s*/, '').trim() || 'Untitled'
}

function shortSummaryFromBody(fileText: string, maxChars: number): string {
  const lines = fileText.split('\n')
  const rest = lines.slice(1).join('\n').trim()
  const oneLine = rest.replace(/\s+/g, ' ').trim()
  if (!oneLine) return 'Short summary.'
  if (oneLine.length <= maxChars) return oneLine
  return `${oneLine.slice(0, maxChars - 1)}…`
}

/**
 * Scan `rootDir/knowledge/` for `.md`/`.txt`, build pointer lines into `MEMORY.md`.
 * File content is shielded before titles/hooks are derived so the index stays safe.
 */
export async function generateIndexFromKnowledge(
  rootDir: string,
  knowledgeSubdir = DEFAULT_KNOWLEDGE_SUBDIR,
): Promise<IndexTruncation> {
  const root = resolve(rootDir)
  const knowledgeDir = join(root, knowledgeSubdir)
  const indexAbs = join(root, INDEX_FILENAME)

  let names: string[] = []
  try {
    const entries = await readdir(knowledgeDir, { withFileTypes: true })
    names = entries
      .filter(
        d =>
          d.isFile() &&
          /\.(md|txt)$/i.test(d.name) &&
          d.name !== INDEX_FILENAME,
      )
      .map(d => d.name)
      .sort((a, b) => a.localeCompare(b))
  } catch (e: unknown) {
    const code = errnoCode(e)
    if (code !== 'ENOENT') throw e
  }

  const prefix = `${knowledgeSubdir.replace(/\\/g, '/')}/`
  const pointerLines: string[] = []

  for (const name of names) {
    const abs = join(knowledgeDir, name)
    const raw = await readFile(abs, 'utf-8')
    const safe = shieldContext(raw)
    const firstLine = safe.split(/\r?\n/, 1)[0] ?? ''
    const title = titleFromFirstLine(firstLine)
    const hook = shortSummaryFromBody(safe, DEFAULT_HOOK_MAX)
    const rel = `${prefix}${name.replace(/\\/g, '/')}`
    pointerLines.push(formatIndexPointer(title, rel, hook))
  }

  const body = pointerLines.join('\n')
  const truncated = truncateIndexContent(body)

  await mkdir(root, { recursive: true })
  await writeFile(indexAbs, truncated.content.trimEnd() + '\n', 'utf-8')

  return truncated
}

function errnoCode(e: unknown): string {
  if (e && typeof e === 'object' && 'code' in e) {
    const c = (e as { code?: unknown }).code
    if (typeof c === 'string') return c
  }
  return ''
}

// ─── Engine ────────────────────────────────────────────────────────────────

export type MemoryEngineOptions = {
  /** Root directory for memory (MEMORY.md, topics, knowledge, logs) */
  rootDir: string
  /** Topic files directory, default `topics` */
  topicsSubdir?: string
  /** Knowledge corpus directory, default `knowledge` */
  knowledgeSubdir?: string
}

/**
 * Coordinates stream, topics, knowledge, and MEMORY.md with PrivacyShield on read paths.
 */
export class MemoryEngine {
  readonly rootDir: string
  readonly topicsDir: string
  readonly knowledgeDir: string

  constructor(opts: MemoryEngineOptions) {
    this.rootDir = resolve(opts.rootDir)
    this.topicsDir = join(this.rootDir, opts.topicsSubdir ?? 'topics')
    this.knowledgeDir = join(
      this.rootDir,
      opts.knowledgeSubdir ?? DEFAULT_KNOWLEDGE_SUBDIR,
    )
  }

  private indexPath(): string {
    return join(this.rootDir, INDEX_FILENAME)
  }

  /** Resolve path under root; reject `..` traversal */
  private safeResolvedUnderRoot(relOrAbs: string): string {
    const resolved = resolve(this.rootDir, relOrAbs)
    const rel = relative(this.rootDir, resolved)
    if (rel.startsWith('..') || rel.includes(`..${sep}`)) {
      throw new Error(`Path escapes memory root: ${relOrAbs}`)
    }
    return resolved
  }

  /** True if absolute path is under `dir` (same root, not `..`). */
  private isUnderDir(absPath: string, dir: string): boolean {
    const base = resolve(dir)
    const abs = resolve(absPath)
    const rel = relative(base, abs)
    if (rel === '') return false
    return !rel.startsWith('..') && !rel.includes(`..${sep}`)
  }

  private shouldShieldRead(absPath: string): boolean {
    return (
      this.isUnderDir(absPath, this.topicsDir) ||
      this.isUnderDir(absPath, this.knowledgeDir)
    )
  }

  async ensureLayout(): Promise<void> {
    await mkdir(this.rootDir, { recursive: true })
    await mkdir(this.topicsDir, { recursive: true })
    await mkdir(this.knowledgeDir, { recursive: true })
    await mkdir(join(this.rootDir, 'logs'), { recursive: true })
  }

  async readIndexRaw(): Promise<string> {
    try {
      return await readFile(this.indexPath(), 'utf-8')
    } catch (e: unknown) {
      if (errnoCode(e) === 'ENOENT') return ''
      throw e
    }
  }

  async readIndexForContext(): Promise<IndexTruncation> {
    const raw = await this.readIndexRaw()
    if (!raw.trim()) {
      return {
        content: '',
        lineCount: 0,
        byteCount: 0,
        wasLineTruncated: false,
        wasByteTruncated: false,
      }
    }
    return truncateIndexContent(raw)
  }

  async writeIndexFull(content: string): Promise<void> {
    await this.ensureLayout()
    await writeFile(this.indexPath(), content.trimEnd() + '\n', 'utf-8')
  }

  async listPointers(): Promise<IndexPointer[]> {
    return parseIndexPointers(await this.readIndexRaw())
  }

  async upsertIndexPointer(pointer: {
    title: string
    relativeTopicPath: string
    hook: string
  }): Promise<void> {
    const line = formatIndexPointer(
      pointer.title,
      pointer.relativeTopicPath,
      pointer.hook,
    )
    const raw = await this.readIndexRaw()
    const lines = raw.split('\n')
    const target = pointer.relativeTopicPath
    const filtered = lines.filter(l => {
      const p = parseIndexPointers(l)
      return !(p.length === 1 && p[0].target === target)
    })
    const body = [...filtered.filter(l => l.trim().length > 0), line].join('\n')
    await this.writeIndexFull(body)
  }

  topicPathRelative(filename: string): string {
    const sub = optsTopicsRel(this.topicsDir, this.rootDir)
    return join(sub, filename).replace(/\\/g, '/')
  }

  async writeTopic(
    filename: string,
    fm: TopicFrontmatter,
    body: string,
  ): Promise<void> {
    await this.ensureLayout()
    const abs = this.safeResolvedUnderRoot(join(this.topicsDir, filename))
    if (!abs.startsWith(resolve(this.topicsDir))) {
      throw new Error('Topic must live under topics directory')
    }
    await mkdir(resolve(this.topicsDir), { recursive: true })
    await writeFile(abs, serializeTopicDocument(fm, body), 'utf-8')
  }

  /**
   * Read topic file. **Shielded** before return (for LLM / display).
   */
  async readTopic(filename: string): Promise<string> {
    const abs = this.safeResolvedUnderRoot(join(this.topicsDir, filename))
    const text = await readFile(abs, 'utf-8')
    return this.shouldShieldRead(abs) ? shieldContext(text) : text
  }

  /**
   * Read a file under `knowledge/`. Always **shielded**.
   */
  async readKnowledgeFile(relPath: string): Promise<string> {
    const abs = this.safeResolvedUnderRoot(join(this.knowledgeDir, relPath))
    if (!this.isUnderDir(abs, this.knowledgeDir)) {
      throw new Error('Path must resolve under the knowledge directory')
    }
    return shieldContext(await readFile(abs, 'utf-8'))
  }

  streamFilePathForDate(d: Date): string {
    const y = d.getUTCFullYear()
    const m = String(d.getUTCMonth() + 1).padStart(2, '0')
    const day = String(d.getUTCDate()).padStart(2, '0')
    return join('logs', String(y), m, `${y}-${m}-${day}.md`)
  }

  async appendStreamLine(d: Date, line: string): Promise<void> {
    await this.ensureLayout()
    const rel = this.streamFilePathForDate(d)
    const abs = this.safeResolvedUnderRoot(join(this.rootDir, rel))
    const logRoot = resolve(this.rootDir, 'logs')
    if (!abs.startsWith(logRoot)) {
      throw new Error('Stream path must stay under logs/')
    }
    await mkdir(dirname(abs), { recursive: true })
    const ts = d.toISOString()
    await appendFile(abs, `- \`${ts}\` ${line.trim()}\n`, 'utf-8')
  }

  /**
   * Read stream file for a date. **Shielded** for safe LLM context (raw remains on disk).
   */
  async readStreamDayForContext(d: Date): Promise<string> {
    const rel = this.streamFilePathForDate(d)
    const abs = this.safeResolvedUnderRoot(join(this.rootDir, rel))
    try {
      const raw = await readFile(abs, 'utf-8')
      return shieldContext(raw)
    } catch (e: unknown) {
      if (errnoCode(e) === 'ENOENT') return ''
      throw e
    }
  }

  async loadIndexWithTopics(): Promise<{
    index: IndexTruncation
    pointers: IndexPointer[]
    topics: Array<{ pointer: IndexPointer; content: string | null; error?: string }>
  }> {
    const raw = await this.readIndexRaw()
    const pointers = parseIndexPointers(raw)
    const index = raw.trim()
      ? truncateIndexContent(raw)
      : {
          content: '',
          lineCount: 0,
          byteCount: 0,
          wasLineTruncated: false,
          wasByteTruncated: false,
        }

    const topics: Array<{
      pointer: IndexPointer
      content: string | null
      error?: string
    }> = []

    for (const p of pointers) {
      try {
        const abs = this.safeResolvedUnderRoot(join(this.rootDir, p.target))
        let content = await readFile(abs, 'utf-8')
        if (this.shouldShieldRead(abs)) {
          content = shieldContext(content)
        }
        topics.push({ pointer: p, content })
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        topics.push({ pointer: p, content: null, error: msg })
      }
    }

    return { index, pointers, topics }
  }
}

function optsTopicsRel(topicsDir: string, rootDir: string): string {
  const rel = relative(rootDir, topicsDir)
  return rel ? normalize(rel).replace(/\\/g, '/') : 'topics'
}
