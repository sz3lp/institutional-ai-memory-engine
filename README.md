# Institutional AI Memory Engine — Client Implementation Showcase

**A three-layer, privacy-first shared brain for AI agents operating across institutional investment offices—unifying disconnected systems with deterministic client-side redaction.**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6.svg)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933.svg)](https://nodejs.org/)

---

## Why this exists

Institutional investment offices (endowments, foundations, pensions, family offices, and asset managers) often operate across five disconnected systems—custodian portals, CRMs, manager data rooms, email, and internal IC notes—with analysts manually moving information between them.

When deploying AI agents to automate **research, diligence, and ongoing manager/position watch**, two requirements are non-negotiable:
1. **Precision & Auditability** — Numbers and findings must trace back to primary sources before reaching an Investment Committee (IC).
2. **Privacy & Compliance** — Custodian tokens, LP/contact emails, and internal connection strings must never leak into LLM prompts.

This project implements a **defense-in-depth** memory architecture that keeps raw audit trails verbatim on disk while automatically shielding every string bound for an LLM or UI:

| Layer | Name | What it does |
|-------|------|--------------|
| **Muzzle** | Behavioral | `getSecurityDirective()` instructs the model how to treat `[REDACTED:…]` placeholders without guessing. |
| **Blindfold** | Omission | Only curated pointers (`MEMORY.md`) and explicitly requested topics enter LLM context. |
| **Scrubber** | Mechanical | `shieldContext()` regex-redacts high-confidence secrets & PII **before** read APIs return text. |

---

## The three memory layers

1. **Stream (`logs/YYYY/MM/YYYY-MM-DD.md`)** — Append-only daily operational feed unifying custodian syncs, manager letters, and CRM/IC notes (verbatim on disk).
2. **Topics & Knowledge (`topics/`, `knowledge/`)** — Structured markdown with YAML frontmatter (`finding`, `playbook`, `source`, `context`) and long-form diligence playbooks.
3. **Index (`MEMORY.md`)** — Pointer-only entrypoint (`- [Title](path) — hook`), capped at **200 lines / 25 KB** so agent context stays fast and bounded.

---

## Quickstart & Live Demos

**Requirements:** Node.js **20+**.

```bash
npm install
npm run build
npm test
```

### Run the Institutional Investment Office Showcase
Simulates an **AI Solutions Specialist** onboarding an endowment office: unifying Custodian, Manager Portal, and CRM feeds, writing an IC Diligence Playbook, and assembling shielded context for an AI agent:

```bash
npm run demo:ic
```

### Run the Base Security Engine Demo

```bash
npm run demo
```

---

## Client Implementation Playbook

See [`docs/IMPLEMENTATION_PLAYBOOK.md`](./docs/IMPLEMENTATION_PLAYBOOK.md) for the end-to-end client onboarding framework (Discovery → Trial & Ingestion → Agent & Workflow Design → Go-Live & Training → Ongoing Watch).

---

## Library Usage

```typescript
import { MemoryEngine, getSecurityDirective, shieldContext } from './src/index.js'

const engine = new MemoryEngine({ rootDir: './memory-store' })
await engine.ensureLayout()

// 1. Ingest from custodian / CRM / manager portal (stored verbatim on disk)
await engine.appendStreamLine(new Date(), '[Custodian] Q3 NAV synced; contact ops@fund.example')

// 2. Read for LLM context — automatically scrubbed
const safeStream = await engine.readStreamDayForContext(new Date())

// 3. Assemble system prompt with behavioral guardrails
const systemPrompt = getSecurityDirective() + '\n\n' + safeStream
```
