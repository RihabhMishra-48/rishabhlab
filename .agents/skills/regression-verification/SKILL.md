---
name: regression-verification
description: Re-runs TypeScript checks, production builds, targeted Playwright browser checks, visual diffs, and security checks to verify fixes before marking VERIFIED.
---

# Regression Verification Protocol

Use this skill during autonomous website auditing and human-approved remediation workflows.

## Progressive Disclosure
See [references/checklist.md](references/checklist.md) for the complete operational procedure, verification gates, and evidence requirements.

## Core Rules
- Never modify application source code during an audit phase.
- Attach concrete evidence (file path, line number, DOM selector, HTTP status, or screenshot path) to every finding.
- Redact secrets and tokens in all logs, findings, and exported reports.
- Preserve existing brand identity and core architecture.
