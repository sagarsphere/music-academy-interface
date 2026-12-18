# Changelog

All notable changes to the Music Academy Student Registry project.

## 2026-12-18 — Studio Clients & invoicing

### Added
- **Studio** section in the sidebar (separate from Academy) with a new `studio.html` page:
  - **Invoices** tab: draft / edit / duplicate client invoices; download PDF; email to the client
    with an optional personal message; record part-payments or advances; mark sent / paid;
    cancel or restore; delete drafts. Statuses: Draft, Unpaid, Part paid, Overdue, Paid, Cancelled.
  - **Invoice editor**: client details (Name, Phone, Email, Organisation, Address, GSTIN) with an
    "Existing client" picker and duplicate-client detection by phone/name; project title, session
    dates, invoice/due dates; a **Services** multi-select dropdown (Recording, Editing, Music
    Production, Mixing, Film Editing/Mixing) where ticking a service adds a line item; custom lines;
    qty × unit × rate; discount, GST %, advance received, balance due and amount in words.
  - **Clients** tab: client directory with billed / outstanding totals and quick "Invoice" action.
  - **Payment Details** tab: bank account (holder, bank, A/C no., IFSC, branch, type, UPI),
    studio business details and invoice defaults. **Editable by admins only** (enforced by the API);
    other managers see it read-only.
- Client invoice PDF: studio header, From / Bill To / Project blocks, paginated line-item table,
  totals, amount in words, PAID/CANCELLED stamp, notes & terms, and the bank details box at the
  bottom of the last page.
- API: `/api/studio/settings`, `/api/studio/clients`, `/api/studio/invoices` (+ `/payments`, `/email`).
- DB: `studio_settings`, `studio_clients`, `studio_invoices` in `db/studio.sql`;
  `npm run db:migrate-studio` for existing databases.

## 2026-05-27 — Frontend flaw fixes

### Added
- Admin/manager creation: CLI script `npm run create-admin` plus `GET`/`POST /api/auth/managers`
  and a "Team & Managers" card in Settings for adding managers from the browser.
- Dashboard student status filter and data-driven pagination (auto-hides when everything fits one page).
- Invoice table search (invoice # / student) and status filter (client-side over the loaded set).

### Changed
- Currency switched from `$` to `₹` across money display (`fmtMoney`), invoice/course form labels, and seed text.
- Student registration now blocks "Next" until the current step's required fields are valid; DOB is entered as `dd/mm/yyyy` and converted to ISO before submit.
- Course schedule day is now chosen via Monday–Sunday checkboxes (stored as a comma list); backend validates weekday names.
- Unified the admin sidebar: a single canonical nav (the invoices design) is injected by `nav.js` on every logged-in page; removed the non-functional "Add New Record" button.
- Removed the redundant top navbar on the dashboard that overlapped the sidebar.
- Home page and login now detect an existing session and route signed-in managers straight to the dashboard.

### Fixed
- Protected pages no longer flash their content before redirecting: `auth.js` hides the page until the auth check resolves, and the duplicate guard in `nav.js` was removed.

## 2026-05-23 — Initial scaffolding

### Added
- Project structure: `frontend/`, `backend/`, `docs/`
- Plan document (`docs/plan.md`) describing architecture, page map, API surface, and verification steps
- Backend scaffolding: Express server with `express.static` for the frontend, PG pool, env config, JWT auth middleware, central error handler
- Database: `schema.sql`, `seed.sql`, `reset.sql` (managers, students, courses, enrollments, invoices, notifications, password_resets, academy_settings)
- API routes: auth, students, courses, invoices, notifications, settings
- Nodemailer service for password-reset emails
- Frontend pages cloned from `stitch_music_academy_student_registry/` and rewired with shared JS (`api.js`, `auth.js`, `nav.js`) + per-page scripts
- README files for both `backend/` and `frontend/`
