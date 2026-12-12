-- ============================================================
-- JDJS University School Repair System — MySQL Schema
-- ============================================================
-- Covers: user accounts (students / maintenance staff / admins),
-- campus locations, repair reports, assignments, task timeline,
-- completion reports, notifications, activity logs, and the
-- idempotency-key store used by the API routes.
-- ============================================================

CREATE DATABASE IF NOT EXISTS jdjs_repair_system
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE jdjs_repair_system;

-- ------------------------------------------------------------
-- Users & accounts
--   role: 'student' | 'staff' | 'admin'
--   account_status: 'Active' | 'Disabled' | 'Deactivated'
--   duty_status (staff only): 'Available' | 'On Assignment' | 'Off Duty'
-- ------------------------------------------------------------
CREATE TABLE users (
  id                VARCHAR(20)  NOT NULL PRIMARY KEY,          -- e.g. USR-001 / STF-001 / ADM-001
  university_id     VARCHAR(30)  NULL,                          -- e.g. JDJS-STF-1001
  name              VARCHAR(120) NOT NULL,
  initials          VARCHAR(10)  NOT NULL,
  email             VARCHAR(190) NOT NULL UNIQUE,
  password_hash     VARCHAR(255) NULL,                          -- NULL until first password set
  role              ENUM('student','staff','admin') NOT NULL,
  admin_role        ENUM('Super Admin','Operations Admin','Review Moderator') NULL,
  department        VARCHAR(120) NULL,
  specialty         VARCHAR(80)  NULL,                          -- staff specialty, e.g. 'HVAC & Climate'
  shift             VARCHAR(120) NULL,                          -- staff shift schedule
  phone             VARCHAR(40)  NULL,
  account_status    ENUM('Active','Disabled','Deactivated') NOT NULL DEFAULT 'Active',
  duty_status       ENUM('Available','On Assignment','Off Duty') NULL,
  avatar_url        VARCHAR(500) NULL,
  reports_submitted INT          NOT NULL DEFAULT 0,
  completed_repairs INT          NOT NULL DEFAULT 0,
  last_activity_at  DATETIME     NULL,
  -- notification preferences
  email_alerts      TINYINT(1)   NOT NULL DEFAULT 1,
  sms_alerts        TINYINT(1)   NOT NULL DEFAULT 0,
  push_alerts       TINYINT(1)   NOT NULL DEFAULT 1,
  overdue_alerts    TINYINT(1)   NOT NULL DEFAULT 1,
  assignment_alerts TINYINT(1)   NOT NULL DEFAULT 1,
  weekly_digest     TINYINT(1)   NOT NULL DEFAULT 0,
  created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- Campus locations (buildings / facilities)
-- ------------------------------------------------------------
CREATE TABLE campus_locations (
  id                   VARCHAR(20)  NOT NULL PRIMARY KEY,        -- e.g. LOC-001
  name                 VARCHAR(120) NOT NULL,
  subtitle             VARCHAR(160) NULL,
  status               ENUM('Active','Disabled') NOT NULL DEFAULT 'Active',
  floors               VARCHAR(120) NULL,
  notes_markdown       TEXT         NULL,
  created_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- Repair reports (the central entity — SR-xxxx / REP-xxxx ids)
-- ------------------------------------------------------------
CREATE TABLE repair_reports (
  id                       VARCHAR(20)  NOT NULL PRIMARY KEY,   -- e.g. SR-1048
  title                    VARCHAR(200) NOT NULL,
  location_id              VARCHAR(20)  NULL,
  location_text            VARCHAR(200) NULL,                   -- free-text fallback location
  building                 VARCHAR(120) NULL,
  floor                    VARCHAR(60)  NULL,
  room_number              VARCHAR(60)  NULL,
  specific_location_details TEXT        NULL,
  description_markdown     TEXT         NOT NULL,
  reporter_id              VARCHAR(20)  NOT NULL,
  reporter_name            VARCHAR(120) NOT NULL,               -- denormalized for display
  reporter_email           VARCHAR(190) NOT NULL,
  status                   ENUM('Pending','Approved','Assigned','In Progress','On Hold','Completed','Rejected')
                           NOT NULL DEFAULT 'Pending',
  priority                 ENUM('Low','Medium','High','Urgent') NOT NULL DEFAULT 'Medium',
  category                 VARCHAR(80)  NULL,                   -- e.g. 'HVAC & Climate'
  submitted_at             DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  target_completion_date   DATE         NULL,
  completed_at             DATETIME     NULL,
  rejected_at              DATETIME     NULL,
  rejection_reason         TEXT         NULL,
  archived                 TINYINT(1)   NOT NULL DEFAULT 0,
  admin_instructions       TEXT         NULL,
  on_hold_reason           TEXT         NULL,
  technician_notes_markdown TEXT        NULL,
  created_at               DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at               DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  CONSTRAINT fk_report_location
    FOREIGN KEY (location_id) REFERENCES campus_locations(id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_report_reporter
    FOREIGN KEY (reporter_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE INDEX idx_reports_status    ON repair_reports(status);
CREATE INDEX idx_reports_reporter  ON repair_reports(reporter_id);
CREATE INDEX idx_reports_location  ON repair_reports(location_id);
CREATE INDEX idx_reports_submitted ON repair_reports(submitted_at);

-- ------------------------------------------------------------
-- Attachments on a report (photos/files submitted with it)
-- ------------------------------------------------------------
CREATE TABLE report_attachments (
  id          INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  report_id   VARCHAR(20)  NOT NULL,
  file_name   VARCHAR(255) NOT NULL,
  file_url    VARCHAR(500) NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT fk_attach_report
    FOREIGN KEY (report_id) REFERENCES repair_reports(id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- Assignments: links a report to a staff member (supports
-- reassignment history — one active row per report enforced
-- in application logic)
-- ------------------------------------------------------------
CREATE TABLE report_assignments (
  id                      INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  report_id               VARCHAR(20)  NOT NULL,
  staff_id                VARCHAR(20)  NOT NULL,
  assigned_by             VARCHAR(20)  NULL,                      -- admin user id
  assigned_by_name        VARCHAR(120) NULL,                      -- denormalized display name
  assigned_at             DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expected_completion_date DATE        NULL,
  accepted_by_staff       TINYINT(1)   NOT NULL DEFAULT 0,
  cancelled               TINYINT(1)   NOT NULL DEFAULT 0,
  cancelled_at            DATETIME     NULL,

  CONSTRAINT fk_assign_report
    FOREIGN KEY (report_id) REFERENCES repair_reports(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_assign_staff
    FOREIGN KEY (staff_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE INDEX idx_assign_staff   ON report_assignments(staff_id);
CREATE INDEX idx_assign_report  ON report_assignments(report_id);
CREATE INDEX idx_assign_active  ON report_assignments(cancelled, accepted_by_staff);

-- ------------------------------------------------------------
-- Task updates / status timeline per report
-- ------------------------------------------------------------
CREATE TABLE task_updates (
  id           INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  report_id    VARCHAR(20)  NOT NULL,
  status       ENUM('Pending','Approved','Assigned','In Progress','On Hold','Completed','Rejected')
               NOT NULL,
  note         TEXT         NULL,
  updated_by   VARCHAR(120) NOT NULL,                             -- display name
  updated_by_id VARCHAR(20) NULL,                                 -- user id when known
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT fk_update_report
    FOREIGN KEY (report_id) REFERENCES repair_reports(id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE INDEX idx_updates_report ON task_updates(report_id);

-- ------------------------------------------------------------
-- Completion reports (one per report, filed by crew)
-- ------------------------------------------------------------
CREATE TABLE completion_reports (
  id                     INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  report_id              VARCHAR(20)  NOT NULL UNIQUE,
  work_performed         TEXT         NULL,
  completion_description TEXT         NULL,
  completion_date        DATE         NULL,
  additional_remarks     TEXT         NULL,
  materials_used         TEXT         NULL,
  equipment_used         TEXT         NULL,
  additional_attachments TEXT         NULL,                       -- JSON array of filenames/urls
  submitted_by           VARCHAR(120) NOT NULL,
  submitted_by_id        VARCHAR(20)  NULL,
  submitted_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  review_status          ENUM('Pending Review','Approved','Rejected')
                         NOT NULL DEFAULT 'Pending Review',
  rejection_reason       TEXT         NULL,
  reviewed_by            VARCHAR(120) NULL,
  reviewed_by_id         VARCHAR(20)  NULL,
  reviewed_at            DATETIME     NULL,

  CONSTRAINT fk_completion_report
    FOREIGN KEY (report_id) REFERENCES repair_reports(id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- After-completion photos attached to a completion report
-- ------------------------------------------------------------
CREATE TABLE completion_photos (
  id                   INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  completion_report_id INT          NOT NULL,
  file_name            VARCHAR(255) NOT NULL,
  file_url             VARCHAR(500) NULL,
  created_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT fk_photo_completion
    FOREIGN KEY (completion_report_id) REFERENCES completion_reports(id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- Notifications (per-recipient; type mirrors the app enums)
-- ------------------------------------------------------------
CREATE TABLE notifications (
  id          INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id     VARCHAR(20)  NULL,                                  -- NULL = broadcast/system
  report_id   VARCHAR(20)  NULL,
  title       VARCHAR(200) NOT NULL,
  message     TEXT         NOT NULL,
  type        VARCHAR(40)  NOT NULL,                             -- submitted|approved|rejected|assigned|status|overdue|completed|Assignment|Reassignment|Instruction|Deadline|Overdue|Completion Approved|Completion Rejected
  read        TINYINT(1)   NOT NULL DEFAULT 0,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT fk_notif_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_notif_report
    FOREIGN KEY (report_id) REFERENCES repair_reports(id)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE INDEX idx_notif_user ON notifications(user_id, read);
CREATE INDEX idx_notif_report ON notifications(report_id);

-- ------------------------------------------------------------
-- Admin activity log
-- ------------------------------------------------------------
CREATE TABLE activity_logs (
  id                  INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title               VARCHAR(200) NOT NULL,
  category            ENUM('Submitted','Assignment','Status update','Completed','System','Account')
                      NOT NULL,
  actor               VARCHAR(120) NOT NULL,
  user_id             VARCHAR(20)  NULL,
  user_name           VARCHAR(120) NULL,
  related_request_id  VARCHAR(20)  NULL,
  details_markdown    TEXT         NULL,
  idempotency_key     VARCHAR(120) NULL,
  created_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT fk_log_request
    FOREIGN KEY (related_request_id) REFERENCES repair_reports(id)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE INDEX idx_logs_created ON activity_logs(created_at);
CREATE INDEX idx_logs_category ON activity_logs(category);

-- ------------------------------------------------------------
-- Idempotency-key store (replaces the in-memory Maps in
-- app/api/auth/route.ts and app/api/reports/route.ts)
-- ------------------------------------------------------------
CREATE TABLE idempotency_keys (
  idempotency_key VARCHAR(120) NOT NULL PRIMARY KEY,
  fingerprint     VARCHAR(500) NOT NULL,                         -- hash/signature of the request payload
  http_status     SMALLINT     NOT NULL,
  response_body   JSON         NOT NULL,                         -- cached response to replay
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at      DATETIME     NOT NULL,

  INDEX idx_idem_expires (expires_at)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- Optional seed data: campus locations matching INITIAL_LOCATIONS
-- ------------------------------------------------------------
INSERT INTO campus_locations (id, name, subtitle, status, floors, notes_markdown) VALUES
('LOC-001', 'Main Building',    'Classrooms & Faculty Offices', 'Active',   '4 Floors (Rooms 101–415)',
 'Primary academic building housing lecture rooms, administrative offices, and computer labs.'),
('LOC-002', 'Science Building', 'Laboratories & Classrooms',     'Active',   '3 Floors (Labs A–F)',
 'Specialized chemistry, physics, and biology laboratories.'),
('LOC-003', 'Library',          'Reading Areas & Archives',      'Active',   '3 Floors & Study Commons',
 'Quiet study zones, digital research terminals, and archive storage.'),
('LOC-004', 'Gymnasium',        'Court & Equipment Rooms',       'Active',   'Main Arena & Locker Rooms',
 'Indoor sports complex, bleachers, scoreboard electronics, and shower plumbing.'),
('LOC-005', 'Cafeteria',        'Dining Hall & Kitchen',         'Active',   'Ground Floor & Terrace',
 'Main student dining area, commercial kitchen refrigeration, and seating fixtures.'),
('LOC-006', 'Old Annex',        'Rooms 1–12',                    'Disabled', '2 Floors (Under Renovation)',
 'Temporarily closed for structural retrofitting during Academic Year 2026–2027.');
