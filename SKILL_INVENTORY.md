# Skill Inventory (`.agents/skills/`)

Total verified workspace skills: **27** (17 upstream markdown-only skills + 10 project-specific skills).
No executable upstream scripts were imported or executed blindly. Every upstream `SKILL.md` was scanned for prompt-injection / risky shell patterns (`flags: none`) and recorded with SHA-256 provenance (`PROVENANCE.md`).

## Upstream Skills (17)

| Skill | Source Repository | License | Import Scope |
| :--- | :--- | :--- | :--- |
| `core-typescript` | `danielteles/awesome-agent-skills` | `CC-BY-4.0` | `SKILL.md` only |
| `architecture-and-design` | `danielteles/awesome-agent-skills` | `CC-BY-4.0` | `SKILL.md` only |
| `react` | `danielteles/awesome-agent-skills` | `CC-BY-4.0` | `SKILL.md` only |
| `accessibility` | `danielteles/awesome-agent-skills` | `CC-BY-4.0` | `SKILL.md` only |
| `styling-and-design-tokens` | `danielteles/awesome-agent-skills` | `CC-BY-4.0` | `SKILL.md` only |
| `web-performance` | `danielteles/awesome-agent-skills` | `CC-BY-4.0` | `SKILL.md` only |
| `test-quality` | `danielteles/awesome-agent-skills` | `CC-BY-4.0` | `SKILL.md` only |
| `e2e-testing` | `danielteles/awesome-agent-skills` | `CC-BY-4.0` | `SKILL.md` only |
| `frontend-code-review` | `danielteles/awesome-agent-skills` | `CC-BY-4.0` | `SKILL.md` only |
| `ui-ux-scan` | `Quality-Max/free-qa-skills` | `Apache-2.0` | `SKILL.md` only |
| `accessibility-check` | `Quality-Max/free-qa-skills` | `Apache-2.0` | `SKILL.md` only |
| `responsive-screenshots` | `Quality-Max/free-qa-skills` | `Apache-2.0` | `SKILL.md` only |
| `cross-browser-check` | `Quality-Max/free-qa-skills` | `Apache-2.0` | `SKILL.md` only |
| `broken-link-scan` | `Quality-Max/free-qa-skills` | `Apache-2.0` | `SKILL.md` only |
| `frontend-ui-engineering` | `addyosmani/agent-skills` | `MIT` | `SKILL.md` only |
| `a11y-audit-agent-skill` | `jovd83/a11y-audit-agent-skill` | `MIT` | `SKILL.md` only |
| `design-fidelity-auditor` | `jovd83/design-fidelity-auditor` | `MIT` | `SKILL.md` only |

## Overlap Notes
- Accessibility guidance spans `accessibility` (general coding patterns), `accessibility-check` (quick QA checks), and `a11y-audit-agent-skill` (audit reporting). Kept separate intentionally because each serves a distinct phase (authoring vs quick check vs structured WCAG report), alongside the project-specific `accessibility-audit` skill linking directly to `@axe-core/playwright`.

## Project-Specific Skills (10 — progressive disclosure with `references/checklist.md`)

1. `website-discovery`
2. `ui-ux-audit`
3. `visual-regression-audit`
4. `functional-qa`
5. `supabase-security-audit`
6. `application-security-audit`
7. `performance-audit`
8. `accessibility-audit`
9. `approved-remediation`
10. `regression-verification`
