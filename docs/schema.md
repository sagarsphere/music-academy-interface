# Database Schema

PostgreSQL 14+. Schema lives in `backend/db/schema.sql`.

## Tables

### `managers`
Academy administrators with login credentials. Rows are created by the seed,
the `npm run create-admin` CLI, or `POST /api/auth/managers` (Settings → Team).

| Column | Type | Notes |
|---|---|---|
| id | SERIAL PK | |
| email | CITEXT UNIQUE | Case-insensitive |
| password_hash | TEXT | bcrypt hash |
| full_name | TEXT | |
| phone | TEXT | nullable |
| created_at | TIMESTAMPTZ | default NOW() |

### `password_resets`
One-time tokens for the forgot-password flow.

| Column | Type | Notes |
|---|---|---|
| id | SERIAL PK | |
| manager_id | INT FK → managers | CASCADE on delete |
| token_hash | TEXT | sha256 of the plain token |
| expires_at | TIMESTAMPTZ | 1 hour after creation |
| used_at | TIMESTAMPTZ | nullable; non-null means consumed |

### `academy_settings`
Singleton row (id always = 1). Holds branding and contact info.

### `courses`
Curriculum offerings with instructor/schedule metadata. `schedule_day` is a TEXT
column holding a comma-separated list of weekday names (e.g. `Monday,Wednesday`);
the API validates each token against `Monday`–`Sunday`.

### `students`
Registered students. Status is one of `active|inactive|graduated`.

### `enrollments`
Many-to-many: students × courses. Unique on `(student_id, course_id)`.

### `invoices`
Billing records. Status is one of `pending|paid|overdue`.

### `notifications`
Per-manager feed entries (payment / enrollment / system).

## Relationships

- `students` 1—∞ `enrollments` ∞—1 `courses`
- `students` 1—∞ `invoices`
- `managers` 1—∞ `notifications`
- `managers` 1—∞ `password_resets`

## Conventions

- All money stored as integer cents (`amount_cents`).
- All timestamps are `TIMESTAMPTZ` with `DEFAULT NOW()` on creation columns.
- `CITEXT` extension required for case-insensitive emails — `schema.sql` enables it.
