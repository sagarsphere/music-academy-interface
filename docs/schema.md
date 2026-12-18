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

## Studio tables

Defined in `backend/db/studio.sql` (applied by `npm run db:setup`, or `npm run db:migrate-studio`
on an existing database). Kept separate from the academy tables.

### `studio_settings`
Singleton (`id = 1`). Studio business details (`business_name`, `address`, `email`, `phone`,
`gstin`, `pan`), **bank / payment details printed at the bottom of every client invoice**
(`account_holder`, `bank_name`, `account_number`, `ifsc_code`, `branch`, `account_type`, `upi_id`),
and invoice defaults (`default_tax_percent`, `default_due_days`, `default_terms`). Only admins can
update it (enforced by the API). `updated_by` → `managers`.

### `studio_clients`
| Column | Type | Notes |
|---|---|---|
| id | SERIAL PK | |
| full_name | TEXT | required |
| organisation | TEXT | label / production house |
| email | CITEXT | used to email invoices |
| phone | TEXT | required |
| address, gstin, notes | TEXT | notes are internal, never printed |

### `studio_invoices`
| Column | Type | Notes |
|---|---|---|
| invoice_number | TEXT UNIQUE | `SSS/<FY>/<seq>`, e.g. `SSS/26-27/001` |
| client_id | INT FK → studio_clients | `ON DELETE SET NULL` |
| client_* | TEXT | snapshot of the client as billed |
| project_title, session_dates | TEXT | |
| services | TEXT[] | services ticked in the editor |
| line_items | JSONB | `[{service, description, qty, unit, rate_cents, amount_cents}]` |
| subtotal_cents, discount_cents, tax_cents, total_cents | INT | computed server-side |
| tax_percent | NUMERIC(5,2) | GST % |
| amount_paid_cents | INT | advance + payments received |
| status | TEXT | `draft|sent|paid|cancelled`; `partial`/`overdue` are derived on read |
| issue_date, due_date | DATE | |
| notes, terms | TEXT | printed on the invoice |
| sent_at, paid_at | TIMESTAMPTZ | |
| created_by | INT FK → managers | |
