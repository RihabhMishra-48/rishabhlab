# UI/UX & Responsive Audit Checklist
## Viewports (mandatory)
375x812, 390x844, 768x1024, 1024x768, 1280x800, 1440x900, 1920x1080

## Automated DOM checks
- Horizontal overflow (`document.documentElement.scrollWidth > window.innerWidth + 1`)
- Clipped text & overlapping interactive elements
- Touch target size < 44x44px on mobile viewports (375, 390)
- Broken images (`naturalWidth === 0`) and aspect ratio distortion
- Missing hover/focus-visible styles or generic `translateY(-2px)`/`scale(...)` lifts (per repo guidelines)
- Heading hierarchy skips (h1 -> h3) and font-size consistency
- Empty/loading/error state presence

## Design Preservation Rule
Preserve existing brand identity, typography, palette, and layout direction. Propose targeted surgical improvements backed by before/after screenshots.
