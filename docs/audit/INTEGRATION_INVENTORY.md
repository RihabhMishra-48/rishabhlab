# Integration Inventory

| Integration | Type | Env Vars | Evidence Files |
| :--- | :--- | :--- | :--- |
| **Supabase** | Database & Auth | `SUPABASE_URL`, `VITE_SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | `client/src/services/supabase.ts`<br>`server/src/config/supabase.ts`<br>`server/src/seed/seedSupabase.ts` |
| **Google Gemini AI** | LLM / AI | `GEMINI_API_KEY` | - |
| **PyCode** | External Learning Hub | `PYCODE_BASE_URL`, `VITE_PYCODE_BASE_URL`, `PYCODE_API_KEY` | `client/src/components/pycode/ActivityHeatmap.tsx`<br>`client/src/components/pycode/CodeathonsHub.tsx`<br>`client/src/components/pycode/LeaderboardModal.tsx`<br>`client/src/components/pycode/PracticeQuestionsArena.tsx`<br>`client/src/components/pycode/PyCodeBrandBadge.tsx` |
| **Resend** | Transactional Email | `RESEND_API_KEY` | - |
| **Nodemailer** | SMTP Email | `SMTP_HOST`, `SMTP_USER` | - |
| **MongoDB / Mongoose (legacy)** | Database (check if unused) | - | - |
| **Monaco Editor** | Code IDE Component | - | - |
| **Vercel** | Deployment / Serverless | `VERCEL` | - |
