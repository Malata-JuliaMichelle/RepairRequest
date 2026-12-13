-- ============================================================
-- JDJS University School Repair System — Supabase Seed Data
-- ============================================================
-- Run AFTER supabase.sql (tables + campus_locations must exist).
-- Paste into Supabase SQL Editor. Safe to re-run? NO — this file
-- uses plain INSERTs; truncate tables first if re-seeding:
--   TRUNCATE notifications, activity_logs, completion_photos,
--     completion_reports, task_updates, report_assignments,
--     report_attachments, repair_reports, users
--   RESTART IDENTITY CASCADE;
-- ============================================================

-- ------------------------------------------------------------
-- USERS
-- admins
-- ------------------------------------------------------------
INSERT INTO public.users
  (id, university_id, name, initials, email, role, admin_role, department, account_status, created_at)
VALUES
('ADM-001', 'JDJS-ADM-0001', 'Maria Lopez',     'ML', 'maria.lopez@jdjs.edu',     'admin', 'Super Admin',        'Campus Operations',        'Active', '2025-01-01'),
('ADM-002', 'JDJS-ADM-0002', 'Roberto Navarro', 'RN', 'roberto.navarro@jdjs.edu', 'admin', 'Operations Admin',    'Campus Operations',        'Active', '2025-01-01');

-- students (INITIAL_STUDENTS + reporters referenced by reports)
INSERT INTO public.users
  (id, name, initials, email, role, department, account_status, reports_submitted, created_at)
VALUES
('USR-001', 'Angela Cruz',     'AC', 'angela.cruz@students.edu',     'student', 'College of Computing & Information Sciences', 'Active',   4, '2025-01-12'),
('USR-002', 'Mark Villanueva', 'MV', 'mark.v@students.edu',           'student', 'College of Engineering & Architecture',       'Active',   2, '2025-01-18'),
('USR-003', 'Sofia Mendoza',   'SM', 'sofia.m@students.edu',         'student', 'College of Arts & Sciences',                  'Active',   6, '2025-02-03'),
('USR-004', 'Paolo Garcia',    'PG', 'paolo.g@students.edu',         'student', 'College of Business & Accountancy',           'Disabled', 1, '2025-02-11'),
('USR-005', 'Leah Ramos',      'LR', 'leah.ramos@students.edu',      'student', 'University Library & Learning Commons',       'Active',   3, '2025-03-06'),
('USR-006', 'Nico Lim',        'NL', 'nico.lim@students.edu',        'student', 'College of Engineering & Architecture',       'Active',   1, '2025-03-20'),
('USR-007', 'Sdhjsdv',         'SD', 'sdhjsdv@gmail.com',            'student', 'College of Computing & Information Sciences', 'Active',   3, '2025-09-01');

-- faculty/staff reporters referenced by crew requests
INSERT INTO public.users
  (id, name, initials, email, role, department, account_status, created_at)
VALUES
('USR-008', 'Maria Santos',   'MS', 'maria.santos@jdjs.edu',   'student', 'Faculty — AVR',                  'Active', '2025-08-01'),
('USR-009', 'Angela Reyes',   'AR', 'angela.reyes@jdjs.edu',   'student', 'Faculty — Dining Hall',          'Active', '2025-08-01'),
('USR-010', 'Lina Mendoza',   'LM', 'lina.mendoza@jdjs.edu',   'student', 'University Library',              'Active', '2025-08-01'),
('USR-011', 'Elena Cruz',     'EC', 'elena.cruz@jdjs.edu',     'student', 'Student Center Operations',       'Active', '2025-08-01');

-- maintenance staff (INITIAL_STAFF: 21 members across 7 specialties)
INSERT INTO public.users
  (id, name, initials, email, role, department, specialty, duty_status, account_status, completed_repairs, created_at)
VALUES
('STF-001', 'Pedro Reyes',          'PR', 'pedro.reyes@jdjs.edu',          'staff', 'Facilities & Engineering', 'HVAC & Climate',         'On Assignment', 'Active', 48, '2025-01-05'),
('STF-002', 'Luis Morales',         'LM', 'luis.morales@jdjs.edu',         'staff', 'Facilities & Engineering', 'HVAC & Climate',         'Available',     'Active', 34, '2025-01-05'),
('STF-003', 'Arturo Velasco',       'AV', 'arturo.velasco@jdjs.edu',       'staff', 'Facilities & Engineering', 'HVAC & Climate',         'Available',     'Active', 29, '2025-01-05'),
('STF-004', 'Ramon Diaz',           'RD', 'ramon.diaz@jdjs.edu',           'staff', 'Facilities & Engineering', 'Plumbing & Structural',  'On Assignment', 'Active', 39, '2025-01-05'),
('STF-005', 'Nestor Bautista',      'NB', 'nestor.bautista@jdjs.edu',      'staff', 'Facilities & Engineering', 'Plumbing & Structural',  'Available',     'Active', 41, '2025-01-05'),
('STF-006', 'Gabriel Castillo',     'GC', 'gabriel.castillo@jdjs.edu',     'staff', 'Facilities & Engineering', 'Plumbing & Structural',  'Off Duty',      'Active', 27, '2025-01-05'),
('STF-007', 'Carlos Tan',           'CT', 'carlos.tan@jdjs.edu',           'staff', 'Facilities & Engineering', 'Electrical',             'Available',     'Active', 62, '2025-01-05'),
('STF-008', 'Daniel Soriano',       'DS', 'daniel.soriano@jdjs.edu',       'staff', 'Facilities & Engineering', 'Electrical',             'On Assignment', 'Active', 45, '2025-01-05'),
('STF-009', 'Mateo Flores',         'MF', 'mateo.flores@jdjs.edu',         'staff', 'Facilities & Engineering', 'Electrical',             'Available',     'Active', 38, '2025-01-05'),
('STF-010', 'Elena Santos',         'ES', 'elena.santos@jdjs.edu',         'staff', 'Facilities & Engineering', 'IT & AV Equipment',      'Available',     'Active', 54, '2025-01-05'),
('STF-011', 'Kevin Lim',            'KL', 'kevin.lim@jdjs.edu',            'staff', 'Facilities & Engineering', 'IT & AV Equipment',      'On Assignment', 'Active', 33, '2025-01-05'),
('STF-012', 'Hannah Chua',          'HC', 'hannah.chua@jdjs.edu',          'staff', 'Facilities & Engineering', 'IT & AV Equipment',      'Available',     'Active', 42, '2025-01-05'),
('STF-013', 'Ricardo Ocampo',       'RO', 'ricardo.ocampo@jdjs.edu',       'staff', 'Facilities & Engineering', 'Furniture & Fixtures',   'Available',     'Active', 36, '2025-01-05'),
('STF-014', 'Victor Perez',         'VP', 'victor.perez@jdjs.edu',         'staff', 'Facilities & Engineering', 'Furniture & Fixtures',   'On Assignment', 'Active', 31, '2025-01-05'),
('STF-015', 'Joel Aquino',          'JA', 'joel.aquino@jdjs.edu',          'staff', 'Facilities & Engineering', 'Furniture & Fixtures',   'Available',     'Active', 25, '2025-01-05'),
('STF-016', 'Marco Navarro',        'MN', 'marco.navarro@jdjs.edu',        'staff', 'Facilities & Engineering', 'Safety & Lighting',      'Available',     'Active', 49, '2025-01-05'),
('STF-017', 'Bianca Gomez',         'BG', 'bianca.gomez@jdjs.edu',         'staff', 'Facilities & Engineering', 'Safety & Lighting',      'On Assignment', 'Active', 37, '2025-01-05'),
('STF-018', 'Andres Tolentino',     'AT', 'andres.tolentino@jdjs.edu',     'staff', 'Facilities & Engineering', 'Safety & Lighting',      'Off Duty',      'Active', 28, '2025-01-05'),
('STF-019', 'Fernando Dela Cruz',   'FD', 'fernando.delacruz@jdjs.edu',   'staff', 'Facilities & Engineering', 'General Maintenance',    'Available',     'Active', 58, '2025-01-05'),
('STF-020', 'Samuel Rivera',        'SR', 'samuel.rivera@jdjs.edu',        'staff', 'Facilities & Engineering', 'General Maintenance',    'On Assignment', 'Active', 44, '2025-01-05'),
('STF-021', 'Eduardo Mendoza',      'EM', 'eduardo.mendoza@jdjs.edu',      'staff', 'Facilities & Engineering', 'General Maintenance',    'Available',     'Active', 35, '2025-01-05'),
-- crew portal persona (INITIAL_CREW_PROFILE: Juan Dela Cruz)
('STF-022', 'Juan Dela Cruz',       'JD', 'juan.delacruz@jdjs.edu',       'staff', 'Facilities & Engineering', 'HVAC & General Maintenance', 'On Assignment', 'Active', 12, '2025-01-05');

-- ------------------------------------------------------------
-- REPAIR REPORTS
-- NOTE: for SR-1047 / SR-1045 / SR-1044 the crew-portal version
-- is seeded (richer data); admin versions of the same IDs are
-- intentionally skipped to avoid primary-key conflicts.
-- ------------------------------------------------------------
INSERT INTO public.repair_reports
  (id, title, location_id, location_text, building, floor, room_number,
   specific_location_details, description_markdown,
   reporter_id, reporter_name, reporter_email,
   status, priority, category,
   submitted_at, target_completion_date, completed_at,
   rejection_reason, admin_instructions, on_hold_reason,
   technician_notes_markdown)
VALUES
-- SR-1048 (admin data — Pending)
('SR-1048', 'Projector HDMI port loose in Main AVR Theater', 'LOC-001', NULL, 'AVR', '1st Floor', 'Main AVR Theater', NULL,
 'The HDMI wall connector in `Main AVR Theater` disconnects whenever a laptop cable is moved.\n\n- **Impact:** Delays slide presentations during morning briefings\n- **Requested action:** Replace HDMI keystone jack',
 'USR-001', 'Angela Cruz', 'angela.cruz@students.edu',
 'Pending', 'Medium', 'IT & AV Equipment',
 '2026-12-11 10:42:00+00', '2026-12-14', NULL,
 NULL, NULL, NULL, NULL),

-- SR-1047 (crew data — Assigned to Juan Dela Cruz, Urgent)
('SR-1047', 'Broken Air Conditioner', 'LOC-001', NULL, 'AVR', '1st Floor', 'Main AVR Theater',
 'North wall split-type indoor unit near podium',
 'Split-type AC unit in `Main AVR Theater` is blowing warm air and displaying error code `E4`.\n\n- **Impact:** Afternoon presentation scheduled at 1:00 PM\n- **Requested check:** Inspect compressor relay and clean condenser coils',
 'USR-008', 'Maria Santos · Faculty', 'maria.santos@jdjs.edu',
 'Assigned', 'Urgent', 'HVAC & Climate',
 '2026-12-10', '2026-12-12', NULL,
 NULL, 'Check outdoor condenser unit and error code E4 before the 1:00 PM session.', NULL,
 '- [ ] Inspect outdoor condenser unit\n- [ ] Check refrigerant pressure'),

-- SR-1046 (admin data — Approved)
('SR-1046', 'Air conditioning compressor tripping in Grand Function Hall', 'LOC-003', NULL, 'Function Hall', '1st Floor', 'Grand Function Hall', NULL,
 'Split-type AC unit shuts off every 10 minutes with breaker trip.\n\n- **Approved for dispatch:** Ready for HVAC technician assignment',
 'USR-002', 'Mark Villanueva', 'mark.v@students.edu',
 'Approved', 'High', 'HVAC & Climate',
 '2026-12-10 14:15:00+00', '2026-12-13', NULL,
 NULL, NULL, NULL, NULL),

-- SR-1045 (crew data — In Progress)
('SR-1045', 'Leaking Faucet & Sink Drain', 'LOC-004', NULL, 'Dining Hall', '1st Floor', 'Kitchen & Serving Line',
 'Prep sink #3 stainless steel drain',
 'Main sink faucet at prep station #3 drips continuously even when valve is fully closed.\n\n- **Note:** Shut-off valve underneath sink is currently closed to prevent water waste',
 'USR-009', 'Angela Reyes · Faculty', 'angela.reyes@jdjs.edu',
 'In Progress', 'High', 'Plumbing & Structural',
 '2026-12-08', '2026-12-10', NULL,
 NULL, 'Shut off supply valve first and coordinate with Kitchen Supervisor.', NULL,
 '- [x] Shut off supply valve\n- [ ] Replace worn `3/8"` ceramic cartridge'),

-- SR-1044 (crew data — On Hold)
('SR-1044', 'Loose Door Hinge & Closer', 'LOC-005', 'Dance Room · 1st Floor, Main Dance Studio', 'Dance Room', '1st Floor', 'Main Dance Studio',
 'Main hallway entrance door',
 'Top hinge on the main studio entry door has backed-out screws causing the door to sag slightly.',
 'USR-004', 'Paolo Garcia · Faculty', 'paolo.garcia@jdjs.edu',
 'On Hold', 'Medium', 'Furniture & Fixtures',
 '2026-12-09', '2026-12-13', NULL,
 NULL, 'Secure door temporarily if sag worsens.',
 'Awaiting delivery of heavy-duty #12 stainless wood screws.',
 '- [x] Inspected door frame\n- [ ] Re-anchor hinge plate once #12 screws arrive'),

-- SR-1043 (admin data — On Hold)
('SR-1043', 'Field floodlight tower A ballast loose', 'LOC-002', NULL, 'Field', '1st Zone (North)', 'Field Lighting Tower A', NULL,
 'Awaiting replacement weatherproof floodlight ballast delivery from supplier.',
 'USR-001', 'Angela Cruz', 'angela.cruz@students.edu',
 'On Hold', 'Medium', 'Safety & Lighting',
 '2026-11-28 13:10:00+00', '2026-12-15', NULL,
 NULL, NULL, NULL, NULL),

-- SR-1042 (admin data — Rejected)
('SR-1042', 'Personal laptop charger missing in Reception Foyer', 'LOC-003', NULL, 'Function Hall', '1st Floor', 'Reception Foyer', NULL,
 'Reported missing personal charger at table C-02; redirected to Campus Security.',
 'USR-006', 'Nico Lim', 'nico.lim@students.edu',
 'Rejected', 'Low', 'General Maintenance',
 '2026-11-18 09:05:00+00', NULL, NULL,
 'Lost personal belongings should be reported to Campus Security Lost & Found rather than Facilities Repair.',
 NULL, NULL, NULL),

-- SR-1041 (crew data — Completed, has completion report)
('SR-1041', 'Flickering Court Overhead LED Troffer', 'LOC-006', NULL, 'Campus Gymnasium', '1st Floor', 'Main Basketball Court',
 'Above north bleachers and court sideline',
 'Overhead LED troffer above the Campus Gymnasium court was flickering and went dark.',
 'USR-010', 'Lina Mendoza · Staff', 'lina.mendoza@jdjs.edu',
 'Completed', 'Medium', 'Safety & Lighting',
 '2026-12-04', '2026-12-06', '2026-12-05 15:45:00+00',
 NULL, NULL, NULL,
 '- [x] Replaced faulty LED driver ballast\n- [x] Verified lumen output and switch operation'),

-- SR-1039 (crew data — Assigned to Pedro Reyes, Low)
('SR-1039', 'Dining Hall Exhaust Fan Vibration', 'LOC-004', 'Dining Hall · 1st Floor, Kitchen & Serving Line', 'Dining Hall', '1st Floor', 'Kitchen & Serving Line', NULL,
 'Exhaust fan #2 vibrates loudly when running at high speed.',
 'USR-011', 'Elena Cruz · Staff', 'elena.cruz@jdjs.edu',
 'Assigned', 'Low', 'HVAC & Climate',
 '2026-12-03', '2026-12-08', NULL,
 NULL, NULL, NULL, ''),

-- Repair portal reports (INITIAL_REPORTS — student "Sdhjsdv")
('REP-2026-001', 'Broken air conditioning unit', 'LOC-001', 'AVR', 'AVR', '1st Floor', 'Main AVR Theater', NULL,
 'The unit is running but is not cooling the Main AVR Theater properly.\n\n- **Observed issue:** Warm air blowing from main vent\n- **Impact:** Affects morning and afternoon presentations in `AVR`\n- **Safety notes:** Thermostat display flickers intermittently',
 'USR-007', 'Sdhjsdv', 'sdhjsdv@gmail.com',
 'In Progress', 'High', 'HVAC & Climate',
 '2026-09-20', NULL, NULL, NULL, NULL, NULL, NULL),

('REP-2026-002', 'Leaking ceiling', 'LOC-003', 'Function Hall', 'Function Hall', '2nd Floor', 'Mezzanine Balcony', 'Above seating sections E-04 to E-06',
 'Water is entering near the Mezzanine Balcony after heavy rain.\n\n- **Location detail:** Above seating sections `E-04` to `E-06` in `Function Hall`\n- **Action taken:** Temporary bucket placed by events staff\n- **Urgency:** Needs ceiling tile inspection before sound equipment is affected',
 'USR-007', 'Sdhjsdv', 'sdhjsdv@gmail.com',
 'Pending', 'Urgent', 'Plumbing & Structural',
 '2026-09-21', NULL, NULL, NULL, NULL, NULL,
 '- [x] Isolated affected area\n- [ ] Inspect ceiling tiles and drainage'),

('REP-2026-003', 'Electrical outlets not working', 'LOC-004', 'Dining Hall', 'Dining Hall', '1st Floor', 'Main Dining Hall', 'Along east wall serving counter',
 'Outlets along the east wall serving counter have no power.\n\n- **Checked:** Circuit breaker in kitchen panel tripped twice\n- **Resolution:** Facilities electrician replaced faulty GFCI module and verified load balance',
 'USR-007', 'Sdhjsdv', 'sdhjsdv@gmail.com',
 'Completed', 'High', 'Electrical',
 '2026-09-22', NULL, '2026-09-23', NULL, NULL, NULL,
 '- [x] Replaced faulty GFCI module\n- [x] Verified load balance across serving counter');

-- ------------------------------------------------------------
-- REPORT ATTACHMENTS (filenames from the mock data)
-- ------------------------------------------------------------
INSERT INTO public.report_attachments (report_id, file_name) VALUES
('SR-1048', 'projector-hdmi-room204.jpg'),
('SR-1047', 'ac-unit-room201.jpg'),
('SR-1046', 'ac-compressor-room302.jpg'),
('SR-1045', 'science-lab-faucet.jpg'),
('SR-1044', 'door-hinge-room105.jpg'),
('SR-1043', 'cafeteria-drain-cover.jpg'),
('SR-1042', 'study-commons-desk.jpg'),
('SR-1041', 'library-2f-light.jpg'),
('SR-1039', 'cafeteria-exhaust-fan.jpg'),
('REP-2026-001', 'ac-unit-room301.jpg'),
('REP-2026-002', 'library-ceiling-leak.jpg'),
('REP-2026-003', 'outlet-photo.jpg');

-- ------------------------------------------------------------
-- ASSIGNMENTS
-- crew requests: assignedTo/assignedToId from INITIAL_CREW_REQUESTS
-- admin requests: assignedStaff names mapped to staff ids
-- ------------------------------------------------------------
INSERT INTO public.report_assignments
  (report_id, staff_id, assigned_by, assigned_by_name, assigned_at,
   expected_completion_date, accepted_by_staff, cancelled)
VALUES
-- crew assignments (assignedAdmin = Maria Lopez / ADM-001)
('SR-1047', 'STF-022', 'ADM-001', 'Maria Lopez', '2026-12-11 08:15:00+00', '2026-12-12', FALSE, FALSE),
('SR-1045', 'STF-022', 'ADM-001', 'Maria Lopez', '2026-12-09 09:00:00+00', '2026-12-10', TRUE,  FALSE),
('SR-1044', 'STF-022', 'ADM-001', 'Maria Lopez', '2026-12-09 10:00:00+00', '2026-12-13', TRUE,  FALSE),
('SR-1041', 'STF-022', 'ADM-001', 'Maria Lopez', '2026-12-05 08:30:00+00', '2026-12-06', TRUE,  FALSE),
('SR-1039', 'STF-001', 'ADM-001', 'Maria Lopez', '2026-12-04 09:00:00+00', '2026-12-08', FALSE, FALSE),
-- admin assignments for non-conflicting reports
('SR-1043', 'STF-005', 'ADM-001', 'Maria Lopez', '2026-11-29 10:00:00+00', '2026-12-15', FALSE, FALSE);

-- ------------------------------------------------------------
-- TASK UPDATES (updatesTimeline from crew requests)
-- ------------------------------------------------------------
INSERT INTO public.task_updates (report_id, status, note, updated_by, created_at) VALUES
('SR-1047', 'Assigned',    'Assigned to Juan Dela Cruz with Urgent priority.', 'Maria Lopez (Admin)', '2026-12-11 08:15:00+00'),
('SR-1045', 'Assigned',    'Assigned to Juan Dela Cruz.',                      'Maria Lopez (Admin)', '2026-12-09 09:00:00+00'),
('SR-1045', 'In Progress', 'Shut off supply valve and disassembled faucet cartridge for measurement.', 'Juan Dela Cruz', '2026-12-09 11:30:00+00'),
('SR-1044', 'Assigned',    'Assigned to Juan Dela Cruz.',                      'Maria Lopez (Admin)', '2026-12-09 10:00:00+00'),
('SR-1044', 'On Hold',     'Placed on hold: Awaiting delivery of heavy-duty #12 stainless wood screws.', 'Juan Dela Cruz', '2026-12-10 14:15:00+00'),
('SR-1041', 'Assigned',    'Assigned to Juan Dela Cruz.',                      'Maria Lopez (Admin)', '2026-12-05 08:30:00+00'),
('SR-1041', 'Completed',   'Completed ballast replacement and verified lighting.', 'Juan Dela Cruz', '2026-12-05 15:45:00+00');

-- ------------------------------------------------------------
-- COMPLETION REPORT (SR-1041 — Approved)
-- ------------------------------------------------------------
INSERT INTO public.completion_reports
  (report_id, work_performed, completion_description, completion_date,
   additional_remarks, materials_used, equipment_used,
   submitted_by, submitted_by_id, submitted_at,
   review_status, reviewed_by, reviewed_at)
VALUES
('SR-1041',
 'Replaced faulty LED driver ballast and tested fixture.',
 'Isolated branch circuit, replaced 40W LED driver, and confirmed steady illumination across East Study Area.',
 '2026-12-05',
 'Verified with Library staff on duty.',
 '40W LED Driver Ballast, Heat-shrink connectors',
 'Insulated ladder, Digital multimeter',
 'Juan Dela Cruz', 'STF-022', '2026-12-05 15:45:00+00',
 'Approved', 'Maria Lopez', '2026-12-05 16:30:00+00');

INSERT INTO public.completion_photos (completion_report_id, file_name, file_url)
SELECT id, 'library-2f-light-fixed.jpg', '/campus-bg.jpg'
FROM public.completion_reports WHERE report_id = 'SR-1041';

-- ------------------------------------------------------------
-- NOTIFICATIONS
-- user (repair portal) / crew / admin notification seeds
-- ------------------------------------------------------------
INSERT INTO public.notifications (user_id, report_id, title, message, type, read, created_at) VALUES
-- student portal notifications (reporter = Sdhjsdv / USR-007)
('USR-007', 'REP-2026-001', 'Broken air conditioning unit',      'Your report is now being reviewed.',            'status',    FALSE, '2026-09-20'),
('USR-007', 'REP-2026-002', 'Leaking ceiling',                   'Your report was submitted successfully.',       'submitted', FALSE, '2026-09-21'),
('USR-007', 'REP-2026-003', 'Electrical outlets not working',    'Your report has been marked as completed.',     'completed', TRUE,  '2026-09-22'),
-- crew notifications (recipient = Juan Dela Cruz / STF-022)
('STF-022', 'SR-1047', 'New Urgent Assignment: Broken Air Conditioner',
 'Assigned to AVR · Main AVR Theater by Admin Maria Lopez. Due Dec 12, 2026.',
 'Assignment', FALSE, '2026-12-11 08:15:00+00'),
('STF-022', 'SR-1045', 'Overdue Task Alert: Leaking Faucet & Sink Drain',
 'Expected completion date (Dec 10, 2026) has passed. Please update progress.',
 'Overdue', FALSE, '2026-12-11 07:00:00+00'),
('STF-022', 'SR-1044', 'Admin Instruction Added: Loose Door Hinge',
 'Maria Lopez: Secure door temporarily if sag worsens.',
 'Instruction', TRUE, '2026-12-10 14:30:00+00'),
-- admin notifications (recipient = Maria Lopez / ADM-001)
('ADM-001', 'SR-1048', 'New Repair Request Submitted',
 'Angela Cruz submitted SR-1048 (Projector HDMI port loose in Lecture Room 204).',
 'submitted', FALSE, '2026-12-11 10:42:00+00'),
('ADM-001', 'SR-1047', 'Overdue Target Date Alert',
 'SR-1047 (Fume hood exhaust fan vibration in Lab B) passed its target completion date (2026-12-10).',
 'overdue', FALSE, '2026-12-11 08:00:00+00'),
('ADM-001', 'SR-1045', 'Overdue Assignment Alert',
 'SR-1045 (Locker room shower valve leak) assigned to Ramon Diaz is overdue.',
 'overdue', FALSE, '2026-12-10 17:00:00+00'),
('ADM-001', 'SR-1044', 'Repair Marked Completed',
 'Carlos Tan completed SR-1044 (Reading desk lamp flicker on 2nd floor).',
 'completed', TRUE, '2026-11-24 16:51:00+00');

-- ------------------------------------------------------------
-- ACTIVITY LOGS (INITIAL_ACTIVITY_LOGS)
-- ------------------------------------------------------------
INSERT INTO public.activity_logs
  (title, category, actor, user_name, related_request_id, details_markdown, created_at)
VALUES
('Report SR-1048 was submitted', 'Submitted', 'Angela Cruz', 'Angela Cruz', 'SR-1048',
 'Student **Angela Cruz** submitted repair request `SR-1048` for **AVR**.\n\n- **Issue:** Projector HDMI wall plate loose in Main AVR Theater\n- **Initial Status:** `Pending`',
 '2026-12-11 10:42:00+00'),
('Report SR-1047 assigned to Pedro Reyes', 'Assignment', 'Admin Maria Lopez', 'Maria Lopez', 'SR-1047',
 'Administrator **Maria Lopez** assigned technician **Pedro Reyes** to inspect `SR-1047` in **AVR**.',
 '2026-12-11 09:26:00+00'),
('Status changed to In Progress', 'Status update', 'Admin Maria Lopez', 'Maria Lopez', 'SR-1045',
 'Repair request `SR-1045` status transitioned from `Pending` to `In Progress` after parts arrival.',
 '2026-12-10 15:14:00+00'),
('Report SR-1044 marked as Completed', 'Completed', 'Admin Maria Lopez', 'Maria Lopez', 'SR-1044',
 'Technician **Carlos Tan** completed electrical ballast replacement for `SR-1044` in **Dance Room**.',
 '2026-11-24 16:51:00+00'),
('New location added: Campus Gymnasium', 'System', 'Admin Maria Lopez', 'Maria Lopez', NULL,
 'Added campus location coverage for **Campus Gymnasium** court, bleachers, and locker rooms.',
 '2026-12-11 11:08:00+00'),
('User account enabled: Nico Lim', 'Account', 'Admin Maria Lopez', 'Maria Lopez', NULL,
 'Re-enabled student reporting privileges for **Nico Lim** (`nico.lim@students.edu`).',
 '2026-12-10 14:34:00+00');
