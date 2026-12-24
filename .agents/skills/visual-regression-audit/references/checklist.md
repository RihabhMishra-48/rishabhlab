# Visual Regression Procedure
1. Capture initial viewport and full-page screenshots for every reachable route at desktop (1440x900) and mobile (375x812).
2. Store baselines under `audit-engine/data/screenshots/baseline/<runId>/`.
3. After approved remediation, capture fresh screenshots under `audit-engine/data/screenshots/after/<runId>/`.
4. Generate PNG pixel-diff overlays using `pixelmatch` and compute diff percentage.
5. Flag unexpected layout shifts, missing elements, overflow, or image distortion (>0.5% diff outside expected fix region).
6. Attach original, diff, and after-fix screenshots to every UI finding.
