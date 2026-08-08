-- Music Academy schema.
-- Run with: npm run db:setup

CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE IF NOT EXISTS managers (
  id            SERIAL PRIMARY KEY,
  email         CITEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name     TEXT NOT NULL,
  phone         TEXT,
  is_admin      BOOLEAN NOT NULL DEFAULT FALSE,
  theme_color   TEXT,            -- per-user dashboard accent color (hex); NULL = academy default
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_resets (
  id          SERIAL PRIMARY KEY,
  manager_id  INT REFERENCES managers(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS academy_settings (
  id              INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  name            TEXT NOT NULL,
  support_email   TEXT,
  support_phone   TEXT,
  primary_color   TEXT
);

CREATE TABLE IF NOT EXISTS courses (
  id               SERIAL PRIMARY KEY,
  name             TEXT NOT NULL,
  level            TEXT,
  instructor       TEXT,
  schedule_day     TEXT,
  schedule_time    TEXT,
  capacity         INT DEFAULT 20,
  -- Fee plan shown during registration: emi_count monthly installments.
  -- Uniform plans use emi_amount_cents for every installment. When emi_amounts
  -- (one cents value per installment) is set, it overrides with custom amounts.
  emi_count        INT DEFAULT 1,
  emi_amount_cents INT DEFAULT 0,
  emi_amounts      INTEGER[],
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS students (
  id                SERIAL PRIMARY KEY,
  full_name         TEXT NOT NULL,
  email             CITEXT,
  phone             TEXT,
  instrument        TEXT,
  date_of_birth     DATE,
  guardian_name     TEXT,
  registration_date TIMESTAMPTZ DEFAULT NOW(),
  status            TEXT DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS enrollments (
  id          SERIAL PRIMARY KEY,
  student_id  INT REFERENCES students(id) ON DELETE CASCADE,
  course_id   INT REFERENCES courses(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(student_id, course_id)
);

CREATE TABLE IF NOT EXISTS invoices (
  id             SERIAL PRIMARY KEY,
  invoice_number TEXT UNIQUE NOT NULL,
  student_id     INT REFERENCES students(id) ON DELETE CASCADE,
  course_id      INT REFERENCES courses(id) ON DELETE SET NULL,
  emi_number     INT,            -- which installment in the EMI schedule (1-based); NULL for ad-hoc invoices
  amount_cents   INT NOT NULL,
  status         TEXT DEFAULT 'pending',
  issued_at      TIMESTAMPTZ DEFAULT NOW(),
  due_date       DATE,
  paid_at        TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS notifications (
  id          SERIAL PRIMARY KEY,
  manager_id  INT REFERENCES managers(id) ON DELETE CASCADE,
  type        TEXT,
  title       TEXT NOT NULL,
  body        TEXT,
  priority    TEXT DEFAULT 'normal',
  read_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
