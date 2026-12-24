# Application Security Checklist
1. Secret detection: scan source code for hardcoded JWTs, `service_role` keys, API keys, passwords, and private keys. ALWAYS redact values in logs and reports.
2. Risky JS/TS patterns: `eval()`, `new Function()`, `dangerouslySetInnerHTML`, `innerHTML`, unvalidated redirects, open CORS callbacks, missing auth middleware on Express routes.
3. Dependency audit: run `npm audit --json` (and Trivy/Semgrep/Gitleaks when installed locally).
4. Passive HTTP headers: check `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Strict-Transport-Security`, cookie flags (`HttpOnly`, `Secure`, `SameSite`).
5. Distinguish `Confirmed` vulnerabilities from `Suspected` or `Needs manual verification`.
6. Passive scanning only; never perform active exploitation outside authorized staging targets.
