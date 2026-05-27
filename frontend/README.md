# Music Academy — Frontend

Vanilla HTML / CSS / JavaScript. **No build step.** Tailwind comes from the CDN, fonts from Google Fonts.

The frontend is served by the Express backend at [`http://localhost:3000`](http://localhost:3000), so there's nothing separate to install or run — start the backend (see [`../backend/README.md`](../backend/README.md)) and open that URL.

## Page map

| Page | Source design | URL |
|---|---|---|
| Landing | `stitch_music_academy_student_registry/academy_home_utility_focused_layout` | `/` |
| Manager login | `modern_academy_manager_login` | `/pages/login.html` |
| Forgot password | `modern_forgot_password_academy_manager` | `/pages/forgot-password.html` |
| Reset password | _(new — built to match the design system)_ | `/pages/reset-password.html` |
| Student registration | `student_registration_earth_timber` | `/pages/register.html` |
| Registration success | `registration_confirmation_earth_timber` | `/pages/register-success.html` |
| Dashboard / Students | `academy_dashboard_with_notifications` | `/pages/dashboard.html` |
| Courses | `course_management_edit` | `/pages/courses.html` |
| Invoices | `invoice_management_generation` | `/pages/invoices.html` |
| Notifications | `notifications_center` | `/pages/notifications.html` |
| Settings | `academy_settings` | `/pages/settings.html` |

## Project layout

```
frontend/
├── index.html                       landing page
├── pages/*.html                     per-screen pages (designs rewired to use the API)
└── assets/
    ├── css/                         (empty — Tailwind via CDN, page styles inline)
    └── js/
        ├── api.js                   fetch wrapper, formatting helpers
        ├── auth.js                  login/logout/me + auto-redirect
        ├── nav.js                   sidebar guard + active-link highlighting
        └── pages/                   one script per page
            ├── login.js
            ├── forgot-password.js
            ├── reset-password.js
            ├── register.js          multi-step student registration wizard
            ├── dashboard.js
            ├── courses.js
            ├── invoices.js
            ├── notifications.js
            └── settings.js
```

## Conventions

- **Same origin** — frontend and API share `http://localhost:3000`, so `fetch('/api/...')` works without CORS.
- **Auth guard** — admin pages load `auth.js` with the `data-guard` attribute. It hides the page until `GET /api/auth/me` resolves, then reveals it (or redirects to `login.html` on 401 with no flash of protected content).
- **Sidebar nav** — `nav.js` injects one canonical sidebar into `<div id="app-sidebar"></div>` and highlights the active link via the `href`. Pages no longer hand-write their own sidebar markup.
- **Log out** — any element with `data-logout` triggers `auth.logout()`.
- **Currency** — money is rendered with `₹` via `fmtMoney` in `api.js`.
- **Dates** — the registration DOB field uses `dd/mm/yyyy` and is converted to ISO before submit.

## Running standalone (optional)

If you want to serve the frontend separately (e.g. with live-reload while the API runs on a different port), use any static server and point `api.js`'s base URL at the backend — but you'll also need to enable CORS in `backend/src/server.js`. The default same-origin setup is simpler.

## Adding a new page

1. Copy / create the HTML under `frontend/pages/`.
2. Add `<div id="app-sidebar"></div>` where the sidebar should render, and (if you want it
   in the nav) add the page to the `LINKS` array in `nav.js`.
3. Drop these scripts at the bottom of the new page (the order matters; `data-guard` enables the auth guard):
   ```html
   <script src="../assets/js/api.js"></script>
   <script src="../assets/js/auth.js" data-guard></script>
   <script src="../assets/js/nav.js"></script>
   <script src="../assets/js/pages/<new-page>.js"></script>
   ```
4. Write `assets/js/pages/<new-page>.js` and load data with `api.get('/...')`.
