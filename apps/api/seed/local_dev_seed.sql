-- LOCAL DEVELOPMENT SEED ONLY — DO NOT RUN IN STAGING OR PRODUCTION!
-- Synthetic demo records using example.edu / example.org test fixtures.

INSERT OR IGNORE INTO colleges (id, name, code, nss_unit_code, city, state, service_area_center_lat, service_area_center_lng, service_area_radius_km, status)
VALUES
  ('col_demo_1', 'Vidyavardhaka College of Engineering (Demo Unit)', 'VVCE-DEMO', 'NSS-KA-MYS-01', 'Mysuru', 'Karnataka', 12.3365, 76.6188, 15, 'active'),
  ('col_demo_2', 'Sahyadri Science Institute (Demo Unit)', 'SSI-DEMO', 'NSS-KA-MYS-02', 'Mysuru', 'Karnataka', 12.3100, 76.6500, 12, 'active');

INSERT OR IGNORE INTO users (id, email, email_verified, display_name, city, language, role, status, college_id, mfa_enrolled, onboarding_completed)
VALUES
  ('usr_admin_demo', 'admin@cleanloop.local.example', 1, 'System Admin (Demo)', 'Mysuru', 'en', 'admin', 'active', NULL, 1, 1),
  ('usr_fac_1', 'faculty1@vvce.example.edu', 1, 'Dr. Kavitha Rao (Demo Faculty)', 'Mysuru', 'en', 'faculty', 'active', 'col_demo_1', 0, 1),
  ('usr_fac_pending', 'pending.faculty@rvce.example.edu', 1, 'Prof. Rohan Desai (Pending Faculty)', 'Bengaluru', 'en', 'contributor', 'active', NULL, 0, 1),
  ('usr_stu_1', 'student1@vvce.example.edu', 1, 'Aarav N (Demo Student)', 'Mysuru', 'kn', 'student', 'active', 'col_demo_1', 0, 1),
  ('usr_stu_pending', 'pending.student@vvce.example.edu', 1, 'Neha M (Pending Student)', 'Mysuru', 'en', 'contributor', 'active', NULL, 0, 1),
  ('usr_stu_2', 'student2@sahyadri.example.edu', 1, 'Diya S (Demo Student 2)', 'Mysuru', 'en', 'student', 'active', 'col_demo_2', 0, 1),
  ('usr_cit_1', 'citizen@cleanloop.local.example', 1, 'Meera K (Demo Citizen)', 'Mysuru', 'en', 'contributor', 'active', NULL, 0, 1);

INSERT OR IGNORE INTO college_domains (id, college_id, domain, verified, auto_enroll_students, requested_by_user_id, verified_by_admin_id, verified_at)
VALUES
  ('dom_demo_1', 'col_demo_1', 'vvce.example.edu', 1, 1, 'usr_fac_1', 'usr_admin_demo', datetime('now')),
  ('dom_demo_2', 'col_demo_2', 'sahyadri.example.edu', 1, 0, 'usr_admin_demo', 'usr_admin_demo', datetime('now'));

INSERT OR IGNORE INTO faculty_applications (id, user_id, college_id, college_name, department, position, official_email, official_domain, verification_note, status, reviewed_by_admin_id, decision_reason, reviewed_at)
VALUES
  ('fapp_demo_1', 'usr_fac_1', 'col_demo_1', 'Vidyavardhaka College of Engineering (Demo Unit)', 'Computer Science', 'NSS Program Officer', 'faculty1@vvce.example.edu', 'vvce.example.edu', 'Synthetic local seed verification', 'approved', 'usr_admin_demo', 'Local seed approval', datetime('now')),
  ('fapp_demo_pending', 'usr_fac_pending', NULL, 'RV Sustainability Institute (Demo Pending)', 'Environmental Engg', 'NSS Coordinator', 'pending.faculty@rvce.example.edu', 'rvce.example.edu', 'Pending admin review for demo', 'pending', NULL, NULL, NULL);

INSERT OR IGNORE INTO teams (id, college_id, name, mission, leader_user_id, faculty_user_id, schedule_note, status)
VALUES
  ('tm_demo_1', 'col_demo_1', 'Green Wardens Unit-A', 'Campus periphery & Gokulam residential cleanup corridor', 'usr_stu_1', 'usr_fac_1', 'Saturdays 7:30 AM – 10:00 AM', 'active'),
  ('tm_demo_2', 'col_demo_2', 'Sahyadri Eco Volunteers', 'Kukkarahalli neighborhood sorting drive', 'usr_stu_2', 'usr_admin_demo', 'Sundays 8:00 AM', 'active');

INSERT OR IGNORE INTO student_memberships (id, user_id, college_id, institutional_email, student_usn, department, academic_year, nss_unit, faculty_id, team_id, status, enrollment_method, reviewed_by_user_id, reviewed_at)
VALUES
  ('sm_demo_1', 'usr_stu_1', 'col_demo_1', 'student1@vvce.example.edu', '4VV23CS001', 'CSE', '3rd Year', 'NSS-KA-MYS-01', 'usr_fac_1', 'tm_demo_1', 'approved', 'auto_domain', 'usr_fac_1', datetime('now')),
  ('sm_demo_pending', 'usr_stu_pending', 'col_demo_1', 'pending.student@vvce.example.edu', '4VV24CS042', 'CSE', '2nd Year', 'NSS-KA-MYS-01', NULL, NULL, 'pending', 'faculty_approved', NULL, NULL),
  ('sm_demo_2', 'usr_stu_2', 'col_demo_2', 'student2@sahyadri.example.edu', '4SH23EC012', 'ECE', '2nd Year', 'NSS-KA-MYS-02', 'usr_admin_demo', 'tm_demo_2', 'approved', 'faculty_approved', 'usr_admin_demo', datetime('now'));

INSERT OR IGNORE INTO team_members (id, team_id, user_id, college_id, role_in_team, responsibilities)
VALUES
  ('tmem_demo_1', 'tm_demo_1', 'usr_stu_1', 'col_demo_1', 'leader', 'Coordinate kit safety checklist and after-photo capture'),
  ('tmem_demo_2', 'tm_demo_2', 'usr_stu_2', 'col_demo_2', 'leader', 'Sort recyclables and log follow-up notes');

INSERT OR IGNORE INTO public_bins (id, bin_code, college_id, name, bin_type, capacity_liters, lat, lng, area_label, installation_approval_ref, maintenance_party, status, last_inspected_at, created_by_user_id)
VALUES
  ('bin_demo_1', 'BIN-MYS-101', 'col_demo_1', 'Gokulam Main Gate Twin Bin', 'dry_wet_twin', 120, 12.3372, 76.6194, 'Gokulam 3rd Stage', 'NSS-BIN-2026-01', 'VVCE NSS Unit & Ward Sanitary Team', 'installed', datetime('now'), 'usr_fac_1');

INSERT OR IGNORE INTO innovations (id, college_id, team_id, creator_user_id, title, category, problem_statement, proposed_solution, approach, sustainability_impact, materials_used, progress_stage, contributor_credits, status, faculty_feedback, reviewed_by_user_id, reviewed_at, public_opt_in, published_to_showcase, admin_moderated)
VALUES
  ('inn_demo_1', 'col_demo_1', 'tm_demo_1', 'usr_stu_1', 'Areca-Leaf Campus Event Plates (Pilot)', 'edible_tableware', 'Single-use coated paper plates accumulate rapidly after campus NSS events.', 'Press locally fallen areca sheaths using low-power molds for event serving.', 'Collected fallen sheaths from campus gardens, washed with clean water, and heat-pressed prototypes.', 'Demonstrates biodegradable post-event composting feasibility at campus scale.', 'Fallen areca palm sheaths, water', 'prototype', 'Aarav N & Green Wardens Unit-A', 'approved', 'Well documented prototype; ready for public educational showcase.', 'usr_fac_1', datetime('now'), 1, 1, 'approved');
