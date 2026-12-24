# Tool Inventory

Status reflects actual host environment inspection during setup. Tools marked **Unavailable** are honestly reported as unavailable and never faked as executed.

| Tool | Installed | Role | Status / Fallback |
| :--- | :---: | :--- | :--- |
| **Playwright** | Yes (`1.51.1` engine, Chromium cached at `~/Library/Caches/ms-playwright`) | Route crawl, interactions, 7-viewport UI/UX, screenshots, console/network QA, PDF export | **Executed** |
| **axe-core** (`@axe-core/playwright`) | Yes (`4.10.1`) | Automated WCAG 2.1 AA accessibility audits | **Executed** |
| **pixelmatch + pngjs** | Yes (`6.0.0` / `7.0.0`) | Visual regression pixel-diff comparisons | **Installed & ready** (runs in `after` mode vs baseline) |
| **Vitest** | Yes (`2.1.8`) | Unit & controlled demo app end-to-end tests | **Executed** (3/3 passed) |
| **npm audit** | Yes (via Node 24 / npm 11.17) | Dependency vulnerability audit | **Executed** (`client` & `server`) |
| **Built-in SQL/RLS Auditor** | Yes (`audit-engine`) | Static Supabase RLS, `SECURITY DEFINER`, role escalation, `service_role` JWT checks | **Executed** |
| **Built-in Static Security Scanner** | Yes (`audit-engine`) | `eval()`, `dangerouslySetInnerHTML`, open CORS, secret redaction, hover-policy check | **Executed** |
| **Passive HTTP Header Inspector** | Yes (`audit-engine`) | Passive check for CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` | **Executed** |
| **Lighthouse** | No | Core Web Vitals, Lighthouse scoring | Unavailable on host (`brew` not installed). Playwright PerformanceObserver + bundle analyzer used instead. |
| **Lighthouse CI (`lhci`)** | No | Performance regression tracking | Unavailable on host. |
| **Semgrep** | No | External SAST rule engine | Unavailable on host; built-in JS/TS static rules ran instead. |
| **Gitleaks** | No | Git history secret scanning | Unavailable on host (target dir is also not a `.git` repo yet). Built-in source JWT/key scanner ran instead. |
| **Trivy** | No | Supply-chain / container / IaC scan | Unavailable on host; `npm audit` ran instead. |
| **OWASP ZAP** | No | Passive proxy scanner | Unavailable on host; passive HTTP header inspector ran instead. |
| **Supabase CLI** | No | Local Supabase, live DB lint, RLS pgTAP tests | Unavailable on host; static SQL/RLS analyzer ran instead. |
