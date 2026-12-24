# Performance Audit Checklist
1. Inspect Vite production build output (`dist/assets/`) for oversized JS/CSS chunks (>500 kB warning) and mixed static/dynamic imports.
2. Measure navigation timing, DOM nodes count, FCP, LCP, CLS, transfer size, and duplicate network requests via Playwright PerformanceObserver.
3. Flag unoptimized images (`>300 kB`, missing `loading="lazy"`, missing dimensions causing CLS).
4. Check for Lighthouse CLI availability and record scores when installed.
5. Never suggest speculative optimizations without measured evidence.
