---
name: accessibility-audit
description: Runs automated WCAG audits via @axe-core/playwright alongside semantic HTML, keyboard focus, heading order, and form label checks.
---

# Accessibility Audit

Use this skill during autonomous website auditing and human-approved remediation workflows.

## Progressive Disclosure
See [references/checklist.md](references/checklist.md) for the complete operational procedure, verification gates, and evidence requirements.

## Core Rules
- Never modify application source code during an audit phase.
- Attach concrete evidence (file path, line number, DOM selector, HTTP status, or screenshot path) to every finding.
- Redact secrets and tokens in all logs, findings, and exported reports.
- Preserve existing brand identity and core architecture.
