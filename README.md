# Music Academy Student Registry

Fullstack web app built from a set of designed HTML screens. Manages students, courses, invoices, and notifications for a music academy admin.

- **Backend** — Express.js + PostgreSQL with JWT auth in HTTP-only cookies. See [`backend/README.md`](backend/README.md).
- **Frontend** — Vanilla HTML/CSS/JS, no build step. See [`frontend/README.md`](frontend/README.md).
- **Docs** — Plan, schema notes, API reference, changelog. See [`docs/`](docs/).

## Quick start

```bash
cd backend
npm install
cp .env.example .env       # then fill in DATABASE_URL, JWT_SECRET (optional: SMTP_*)
createdb music_academy
npm run db:setup
npm run dev
```

Open <http://localhost:3000> and log in with the seeded credentials:

```
admin@academy.test / password123
```

## Layout

```
music_academy/
├── stitch_music_academy_student_registry/   # original designs (untouched)
├── backend/                                  # Express + PG API and static server
├── frontend/                                 # rewired pages + per-page JS
└── docs/                                     # plan, changelog, api & schema docs
```

## What's in scope

- Manager auth (login, logout, JWT cookie, forgot/reset password via email)
- Public student self-registration wizard
- Admin dashboard: students table, stats, recent activity
- Courses CRUD (publicly readable for registration; admin can add/edit/delete)
- Invoice generation, listing, mark-as-paid
- Notifications feed with filter chips
- Academy + manager profile settings

## What's out of scope

- Student-facing portal (landing-page tile is "Coming soon")
- Real payments / Stripe
- Tailwind build pipeline (CDN is fine for now)
- Automated tests
