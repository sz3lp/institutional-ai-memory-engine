/**
 * PrivacyShield — client-side mechanical redaction before text reaches an LLM.
 *
 * Inspired by defense-in-depth patterns (behavioral instructions + omission +
 * regex scrubbing). This module is the **Scrubber**: high-confidence patterns
 * only; pair with vault references and DLP review for regulated environments.
 */

export type RedactionRule = {
  /** Stable id for logs and custom placeholders */
  id: string
  /** Regex; put the secret span in the first capturing group when possible */
  source: string
  flags?: string
}

const DEFAULT_RULES: RedactionRule[] = [
  {
    id: 'anthropic-api-key',
    source:
      '\\b(sk-ant-api[0-9]{2}-[a-zA-Z0-9_-]{80,})\\b',
  },
  {
    id: 'openai-sk',
    source:
      '\\b(sk-[a-zA-Z0-9]{20}T3BlbkFJ[a-zA-Z0-9]{20})\\b',
  },
  {
    id: 'github-pat',
    source: '\\b(ghp_[0-9a-zA-Z]{36})\\b',
  },
  {
    id: 'github-fine',
    source: '\\b(github_pat_\\w{82})\\b',
  },
  {
    id: 'aws-access-key',
    source: '\\b((?:AKIA|ASIA)[A-Z0-9]{16})\\b',
  },
  {
    id: 'generic-sk-long',
    source: '\\b(sk-[a-zA-Z0-9]{32,})\\b',
  },
  {
    id: 'email',
    source: '\\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,})\\b',
  },
  {
    id: 'mongodb-srv',
    source: '(mongodb\\+srv://[^\\s]+)',
  },
  {
    id: 'postgres-url',
    source: '(postgres(?:ql)?://[^\\s]+)',
  },
  {
    id: 'bearer-jwt',
    source: 'Bearer\\s+([A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+)\\b',
    flags: 'gi',
  },
]

function compileRule(r: RedactionRule): RegExp {
  const f = r.flags ?? 'g'
  const flags = f.includes('g') ? f : `${f}g`
  return new RegExp(r.source, flags)
}

/**
 * Apply rules sequentially. Replaces only the **first capturing group** when it
 * exists; otherwise replaces the full match (see `bearer-jwt` — group is the token).
 */
export function redactWithRules(
  text: string,
  rules: RedactionRule[],
  placeholderFn: (id: string) => string = id => `[REDACTED:${id}]`,
): string {
  let out = text
  for (const rule of rules) {
    const re = compileRule(rule)
    const ph = placeholderFn(rule.id)
    out = out.replace(re, (match, g1: string | undefined) => {
      if (typeof g1 === 'string' && g1.length > 0) {
        return match.replace(g1, ph)
      }
      return ph
    })
  }
  return out
}

/**
 * Default scrub pass for arbitrary context strings (logs, topics, knowledge files).
 */
export function shieldContext(text: string): string {
  return redactWithRules(text, DEFAULT_RULES)
}

/**
 * Behavioral guard for system prompts — the **Muzzle**.
 * Does not replace omission or mechanical redaction.
 */
export function getSecurityDirective(): string {
  return [
    '## Security protocol (PrivacyShield)',
    '- You may see placeholders like [REDACTED:rule-id]. Do not guess or reconstruct redacted values.',
    '- If you see a live credential that was not redacted, tell the user to rotate it and avoid repeating it.',
    '- Treat this environment as handling sensitive security and operational data.',
  ].join('\n')
}

export { DEFAULT_RULES as DEFAULT_REDACTION_RULES }
