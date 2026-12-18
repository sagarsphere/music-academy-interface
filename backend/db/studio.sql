-- Studio (recording / production / post-production) client billing.
-- Kept separate from the academy's students/invoices tables.
--
-- Idempotent: safe to run on a live DB (npm run db:migrate-studio) and also
-- run as part of npm run db:setup.

CREATE EXTENSION IF NOT EXISTS citext;

-- Singleton row: studio business details + bank/payment details printed at the
-- bottom of every client invoice. Only administrators may edit it (enforced in
-- the API, see src/routes/studio.js).
CREATE TABLE IF NOT EXISTS studio_settings (
  id                  INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  business_name       TEXT NOT NULL DEFAULT 'Seven Stones Studio',
  address             TEXT,
  email               TEXT,
  phone               TEXT,
  gstin               TEXT,
  pan                 TEXT,
  account_holder      TEXT,
  bank_name           TEXT,
  account_number      TEXT,
  ifsc_code           TEXT,
  branch              TEXT,
  account_type        TEXT,
  upi_id              TEXT,
  default_tax_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
  default_due_days    INT NOT NULL DEFAULT 7,
  default_terms       TEXT,
  updated_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_by          INT REFERENCES managers(id) ON DELETE SET NULL
);

INSERT INTO studio_settings (id, default_terms)
VALUES (1, E'Payment is due by the due date shown above.\nFinal masters / project files are released on full payment.\nPlease quote the invoice number with your payment.')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS studio_clients (
  id            SERIAL PRIMARY KEY,
  full_name     TEXT NOT NULL,
  organisation  TEXT,
  email         CITEXT,
  phone         TEXT,
  address       TEXT,
  gstin         TEXT,
  notes         TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS studio_invoices (
  id                  SERIAL PRIMARY KEY,
  invoice_number      TEXT UNIQUE NOT NULL,          -- e.g. SSS/26-27/001 (Indian financial year series)
  client_id           INT REFERENCES studio_clients(id) ON DELETE SET NULL,
  -- Snapshot of the client as billed, so the invoice stays accurate even if
  -- the client record is later edited or deleted.
  client_name         TEXT NOT NULL,
  client_organisation TEXT,
  client_email        TEXT,
  client_phone        TEXT,
  client_address      TEXT,
  client_gstin        TEXT,
  project_title       TEXT,
  session_dates       TEXT,                           -- free text, e.g. "12–14 Dec 2026"
  services            TEXT[] NOT NULL DEFAULT '{}',   -- services ticked in the editor
  line_items          JSONB NOT NULL DEFAULT '[]',    -- [{service, description, qty, unit, rate_cents, amount_cents}]
  subtotal_cents      INT NOT NULL DEFAULT 0,
  discount_cents      INT NOT NULL DEFAULT 0,
  tax_percent         NUMERIC(5,2) NOT NULL DEFAULT 0,
  tax_cents           INT NOT NULL DEFAULT 0,
  total_cents         INT NOT NULL DEFAULT 0,
  amount_paid_cents   INT NOT NULL DEFAULT 0,         -- advance + payments received so far
  -- Stored status. 'overdue' and 'partial' are derived at read time.
  status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'paid', 'cancelled')),
  issue_date          DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date            DATE,
  notes               TEXT,
  terms               TEXT,
  sent_at             TIMESTAMPTZ,
  paid_at             TIMESTAMPTZ,
  created_by          INT REFERENCES managers(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS studio_invoices_client_idx ON studio_invoices (client_id);
