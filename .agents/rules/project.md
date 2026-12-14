---
description: MomentCapture project working rules and engineering standards
trigger: always_on
---

# MomentCapture Project Rules

## Working Rules
- First write an implementation plan (folder tree, data schema, routes, phases) and wait for user approval before coding.
- Build one phase at a time. After each phase, run the app, test it in the browser, fix all console errors, show screenshots, then stop and wait before starting the next phase.
- No placeholders, dead buttons, TODOs, or fake data in the UI.
- Never claim something works unless it has been tested and verified in the browser.

## Architecture & Stack Constraints
- HTML5, CSS3, vanilla JavaScript ES modules only — no frameworks or build steps required.
- IndexedDB for photos, memories, diary entries, and user profiles; LocalStorage for preferences and lightweight session state.
- Chart.js stored locally under `/assets` for offline support.
- Single-page app with hash routing, Service Worker, and Web App Manifest.
- All data access must go through `/js/services` so future backends (Firebase Auth, Storage, sync) can replace local storage without modifying views.
- Keep documented interface stubs (no UI) in `/js/future` for AI suggestions, face recognition, maps, voice notes, video, calendar, and push notifications.

## Quality & Security Standards
- Strict Content Security Policy (CSP); never inject raw user HTML (`innerHTML` with unsanitized strings is forbidden).
- Sanitize all inputs and rich text; validate upload MIME types, file sizes, and imported JSON schemas.
- Support keyboard navigation, focus trapping in modals, ARIA labels, and accessible contrast across Dark (default), Light, and High-Contrast themes.
- Respect `prefers-reduced-motion`.
- Maintain smooth performance with 500+ memories and handle storage quota errors gracefully.
- Test responsive layouts at `360px`, `768px`, and `1440px`.
