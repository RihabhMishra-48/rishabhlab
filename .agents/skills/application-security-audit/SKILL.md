---
name: application-security-audit
description: Runs defensive static security checks, secret scanning (with redaction), dependency auditing, and passive HTTP security header analysis.
---

# Application Security Audit

Use this skill during autonomous website auditing and human-approved remediation workflows.

## Progressive Disclosure
See [references/checklist.md](references/checklist.md) for the complete operational procedure, verification gates, and evidence requirements.

## Core Rules
- Never modify application source code during an audit phase.
- Attach concrete evidence (file path, line number, DOM selector, HTTP status, or screenshot path) to every finding.
- Redact secrets and tokens in all logs, findings, and exported reports.
- Preserve existing brand identity and core architecture.
