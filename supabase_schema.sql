-- ==============================================================================
-- REPAIRNOTE DATABASE SCHEMA (Prefixed with repairnote_ for shared DB safety)
-- Run this script in your Supabase SQL Editor
-- ==============================================================================

-- 1. Master Accessories Table
CREATE TABLE IF NOT EXISTS repairnote_accessories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Seed common accessories
INSERT INTO repairnote_accessories (name) VALUES
  ('Power Adapter'),
  ('Power Cord (AC)'),
  ('USB Cable'),
  ('Serial / RS232 Cable'),
  ('Label Roll Holder / Spindle'),
  ('Ribbon Spindle'),
  ('Battery Pack'),
  ('Carrying Case / Box')
ON CONFLICT (name) DO NOTHING;

-- 2. Main Repair Jobs Table
CREATE TABLE IF NOT EXISTS repairnote_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_code SERIAL,
  device_type TEXT NOT NULL,
  brand_model TEXT NOT NULL,
  serial_no TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  reported_issue TEXT NOT NULL,
  company_notes TEXT,
  submitted_by TEXT NOT NULL,
  
  -- Statuses: 'pending', 'accepted', 'received_by_tech', 'repair_done', 'returned_closed'
  status TEXT NOT NULL DEFAULT 'pending',
  
  -- JSONB array: [{"name": "Power Adapter", "sent": true, "tech_received": false, "company_returned": false}]
  accessories JSONB DEFAULT '[]'::jsonb,
  
  estimated_return_date DATE,
  repair_cost NUMERIC(10, 2) DEFAULT 0,
  tech_notes TEXT,
  has_missing_return_items BOOLEAN DEFAULT false,
  
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Audit Trail / History Table (Visible to all users)
CREATE TABLE IF NOT EXISTS repairnote_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID REFERENCES repairnote_jobs(id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for fast pagination & search
CREATE INDEX IF NOT EXISTS idx_repairnote_jobs_status ON repairnote_jobs(status);
CREATE INDEX IF NOT EXISTS idx_repairnote_jobs_created ON repairnote_jobs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_repairnote_history_job ON repairnote_history(job_id, created_at ASC);

-- Trigger to auto-update updated_at
CREATE OR REPLACE FUNCTION update_repairnote_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_repairnote_jobs_updated ON repairnote_jobs;
CREATE TRIGGER trg_repairnote_jobs_updated
BEFORE UPDATE ON repairnote_jobs
FOR EACH ROW EXECUTE FUNCTION update_repairnote_timestamp();

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ==============================================================================
ALTER TABLE repairnote_accessories ENABLE ROW LEVEL SECURITY;
ALTER TABLE repairnote_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE repairnote_history ENABLE ROW LEVEL SECURITY;

-- Master Accessories: Full CRUD
DROP POLICY IF EXISTS "Allow read accessories" ON repairnote_accessories;
DROP POLICY IF EXISTS "Allow insert accessories" ON repairnote_accessories;
DROP POLICY IF EXISTS "Allow update accessories" ON repairnote_accessories;
DROP POLICY IF EXISTS "Allow delete accessories" ON repairnote_accessories;
CREATE POLICY "Allow read accessories" ON repairnote_accessories FOR SELECT USING (true);
CREATE POLICY "Allow insert accessories" ON repairnote_accessories FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow update accessories" ON repairnote_accessories FOR UPDATE USING (true);
CREATE POLICY "Allow delete accessories" ON repairnote_accessories FOR DELETE USING (true);

-- Repair Jobs: Full CRUD (Protected in UI with password confirmation)
DROP POLICY IF EXISTS "Allow read jobs" ON repairnote_jobs;
DROP POLICY IF EXISTS "Allow insert jobs" ON repairnote_jobs;
DROP POLICY IF EXISTS "Allow update jobs" ON repairnote_jobs;
DROP POLICY IF EXISTS "Allow delete jobs" ON repairnote_jobs;
CREATE POLICY "Allow read jobs" ON repairnote_jobs FOR SELECT USING (true);
CREATE POLICY "Allow insert jobs" ON repairnote_jobs FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow update jobs" ON repairnote_jobs FOR UPDATE USING (true);
CREATE POLICY "Allow delete jobs" ON repairnote_jobs FOR DELETE USING (true);

-- History: Read/Insert/Delete
DROP POLICY IF EXISTS "Allow read history" ON repairnote_history;
DROP POLICY IF EXISTS "Allow insert history" ON repairnote_history;
DROP POLICY IF EXISTS "Allow delete history" ON repairnote_history;
CREATE POLICY "Allow read history" ON repairnote_history FOR SELECT USING (true);
CREATE POLICY "Allow insert history" ON repairnote_history FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow delete history" ON repairnote_history FOR DELETE USING (true);
