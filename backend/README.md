# Music Academy — Backend

Express.js + PostgreSQL API and static-file server for the Music Academy Student Registry.

## Prerequisites

- **Node.js** 18 or newer
- **PostgreSQL** 14 or newer (running locally)
- An SMTP account for password-reset emails (optional — [Mailtrap](https://mailtrap.io/) is recommended for dev)

## First-time setup

```bash
# 1. Install deps
cd backend
npm install

# 2. Configure env
cp .env.example .env
#   Then open .env and fill in DATABASE_URL, JWT_SECRET, and SMTP_* values

# 3. Create the database (Postgres must be running)
createdb music_academy
#   On Windows, you may also use:
#     psql -U postgres -c "CREATE DATABASE music_academy;"

# 4. Apply schema and seed demo data
npm run db:setup
```

The seed creates:

- **Manager**: `admin@academy.test` / `password123`
- **Academy settings**: "Virtuoso Music Academy"
- 3 courses, 5 students, 5 invoices (mix of paid / pending / overdue), 4 notifications

## Running the server

```bash
npm run dev    # nodemon, auto-reload
# or
npm start
```

The server starts at `http://localhost:3000`. Visiting the root URL serves the static frontend; API endpoints live under `/api/*`.

## Useful scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Run with nodemon |
| `npm start` | Run once |
| `npm run db:setup` | Apply schema (academy + studio) + seed |
| `npm run db:reset` | Drop tables + re-apply schema + seed |
| `npm run db:migrate-studio` | Add the Studio Clients tables to an existing database (safe to re-run) |
| `npm run create-admin -- <email> "<Full Name>" [phone]` | Create a manager account (prompts for a password) |

### Creating manager accounts

Beyond the seeded `admin@academy.test`, you can add managers two ways:

- **CLI** — `npm run create-admin -- new@academy.test "New Admin"`; you'll be prompted for a password (min 8 chars).
- **In-app** — sign in, go to **Settings → Team & Managers**, and use the *Add Manager* form (calls `POST /api/auth/managers`).

## SMTP for password resets

`POST /api/auth/forgot-password` emails a one-hour-expiring link to the manager. To make this work locally, sign up at Mailtrap (or another SMTP provider) and put credentials in `.env`:

```
SMTP_HOST=smtp.mailtrap.io
SMTP_PORT=587
SMTP_USER=<your mailtrap user>
SMTP_PASS=<your mailtrap pass>
SMTP_FROM="Music Academy <no-reply@academy.test>"
FRONTEND_URL=http://localhost:3000
```

If you don't configure SMTP, the server logs the reset link to the console instead of sending an email.

## API reference

Full endpoint contracts live in [`docs/api.md`](../docs/api.md).

Quick smoke-test:

```bash
# Login
curl -i -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@academy.test","password":"password123"}'

# Use the Set-Cookie value:
curl http://localhost:3000/api/students --cookie "token=<jwt>"
```

## Project layout

```
backend/
├── src/
│   ├── server.js              entry point
│   ├── config.js              env loading + validation
│   ├── db.js                  pg Pool wrapper
│   ├── middleware/
│   │   ├── auth.js            JWT-cookie verification
│   │   └── error.js           central error handler
│   ├── routes/
│   │   ├── auth.js
│   │   ├── students.js
│   │   ├── courses.js
│   │   ├── invoices.js
│   │   ├── notifications.js
│   │   └── settings.js
│   └── services/
│       └── mailer.js          nodemailer transport
├── db/
│   ├── schema.sql             CREATE TABLE statements
│   ├── seed.js                demo data + bcrypt'd manager
│   └── reset.sql              DROP TABLE statements
└── scripts/
    ├── run-sql.js             cross-platform .sql runner
    └── create-admin.js        CLI to create a manager account
```

## Architectural notes

- **Auth**: JWT in an HTTP-only cookie (`sameSite=lax`). Frontend `fetch` calls use `credentials: 'include'`.
- **No CORS**: the backend serves the frontend via `express.static`, so API and pages share the same origin.
- **No ORM**: SQL goes through `pg.Pool.query`. Schema lives in `db/schema.sql`; the seed is JS so it can bcrypt the manager's password.
- **Money** is stored as integer cents (`amount_cents`).
