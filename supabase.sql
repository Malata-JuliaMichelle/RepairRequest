-- ============================================================
-- JDJS University School Repair System — PostgreSQL / Supabase
-- ============================================================
-- Run this in the Supabase SQL Editor (Dashboard → SQL Editor).
-- It creates all tables in the default `public` schema.
--
-- NOTE: Supabase exposes tables through its API. For production
-- use, enable Row Level Security (see the RLS section at the
-- bottom). For local/classroom use it works as-is.
-- ============================================================

-- ------------------------------------------------------------
-- Users & accounts
--   role: 'student' | 'staff' | 'admin'
--   account_status: 'Active' | 'Disabled' | 'Deactivated'
--   duty_status (staff only): 'Available' | 'On Assignment' | 'Off Duty'
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id                VARCHAR(20)  PRIMARY KEY,                  -- e.g. USR-001 / STF-001 / ADM-001
  university_id     VARCHAR(30),
  name              VARCHAR(120) NOT NULL,
  initials          VARCHAR(10)  NOT NULL,
  email             VARCHAR(190) NOT NULL UNIQUE,
  date_of_birth     DATE,
  password_hash     VARCHAR(255),                              -- NULL until first password set
  role              VARCHAR(20)  NOT NULL CHECK (role IN ('student','staff','admin')),
  admin_role        VARCHAR(40)  CHECK (admin_role IN ('Super Admin','Operations Admin','Review Moderator')),
  department        VARCHAR(120),
  specialty         VARCHAR(80),                               -- staff specialty, e.g. 'HVAC & Climate'
  shift             VARCHAR(120),                              -- staff shift schedule
  phone             VARCHAR(40),
  account_status    VARCHAR(20)  NOT NULL DEFAULT 'Active'
                    CHECK (account_status IN ('Active','Disabled','Deactivated')),
  duty_status       VARCHAR(20)  CHECK (duty_status IN ('Available','On Assignment','Off Duty')),
  avatar_url        VARCHAR(500),
  reports_submitted INT          NOT NULL DEFAULT 0,
  completed_repairs INT          NOT NULL DEFAULT 0,
  last_activity_at  TIMESTAMPTZ,
  -- notification preferences
  email_alerts      BOOLEAN      NOT NULL DEFAULT TRUE,
  sms_alerts        BOOLEAN      NOT NULL DEFAULT FALSE,
  push_alerts       BOOLEAN      NOT NULL DEFAULT TRUE,
  overdue_alerts    BOOLEAN      NOT NULL DEFAULT TRUE,
  assignment_alerts BOOLEAN      NOT NULL DEFAULT TRUE,
  weekly_digest     BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- Campus locations (buildings / facilities)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.campus_locations (
  id                   VARCHAR(20)  PRIMARY KEY,               -- e.g. LOC-001
  name                 VARCHAR(120) NOT NULL,
  subtitle             VARCHAR(160),
  status               VARCHAR(20)  NOT NULL DEFAULT 'Active'
                       CHECK (status IN ('Active','Disabled')),
  floors               VARCHAR(120),
  notes_markdown       TEXT,
  created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- Repair reports (the central entity — SR-xxxx / REP-xxxx ids)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.repair_reports (
  id                        VARCHAR(20)  PRIMARY KEY,          -- e.g. SR-1048
  title                     VARCHAR(200) NOT NULL,
  location_id               VARCHAR(20)  REFERENCES public.campus_locations(id)
                            ON UPDATE CASCADE ON DELETE SET NULL,
  location_text             VARCHAR(200),                      -- free-text fallback location
  building                  VARCHAR(120),
  floor                     VARCHAR(60),
  room_number               VARCHAR(60),
  specific_location_details TEXT,
  description_markdown      TEXT         NOT NULL,
  reporter_id               VARCHAR(20)  NOT NULL
                            REFERENCES public.users(id)
                            ON UPDATE CASCADE ON DELETE RESTRICT,
  reporter_name             VARCHAR(120) NOT NULL,             -- denormalized for display
  reporter_email            VARCHAR(190) NOT NULL,
  status                    VARCHAR(20)  NOT NULL DEFAULT 'Pending'
                            CHECK (status IN ('Pending','Approved','Assigned','In Progress','On Hold','Completed','Rejected')),
  priority                  VARCHAR(20)  NOT NULL DEFAULT 'Medium'
                            CHECK (priority IN ('Low','Medium','High','Urgent')),
  category                  VARCHAR(80),                        -- e.g. 'HVAC & Climate'
  submitted_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  target_completion_date    DATE,
  completed_at              TIMESTAMPTZ,
  rejected_at               TIMESTAMPTZ,
  rejection_reason          TEXT,
  archived                  BOOLEAN      NOT NULL DEFAULT FALSE,
  admin_instructions        TEXT,
  on_hold_reason            TEXT,
  technician_notes_markdown TEXT,
  created_at                TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at                TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_status    ON public.repair_reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_reporter  ON public.repair_reports(reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_location  ON public.repair_reports(location_id);
CREATE INDEX IF NOT EXISTS idx_reports_submitted ON public.repair_reports(submitted_at);

-- ------------------------------------------------------------
-- Attachments on a report (photos/files submitted with it)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.report_attachments (
  id          INT          GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  report_id   VARCHAR(20)  NOT NULL
              REFERENCES public.repair_reports(id)
              ON UPDATE CASCADE ON DELETE CASCADE,
  file_name   VARCHAR(255) NOT NULL,
  file_url    VARCHAR(500),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- Assignments: links a report to a staff member (supports
-- reassignment history — one active row per report enforced
-- in application logic)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.report_assignments (
  id                       INT          GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  report_id                VARCHAR(20)  NOT NULL
                           REFERENCES public.repair_reports(id)
                           ON UPDATE CASCADE ON DELETE CASCADE,
  staff_id                 VARCHAR(20)  NOT NULL
                           REFERENCES public.users(id)
                           ON UPDATE CASCADE ON DELETE RESTRICT,
  assigned_by              VARCHAR(20),                          -- admin user id
  assigned_by_name         VARCHAR(120),                         -- denormalized display name
  assigned_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  expected_completion_date DATE,
  accepted_by_staff        BOOLEAN      NOT NULL DEFAULT FALSE,
  cancelled                BOOLEAN      NOT NULL DEFAULT FALSE,
  cancelled_at             TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_assign_staff  ON public.report_assignments(staff_id);
CREATE INDEX IF NOT EXISTS idx_assign_report ON public.report_assignments(report_id);
CREATE INDEX IF NOT EXISTS idx_assign_active ON public.report_assignments(cancelled, accepted_by_staff);

-- ------------------------------------------------------------
-- Task updates / status timeline per report
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.task_updates (
  id            INT          GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  report_id     VARCHAR(20)  NOT NULL
                REFERENCES public.repair_reports(id)
                ON UPDATE CASCADE ON DELETE CASCADE,
  status        VARCHAR(20)  NOT NULL
                CHECK (status IN ('Pending','Approved','Assigned','In Progress','On Hold','Completed','Rejected')),
  note          TEXT,
  updated_by    VARCHAR(120) NOT NULL,                           -- display name
  updated_by_id VARCHAR(20),                                     -- user id when known
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_updates_report ON public.task_updates(report_id);

-- ------------------------------------------------------------
-- Completion reports (one per report, filed by crew)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.completion_reports (
  id                     INT          GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  report_id              VARCHAR(20)  NOT NULL UNIQUE
                         REFERENCES public.repair_reports(id)
                         ON UPDATE CASCADE ON DELETE CASCADE,
  work_performed         TEXT,
  completion_description TEXT,
  completion_date        DATE,
  additional_remarks     TEXT,
  materials_used         TEXT,
  equipment_used         TEXT,
  additional_attachments JSONB,                                   -- JSON array of filenames/urls
  submitted_by           VARCHAR(120) NOT NULL,
  submitted_by_id        VARCHAR(20),
  submitted_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  review_status          VARCHAR(30)  NOT NULL DEFAULT 'Pending Review'
                         CHECK (review_status IN ('Pending Review','Approved','Rejected')),
  rejection_reason       TEXT,
  reviewed_by            VARCHAR(120),
  reviewed_by_id         VARCHAR(20),
  reviewed_at            TIMESTAMPTZ
);

-- ------------------------------------------------------------
-- After-completion photos attached to a completion report
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.completion_photos (
  id                   INT          GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  completion_report_id INT          NOT NULL
                       REFERENCES public.completion_reports(id)
                       ON UPDATE CASCADE ON DELETE CASCADE,
  file_name            VARCHAR(255) NOT NULL,
  file_url             VARCHAR(500),
  created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- Notifications (per-recipient)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id          INT          GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     VARCHAR(20)  REFERENCES public.users(id)
              ON UPDATE CASCADE ON DELETE CASCADE,               -- NULL = broadcast/system
  report_id   VARCHAR(20)  REFERENCES public.repair_reports(id)
              ON UPDATE CASCADE ON DELETE SET NULL,
  title       VARCHAR(200) NOT NULL,
  message     TEXT         NOT NULL,
  type        VARCHAR(40)  NOT NULL,                             -- submitted|approved|rejected|assigned|status|overdue|completed|Assignment|Reassignment|Instruction|Deadline|Overdue|Completion Approved|Completion Rejected
  read        BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notif_user   ON public.notifications(user_id, read);
CREATE INDEX IF NOT EXISTS idx_notif_report ON public.notifications(report_id);

-- ------------------------------------------------------------
-- Admin activity log
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id                 INT          GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title              VARCHAR(200) NOT NULL,
  category           VARCHAR(40)  NOT NULL
                     CHECK (category IN ('Submitted','Assignment','Status update','Completed','System','Account')),
  actor              VARCHAR(120) NOT NULL,
  user_id            VARCHAR(20),
  user_name          VARCHAR(120),
  related_request_id VARCHAR(20)  REFERENCES public.repair_reports(id)
                     ON UPDATE CASCADE ON DELETE SET NULL,
  details_markdown   TEXT,
  idempotency_key    VARCHAR(120),
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_logs_created  ON public.activity_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_logs_category ON public.activity_logs(category);

-- ------------------------------------------------------------
-- Idempotency-key store (replaces the in-memory Maps in
-- app/api/auth/route.ts and app/api/reports/route.ts)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.idempotency_keys (
  idempotency_key VARCHAR(120) PRIMARY KEY,
  fingerprint     VARCHAR(500) NOT NULL,                         -- hash/signature of the request payload
  http_status     SMALLINT     NOT NULL,
  response_body   JSONB        NOT NULL,                         -- cached response to replay
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  expires_at      TIMESTAMPTZ  NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_idem_expires ON public.idempotency_keys(expires_at);

-- ------------------------------------------------------------
-- updated_at auto-touch trigger (Postgres has no
-- ON UPDATE CURRENT_TIMESTAMP like MySQL)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_touch         ON public.users;
DROP TRIGGER IF EXISTS trg_reports_touch       ON public.repair_reports;

CREATE TRIGGER trg_users_touch
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TRIGGER trg_reports_touch
  BEFORE UPDATE ON public.repair_reports
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ------------------------------------------------------------
-- Seed data: campus locations matching INITIAL_LOCATIONS
-- ------------------------------------------------------------
INSERT INTO public.campus_locations (id, name, subtitle, status, floors, notes_markdown) VALUES
('LOC-001', 'AVR',              'Audio-Visual Room & Media Center', 'Active', '3 Floors · 9 Rooms',
 'Audio-visual presentation hall, projector systems, acoustic paneling, and sound mixer booths.'),
('LOC-002', 'Field',            'Campus Athletic Field & Grounds',  'Active', '3 Zones · 9 Areas',
 'Outdoor athletic field, track oval, floodlights, bleachers, and grounds drainage.'),
('LOC-003', 'Function Hall',    'University Events & Conferences',  'Active', '3 Floors · 9 Rooms',
 'Multi-purpose university hall for assemblies, seminars, and formal campus events.'),
('LOC-004', 'Dining Hall',      'Student & Faculty Dining',         'Active', '3 Floors · 9 Rooms',
 'Main campus dining hall, commercial kitchen refrigeration, plumbing, and seating fixtures.'),
('LOC-005', 'Dance Room',       'Performing Arts & Rehearsal Studio','Active', '3 Floors · 9 Rooms',
 'Sprung wood flooring, full-length mirrors, studio audio systems, and ventilation.'),
('LOC-006', 'Campus Gymnasium', 'Indoor Court & Sports Complex',    'Active', '3 Floors · 9 Rooms',
 'Indoor sports complex, bleachers, scoreboard electronics, court flooring, and shower plumbing.')
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------
-- OPTIONAL: Row Level Security
-- Supabase blocks anon/authenticated access to tables with RLS
-- enabled but no policies. Uncomment and adjust for your app.
-- For a classroom demo you can also leave RLS disabled and only
-- use the service_role key server-side.
-- ------------------------------------------------------------
-- ALTER TABLE public.users               ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.repair_reports      ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.report_assignments  ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.task_updates        ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.completion_reports  ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.completion_photos   ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.notifications       ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.activity_logs       ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.campus_locations    ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.report_attachments  ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE public.idempotency_keys    ENABLE ROW LEVEL SECURITY;
