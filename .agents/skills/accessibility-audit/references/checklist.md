# Accessibility Audit Checklist
1. Execute `@axe-core/playwright` on every reachable route and major interactive state.
2. Check WCAG 2.1 AA tags: `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`.
3. Separately record automated findings vs checks requiring manual verification (screen-reader announcements, logical tab order, keyboard trap testing).
4. Flag missing form labels, low contrast, missing button/link accessible names, missing image `alt` text, and duplicate IDs.
