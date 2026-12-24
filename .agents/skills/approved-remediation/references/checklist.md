# Safe One-Click Remediation Protocol
1. Read only findings with `approvalStatus === 'APPROVED'`.
2. Check Git status when in a Git repo; preserve uncommitted user changes and create branch `audit/remediation-<timestamp>`.
3. Always create timestamped file backups under `audit-engine/data/backups/<batchId>/` before writing any file.
4. NEVER auto-apply changes to:
   - Production database policies or data
   - Credentials / `.env` files
   - Major dependency upgrades
   - Deployment configuration (`vercel.json`)
   - Authentication architecture
   Require separate explicit approval for those categories.
5. Validate exact target snippet matches before applying patches; abort cleanly on mismatch.
6. Never auto-commit, push, or deploy.
7. Trigger `regression-verification` immediately after applying.
