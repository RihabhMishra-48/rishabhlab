# Regression Verification Protocol
1. Run `npm run build --prefix client && npm run build --prefix server`.
2. Re-run the specific scanner/test tied to each fixed finding (Playwright, axe-core, static security rule, SQL check).
3. Capture after-fix screenshots and compare with baseline via `pixelmatch`.
4. Only transition status from `FIXED` -> `VERIFIED` when the original defect no longer reproduces AND builds/tests pass.
5. Transition to `FAILED_VERIFICATION` or `REOPENED` with full evidence if any check fails.
