# Functional QA Checklist
- Zero uncaught `pageerror` or console `error` events on every route.
- Zero failed HTTP responses (4xx/5xx excluding expected 401 on protected routes when unauthenticated).
- Detect dead buttons (buttons with no handler, disabled without explanation, or `onClick={() => {}}`).
- Detect broken internal links (`href` leading to 404 or fallback redirect loop).
- Test forms with valid, invalid, and empty inputs.
- Verify protected route redirects when unauthenticated (`/dashboard`, `/admin`, `/college`, `/mentor/sessions`).
- Never use real user private data; use dedicated test identities only.
