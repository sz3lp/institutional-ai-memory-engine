# Notion Mission Control (duplicate template)

This folder does not ship a proprietary Notion export (formats change often). Instead, use this **setup recipe** to build a dashboard in minutes.

## Create the database

1. In Notion, create a **new page**: “Security Memory — Mission Control”.
2. Add a **linked view** of a new full-page database **Findings** with columns:
   - **Title** (title)
   - **Type** (select: finding, ioc, false_positive, playbook, source, context)
   - **Status** (select: triage, investigating, closed)
   - **Refs** (text) — ticket / incident ID
   - **Memory file** (URL) — link to `topics/…` or repo path
   - **Updated** (date)
3. Create a second database **Stream days** with:
   - **Date** (date)
   - **Path** (text) — e.g. `logs/2026/03/2026-03-31.md`
   - **Notes** (text)

## Wire to this engine

- Point **Memory file** links at the same paths you use in `MEMORY.md` pointers.
- When you regenerate `MEMORY.md` from `knowledge/`, paste the first 20 lines into a Notion **callout** for leadership visibility (still pointer-only).

## Weekly review checklist

- [ ] Confirm no raw secrets pasted into Notion pages (use redacted exports only).
- [ ] Archive closed findings.
- [ ] Align Notion **Refs** with your ITSM (Jira, ServiceNow, etc.).
