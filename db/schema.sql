-- City 311 Islands: Citizen complaints schema (Lakebase Postgres on Neon)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SEQUENCE IF NOT EXISTS complaint_ref_2026_seq START WITH 1 INCREMENT BY 1;

CREATE OR REPLACE FUNCTION next_complaint_ref(p_year integer DEFAULT EXTRACT(YEAR FROM now())::integer)
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  seq_name text := format('complaint_ref_%s_seq', p_year);
  seq_val bigint;
BEGIN
  IF to_regclass(seq_name) IS NULL THEN
    EXECUTE format('CREATE SEQUENCE IF NOT EXISTS %I START WITH 1 INCREMENT BY 1', seq_name);
  END IF;
  EXECUTE format('SELECT nextval(%L)', seq_name) INTO seq_val;
  RETURN format('C-%s-%s', p_year, lpad(seq_val::text, GREATEST(4, length(seq_val::text)), '0'));
END;
$$;

CREATE TABLE IF NOT EXISTS complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref text UNIQUE NOT NULL DEFAULT next_complaint_ref(),
  pin_hash text NOT NULL,
  complaint_type text NOT NULL,
  agency text NOT NULL,
  borough text NOT NULL,
  location_text text,
  description text CHECK (description IS NULL OR char_length(description) <= 500),
  occurred_at timestamptz,
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'with_department', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  contact_name text,
  contact text,
  anonymous boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS complaint_events (
  id bigserial PRIMARY KEY,
  complaint_id uuid NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('received', 'with_department', 'closed')),
  note text,
  at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_complaints_borough_created_at
  ON complaints (borough, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaints_status
  ON complaints (status);

CREATE INDEX IF NOT EXISTS idx_complaint_events_complaint_id_at
  ON complaint_events (complaint_id, at ASC);
