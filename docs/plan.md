# Music Academy Student Registry — Implementation Plan

> Authoritative copy lives at `~/.claude/plans/so-i-have-designed-whimsical-canyon.md`.
> This is a checked-in mirror for the repo.

## Goal

Convert 11 static HTML screens in `stitch_music_academy_student_registry/` into a working fullstack app:

- **Frontend** — vanilla HTML/CSS/JS, no build step. Each design becomes a real page wired with `fetch` calls.
- **Backend** — Express.js + PostgreSQL, JWT in HTTP-only cookies.
- **Email** — Nodemailer + SMTP for forgot-password.

## Architecture

```
music_academy/
├── stitch_music_academy_student_registry/   # original designs (untouched)
├── frontend/                                 # vanilla HTML/CSS/JS
│   ├── index.html                            # landing page
│   ├── pages/*.html                          # per-screen pages
│   └── assets/{css,js}/                      # shared + page-scoped scripts
├── backend/
│   ├── src/{server,db,config}.js
│   ├── src/middleware/{auth,error}.js
│   ├── src/routes/*.js                       # auth, students, courses, invoices, notifications, settings
│   ├── src/services/mailer.js
│   └── db/{schema,seed,reset}.sql
└── docs/                                     # this folder
```

## Key Decisions

| Area | Decision |
|---|---|
| Auth | JWT in HTTP-only cookies (`sameSite=lax`) |
| Forgot password | Nodemailer + SMTP, token hashed in DB with 1-hour expiry |
| DB setup | Local Postgres, plain SQL migration files (no ORM) |
| Frontend serving | Backend serves `frontend/` via `express.static` — same origin, no CORS |
| Student Portal | Tile becomes "Coming soon" — out of scope |

## Page Map

| Design folder | Frontend file |
|---|---|
| `academy_home_utility_focused_layout` | `frontend/index.html` |
| `modern_academy_manager_login` | `frontend/pages/login.html` |
| `modern_forgot_password_academy_manager` | `frontend/pages/forgot-password.html` |
| `student_registration_earth_timber` | `frontend/pages/register.html` |
| `registration_confirmation_earth_timber` | `frontend/pages/register-success.html` |
| `academy_dashboard_with_notifications` | `frontend/pages/dashboard.html` |
| `course_management_edit` | `frontend/pages/courses.html` |
| `invoice_management_generation` | `frontend/pages/invoices.html` |
| `notifications_center` | `frontend/pages/notifications.html` |
| `academy_settings` | `frontend/pages/settings.html` |
| — (new) | `frontend/pages/reset-password.html` |

## API Surface

See `docs/api.md` for full request/response contracts.

| Method | Path | Auth |
|---|---|---|
| POST | `/api/auth/login` | public |
| POST | `/api/auth/logout` | any |
| GET  | `/api/auth/me` | required |
| POST | `/api/auth/forgot-password` | public |
| POST | `/api/auth/reset-password` | public |
| POST | `/api/students/register` | public |
| GET/PATCH | `/api/students[/:id]` | required |
| GET/POST/PATCH/DELETE | `/api/courses[/:id]` | required |
| GET/POST/PATCH | `/api/invoices[/:id]` | required |
| GET/PATCH | `/api/notifications[/:id/read]` | required |
| GET/PATCH | `/api/settings` | required |

## Verification

- `npm run db:setup` builds the schema and seeds 1 manager (`admin@academy.test` / `password123`), 3 courses, 5 students with mixed invoice statuses.
- `npm run dev` starts the server on port 3000.
- Browser walkthrough: landing → login → dashboard table populated → sidebar navigation → register a new student via public form → forgot-password email arrives in Mailtrap → reset password → log in with new password.

## Out of Scope

- Student-facing portal
- Payment processing
- Tailwind build pipeline (CDN is fine)
- Automated tests / TypeScript
