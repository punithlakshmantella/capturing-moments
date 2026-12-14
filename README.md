# MomentCapture — Digital Memory Journal

**MomentCapture** is an offline-first, privacy-focused digital memory journal built with vanilla **HTML5**, **CSS3**, and **JavaScript ES Modules**—designed to feel like Google Photos + Apple Journal with zero frameworks and zero build tools.

---

## Features

- **Local Demo Auth (`#/auth`)**: Login, Registration, and Security-Question Password Reset using the Web Crypto API (`SHA-256` + random salt). Clearly labeled as local-demo-only isolation rather than production server authentication.
- **Dashboard (`#/dashboard`)**: Personalized greeting, live counts (Memories, Favorites, Diary Entries, Categories), auto-backup reminder banner, quick actions, recent memories, and latest uploads.
- **Add / Edit Memory Modal**: File upload, drag-and-drop, mobile camera capture (`capture="environment"`), live preview, canvas image compression (max `1920px` full + `480px` thumbnail), MIME/size validation, and inline validation on all fields (`title`, `description`, `date`, `time`, `location`, `mood`, `weather`, `category`, `tags`, `favorite`).
- **Gallery (`#/gallery`)**: Responsive CSS masonry grid, `IntersectionObserver` lazy loading and progressive batch rendering for smooth performance at 500+ memories, instant search, sort, filters (`category`, `mood`, `date range`, `favorites only`), and multi-select batch download.
- **Memory Viewer**: Full-resolution photo stage, zoom (`100%–300%`), Fullscreen API toggle, full metadata display, favorite toggle, edit, delete with confirmation, Web Share API with clipboard fallback, and download.
- **Timeline (`#/timeline`)**: Chronological grouping by Year and Month with animated timeline spine and scroll-triggered reveal animations.
- **Favorites (`#/favorites`)**: Dedicated grid to view, unfavorite, share, or delete cherished memories.
- **Diary (`#/diary`)**: Safe rich-text editor (`Bold`, `Italic`, `Underline`, `H3`, lists, quote), mood & emoji picker, live character counter (`10,000` max), inline validation, reader modal, search, and edit/delete.
- **Instant Search (`#/search`)**: Debounced search across memory titles, descriptions, categories, locations, tags, moods, and dates, plus diary entries with `All` / `Memories` / `Diary` scope tabs.
- **Statistics (`#/statistics`)**: Live KPIs (including Most Active Month) and four theme-adaptive **Chart.js** visualizations stored locally under `assets/vendor/chart.umd.min.js` for full offline support.
- **Profile (`#/profile`)**: Avatar upload/preview, editable name/email/bio, live counts, and dynamically unlocked journaling achievements.
- **Settings (`#/settings`)**: Dark (default), Light, and High-Contrast themes; 5 accent colors; Gallery grid density (`compact`, `comfortable`, `large`); English & Hindi (`हिन्दी`) live localization; auto-backup reminder interval; **Export All (JSON)**, **Export Diary (JSON)**, **Import Backup (JSON)**, **Clear Journal Data**, and **Reset App**.

---

## Architecture & Folder Tree

```text
capturing moments/
├── index.html                    # SPA entry with strict CSP & PWA manifest
├── manifest.webmanifest          # Web App Manifest
├── sw.js                         # Service Worker (offline shell + local Chart.js cache)
├── README.md
├── assets/
│   ├── brand/logo.svg
│   ├── icons/                    # favicon.svg, icon-192.png, icon-512.png
│   └── vendor/chart.umd.min.js   # Local Chart.js v4 bundle
├── css/
│   ├── tokens.css                # Dark, Light, High-Contrast, accents, grid density
│   ├── base.css                  # Reset, typography, focus-visible, reduced-motion
│   ├── layout.css                # Collapsible sidebar, topbar, mobile bottom nav
│   ├── components.css            # Glass cards, modals, toasts, dropzone, rich editor
│   ├── animations.css            # Transitions, hover/zoom/like pulse, scroll reveal
│   └── views.css                 # Masonry, timeline, diary, stats, auth/profile/settings
└── js/
    ├── app.js                    # SPA bootstrapper & Service Worker registration
    ├── core/                     # router.js, store.js, theme.js, i18n.js
    ├── db/                       # indexeddb.js (MomentCaptureDB v1), localstorage.js
    ├── services/                 # Backend-agnostic data layer (auth, memory, media, diary,
    │                             # profile, stats, settings, export, system)
    ├── components/               # sidebar, topbar, bottom-nav, modal, confirm-dialog,
    │                             # toast, memory-modal, memory-viewer, photo-card, rich-editor
    ├── views/                    # All 10 SPA views
    ├── utils/                    # sanitize.js, crypto.js, validate.js, date.js, dom.js
    └── future/                   # Documented interface stubs (no UI): AI suggestions,
                                  # face recognition, maps, voice notes, video, calendar, push
```

### Swapping to Firebase / Cloud Backends
All views and UI components communicate exclusively through `/js/services/`. Replacing IndexedDB/LocalStorage with Firebase Auth, Cloud Storage, or Firestore requires updating only the service implementations in `/js/services/` without modifying any views or components.

---

## Security, Privacy & Accessibility

- **Strict Content Security Policy**: Enforced in `index.html` (`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; object-src 'none'; base-uri 'self'; form-action 'self'`).
- **XSS Prevention**: Views construct elements via `document.createElement` / `textContent` (`js/utils/dom.js`). Rich-text diary content is sanitized with a strict `DOMParser` tag allowlist (`p`, `br`, `strong`, `em`, `u`, `ul`, `ol`, `li`, `blockquote`, `h3`) with zero attributes in `js/utils/sanitize.js`.
- **Upload & Import Validation**: Image uploads validate MIME type and file size; JSON imports validate schema version, structure, image Data URLs, and sanitize every imported field.
- **Storage Quota Handling**: IndexedDB `QuotaExceededError` is surfaced gracefully via `StorageQuotaError` and toast feedback.
- **Accessibility**: Full keyboard navigation, modal focus trapping (`trapFocus` + `Escape` close + focus restoration), ARIA labels and live regions, High-Contrast theme, and `@media (prefers-reduced-motion: reduce)`.

---

## Running Locally

Serve the root directory over any static HTTP server (ES modules and Service Workers require HTTP/HTTPS, not `file://`):

```bash
npx serve .
# or
python -m http.server 4173
```

Then open `http://localhost:4173` in a modern browser.
