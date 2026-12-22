import { Hono } from 'hono';
import {
  extractEmailDomain,
  facultyApplicationSchema,
  isConsumerEmailDomain,
  isExactInstitutionalDomainMatch,
  studentMembershipApplySchema,
} from '@cleanloop/shared';
import { HttpError, requireAuth } from '../lib/auth';
import { randomId } from '../lib/crypto';
import { recordAuditLog } from '../lib/audit';
import { createNotification } from '../lib/notifications';
import type { AppVariables, Env } from '../types';

export const membershipRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

membershipRoutes.get('/colleges', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT c.id, c.name, c.code, c.nss_unit_code, c.city, c.state,
            GROUP_CONCAT(CASE WHEN cd.verified = 1 THEN cd.domain END) AS verified_domains
     FROM colleges c
     LEFT JOIN college_domains cd ON cd.college_id = c.id
     WHERE c.status = 'active'
     GROUP BY c.id
     ORDER BY c.name ASC`
  ).all<{
    id: string;
    name: string;
    code: string;
    nss_unit_code: string;
    city: string;
    state: string;
    verified_domains: string | null;
  }>();

  return c.json({
    colleges: rows.results.map((r) => ({
      ...r,
      verifiedDomains: r.verified_domains ? r.verified_domains.split(',').filter(Boolean) : [],
    })),
  });
});

membershipRoutes.post('/student/apply', async (c) => {
  const user = requireAuth(c);
  if (!user.emailVerified) {
    throw new HttpError(403, 'EMAIL_NOT_VERIFIED', 'A verified institutional email is required.');
  }
  if (user.role === 'faculty' || user.role === 'admin') {
    throw new HttpError(400, 'INVALID_ROLE_FLOW', 'Faculty and admin accounts cannot apply as students.');
  }

  const body = studentMembershipApplySchema.parse(await c.req.json());
  const college = await c.env.DB.prepare(
    `SELECT id, name, status FROM colleges WHERE id = ?`
  )
    .bind(body.collegeId)
    .first<{ id: string; name: string; status: string }>();

  if (!college || college.status !== 'active') {
    throw new HttpError(404, 'COLLEGE_NOT_FOUND', 'Selected college unit was not found.');
  }

  const domainsResult = await c.env.DB.prepare(
    `SELECT domain, auto_enroll_students FROM college_domains
     WHERE college_id = ? AND verified = 1`
  )
    .bind(college.id)
    .all<{ domain: string; auto_enroll_students: number }>();

  const matchedDomain = domainsResult.results.find((d) =>
    isExactInstitutionalDomainMatch(user.email, d.domain)
  );

  // Prevent overwriting a revoked membership silently via auto-enroll
  const existing = await c.env.DB.prepare(
    `SELECT id, status FROM student_memberships WHERE user_id = ? AND college_id = ?`
  )
    .bind(user.id, college.id)
    .first<{ id: string; status: string }>();

  const canAutoEnroll =
    Boolean(matchedDomain && matchedDomain.auto_enroll_students === 1) &&
    existing?.status !== 'revoked';

  const status = canAutoEnroll ? 'approved' : 'pending';
  const method = canAutoEnroll ? 'auto_domain' : 'faculty_approved';
  const membershipId = existing?.id ?? randomId('sm');

  if (existing) {
    await c.env.DB.prepare(
      `UPDATE student_memberships
       SET institutional_email = ?, student_usn = ?, department = ?, academic_year = ?, nss_unit = ?,
           status = ?, enrollment_method = ?, decision_reason = NULL, updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(
        user.email,
        body.studentUsn ?? '',
        body.department ?? '',
        body.academicYear ?? '',
        body.nssUnit ?? '',
        status,
        method,
        membershipId
      )
      .run();
  } else {
    await c.env.DB.prepare(
      `INSERT INTO student_memberships
        (id, user_id, college_id, institutional_email, student_usn, department, academic_year, nss_unit, status, enrollment_method)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        membershipId,
        user.id,
        college.id,
        user.email,
        body.studentUsn ?? '',
        body.department ?? '',
        body.academicYear ?? '',
        body.nssUnit ?? '',
        status,
        method
      )
      .run();
  }

  if (status === 'approved') {
    await c.env.DB.prepare(
      `UPDATE users SET role = 'student', college_id = ?, onboarding_completed = 1, updated_at = datetime('now') WHERE id = ?`
    )
      .bind(college.id, user.id)
      .run();

    await recordAuditLog({
      env: c.env,
      actorUserId: user.id,
      actorRole: 'system',
      action: 'student_auto_enrolled',
      targetType: 'student_membership',
      targetId: membershipId,
      collegeId: college.id,
      reason: `Matched admin-verified domain ${matchedDomain!.domain}`,
    });
  } else {
    await c.env.DB.prepare(
      `UPDATE users SET onboarding_completed = 1, updated_at = datetime('now') WHERE id = ?`
    )
      .bind(user.id)
      .run();

    // Notify approved faculty of that college
    const facultyUsers = await c.env.DB.prepare(
      `SELECT id FROM users WHERE role = 'faculty' AND college_id = ? AND status = 'active'`
    )
      .bind(college.id)
      .all<{ id: string }>();

    for (const f of facultyUsers.results) {
      await createNotification({
        env: c.env,
        userId: f.id,
        kind: 'student_request',
        title: 'New NSS student membership request',
        body: `${user.displayName} (${user.email}) requested to join ${college.name}.`,
        linkPath: '/app/faculty/students',
      });
    }
  }

  return c.json({
    ok: true,
    membershipId,
    status,
    enrollmentMethod: method,
    collegeName: college.name,
  }, 201);
});

membershipRoutes.post('/faculty/apply', async (c) => {
  const user = requireAuth(c);
  if (!user.emailVerified) {
    throw new HttpError(403, 'EMAIL_NOT_VERIFIED', 'A verified institutional email is required.');
  }

  const body = facultyApplicationSchema.parse(await c.req.json());
  const loginDomain = extractEmailDomain(user.email);
  const officialDomain = extractEmailDomain(body.officialEmail);
  if (!loginDomain || isConsumerEmailDomain(loginDomain)) {
    throw new HttpError(
      403,
      'INSTITUTIONAL_LOGIN_REQUIRED',
      'Sign in using your verified institutional college email address before applying as NSS faculty.'
    );
  }
  if (!officialDomain || isConsumerEmailDomain(officialDomain) || loginDomain !== officialDomain) {
    throw new HttpError(
      400,
      'INSTITUTIONAL_EMAIL_REQUIRED',
      'Official institutional email must match your verified login email domain (personal Gmail/Yahoo/Outlook addresses cannot be used).'
    );
  }

  const latestApp = await c.env.DB.prepare(
    `SELECT id, status FROM faculty_applications WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1`
  )
    .bind(user.id)
    .first<{ id: string; status: string }>();

  if (latestApp?.status === 'approved') {
    throw new HttpError(409, 'ALREADY_APPROVED', 'Your faculty account is already approved.');
  }
  if (latestApp?.status === 'pending') {
    throw new HttpError(409, 'APPLICATION_PENDING', 'You already have a faculty application under admin review.');
  }
  if (latestApp?.status === 'revoked') {
    throw new HttpError(
      403,
      'FACULTY_ACCESS_REVOKED',
      'Your previous coordinator access was revoked. Contact a system administrator to appeal.'
    );
  }

  const id = randomId('fapp');
  await c.env.DB.prepare(
    `INSERT INTO faculty_applications
      (id, user_id, college_id, college_name, department, position, official_email, official_domain, verification_proof_evidence_id, verification_note, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
  )
    .bind(
      id,
      user.id,
      body.collegeId || null,
      body.collegeName,
      body.department,
      body.position,
      body.officialEmail.toLowerCase(),
      officialDomain,
      body.verificationProofEvidenceId || null,
      body.verificationNote
    )
    .run();

  await c.env.DB.prepare(
    `UPDATE users SET onboarding_completed = 1, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(user.id)
    .run();

  await recordAuditLog({
    env: c.env,
    actorUserId: user.id,
    actorRole: user.role,
    action: 'faculty_application_submitted',
    targetType: 'faculty_application',
    targetId: id,
    collegeId: body.collegeId || null,
    reason: `Submitted for ${body.collegeName}`,
  });

  return c.json({ ok: true, applicationId: id, status: 'pending' }, 201);
});

membershipRoutes.get('/status', async (c) => {
  const user = requireAuth(c);
  const studentMemberships = await c.env.DB.prepare(
    `SELECT sm.*, c.name AS college_name, c.nss_unit_code, t.name AS team_name
     FROM student_memberships sm
     JOIN colleges c ON c.id = sm.college_id
     LEFT JOIN teams t ON t.id = sm.team_id
     WHERE sm.user_id = ?
     ORDER BY sm.updated_at DESC`
  )
    .bind(user.id)
    .all();

  const facultyApplications = await c.env.DB.prepare(
    `SELECT * FROM faculty_applications WHERE user_id = ? ORDER BY updated_at DESC`
  )
    .bind(user.id)
    .all();

  return c.json({
    role: user.role,
    collegeId: user.collegeId,
    studentMemberships: studentMemberships.results,
    facultyApplications: facultyApplications.results,
  });
});
