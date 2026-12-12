# Client Implementation Playbook — Institutional Investment Office

This playbook outlines how an **AI Solutions Specialist** takes an institutional investment office from disconnected manual workflows to a live, AI-native shared brain.

---

## Phase 1: Discovery & Workflow Mapping (Week 1)
- **Stakeholders:** CIO, Investment Directors, Portfolio Managers, Operations Lead.
- **Goal:** Identify the 5+ systems where data currently lives (Custodian, CRM, Manager Portal, Email, IC Folders) and rank the highest-friction manual handoffs.
- **Deliverable:** Workflow map + data sensitivity inventory (PII, API keys, account numbers).

## Phase 2: Trial & Unified Ingestion (Week 2)
- **Setup:** Initialize `MemoryEngine` with `ensureLayout()` to establish `logs/`, `topics/`, `knowledge/`, and `MEMORY.md`.
- **Ingestion:** Connect daily custodian, CRM, and manager-letter feeds into Layer 1 (`appendStreamLine`).
- **Verification:** Confirm raw audit trails are preserved on disk while `shieldContext()` redacts sensitive credentials and contact PII before LLM context assembly.

## Phase 3: Agent & Template Design (Week 3)
- **Manager Watch:** Standardize `topics/` templates for quarterly manager letters, covenant checks, and style-drift alerts.
- **IC Prep:** Store firm-specific diligence checklists in `knowledge/` and regenerate pointer-only `MEMORY.md` (`generateIndexFromKnowledge()`).

## Phase 4: Go-Live & Team Training (Week 4)
- **Training:** Walk investment analysts and operations leads through reviewing `[REDACTED:…]` outputs, verifying primary-source pointers, and escalating exceptions.
- **Guardrails:** Pair every agent prompt with `getSecurityDirective()`.

## Phase 5: Ongoing Watch & Product Feedback (Post Go-Live)
- **Continuous Monitoring:** Track agent accuracy, redaction coverage, and time saved on weekly IC packet assembly.
- **Product Loop:** Package recurring client workflow patterns into reusable templates and feed edge cases back to Product & Engineering.
