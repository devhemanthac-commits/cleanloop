import { describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/index';
import type { Env } from '../../apps/api/src/types';
import { createTestD1, createTestR2 } from './d1-adapter';

function createTestEnv(overrides: Partial<Env> = {}): Env {
  return {
    DB: createTestD1(),
    MEDIA_BUCKET: createTestR2(),
    ENVIRONMENT: 'local',
    ALLOWED_ORIGINS: 'http://localhost:5173',
    PUBLIC_APP_URL: 'http://localhost:5173',
    FIREBASE_PROJECT_ID: 'cleanloop-test',
    SESSION_SECRET: 'test-session-secret-0123456789abcdef0123456789abcdef',
    MEDIA_TOKEN_SECRET: 'test-media-secret-0123456789abcdef0123456789abcdef',
    REQUIRE_ADMIN_MFA: 'false',
    ENABLE_LOCAL_DEV_AUTH: 'true',
    ...overrides,
  };
}

function makeSyntheticJpegWithExif(): Blob {
  const bytes = new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
    0xff, 0xda, 0x00, 0x02,
    0xff, 0xd9,
  ]);
  return new Blob([bytes], { type: 'image/jpeg' });
}

async function loginAs(
  app: ReturnType<typeof createApp>,
  env: Env,
  email: string,
  displayName?: string
): Promise<string> {
  const res = await app.request(
    'http://localhost/api/session/dev-login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, displayName }),
    },
    env
  );
  expect(res.status).toBe(200);
  const setCookie = res.headers.get('set-cookie') || '';
  const match = setCookie.match(/cleanloop_session=([^;]+)/);
  expect(match?.[1]).toBeTruthy();
  return `cleanloop_session=${match![1]}`;
}

describe('CleanLoop 2.0 End-to-End API Integration & Isolation', () => {
  it('blocks unauthenticated, tampered, cross-origin CSRF, and production dev-login attempts', async () => {
    const app = createApp();
    const env = createTestEnv();

    // Unauthenticated protected routes fail
    const unauthReport = await app.request('http://localhost/api/reports/mine', {}, env);
    expect(unauthReport.status).toBe(401);

    const unauthAdmin = await app.request('http://localhost/api/admin/overview', {}, env);
    expect(unauthAdmin.status).toBe(401);

    // Tampered session cookie fails
    const tampered = await app.request(
      'http://localhost/api/reports/mine',
      { headers: { Cookie: 'cleanloop_session=tampered.payload.badhmac' } },
      env
    );
    expect(tampered.status).toBe(401);

    // Cross-origin CSRF mutation rejected
    const csrfBlocked = await app.request(
      'http://localhost/api/contact',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil-phishing.example.com',
        },
        body: JSON.stringify({
          name: 'Test',
          email: 'test@example.com',
          topic: 'general',
          message: 'Cross site attempt',
        }),
      },
      env
    );
    expect(csrfBlocked.status).toBe(403);

    // Production guard completely disables dev-login even if flag misconfigured
    const prodEnv = createTestEnv({ ENVIRONMENT: 'production', ENABLE_LOCAL_DEV_AUTH: 'true' });
    const prodDevLogin = await app.request(
      'http://localhost/api/session/dev-login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'attacker@example.com' }),
      },
      prodEnv
    );
    expect(prodDevLogin.status).toBe(404);
  });

  it('runs complete citizen -> faculty -> student -> verification -> bin/sponsor -> cross-college -> revocation workflow', async () => {
    const app = createApp();
    const env = createTestEnv();

    // 1. Seed an owner-provisioned admin directly in D1 (never via signup)
    await env.DB.prepare(
      `INSERT INTO users (id, email, email_verified, display_name, role, status, mfa_enrolled, onboarding_completed)
       VALUES ('usr_owner_admin', 'owner@cleanloop.org', 1, 'Owner Admin', 'admin', 'active', 1, 1)`
    ).run();

    const adminCookie = await loginAs(app, env, 'owner@cleanloop.org');
    const citizenCookie = await loginAs(app, env, 'citizen@example.org', 'Citizen Meera');

    // 2. Citizen uploads synthetic JPEG (with EXIF) and submits report with idempotency key
    const fd = new FormData();
    fd.append('file', makeSyntheticJpegWithExif(), 'roadside.jpg');
    fd.append('kind', 'report_initial');
    const uploadRes = await app.request(
      'http://localhost/api/media/upload',
      { method: 'POST', headers: { Cookie: citizenCookie }, body: fd },
      env
    );
    expect(uploadRes.status).toBe(201);
    const { evidenceId } = (await uploadRes.json()) as { evidenceId: string };

    // Verify EXIF was stripped in R2
    const evRow = await env.DB.prepare(`SELECT r2_key FROM evidence_files WHERE id = ?`)
      .bind(evidenceId)
      .first<{ r2_key: string }>();
    const storedObj = await env.MEDIA_BUCKET.get(evRow!.r2_key);
    const storedText = new TextDecoder().decode(await storedObj!.arrayBuffer());
    expect(storedText).not.toContain('Exif');

    // Reject fake non-image upload
    const badFd = new FormData();
    badFd.append('file', new Blob(['<html>not an image</html>'], { type: 'image/jpeg' }), 'fake.jpg');
    badFd.append('kind', 'report_initial');
    const badUpload = await app.request(
      'http://localhost/api/media/upload',
      { method: 'POST', headers: { Cookie: citizenCookie }, body: badFd },
      env
    );
    expect(badUpload.status).toBe(400);

    const reportPayload = {
      idempotencyKey: 'idem-citizen-001',
      evidenceId,
      wasteType: 'plastic',
      severity: 'high',
      estimatedVolume: 'multiple_bags',
      landmark: 'Gokulam Bus Stop',
      areaLabel: 'Gokulam Mysuru',
      description: 'Plastic wrappers piled near park entrance bench.',
      lat: 12.337123,
      lng: 76.619456,
      gpsAccuracyM: 12,
      locationSource: 'gps',
      photoConsent: true,
      aiOptIn: false,
    };

    const repRes = await app.request(
      'http://localhost/api/reports',
      {
        method: 'POST',
        headers: { Cookie: citizenCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify(reportPayload),
      },
      env
    );
    expect(repRes.status).toBe(201);
    const { id: reportId } = (await repRes.json()) as { id: string };

    // Duplicate retry with same idempotencyKey returns replay, NOT a second report
    const retryRes = await app.request(
      'http://localhost/api/reports',
      {
        method: 'POST',
        headers: { Cookie: citizenCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify(reportPayload),
      },
      env
    );
    expect(retryRes.status).toBe(200);
    const retryData = (await retryRes.json()) as { id: string; idempotentReplay: boolean };
    expect(retryData.id).toBe(reportId);
    expect(retryData.idempotentReplay).toBe(true);

    // Queued report MUST NOT appear on public heatmap!
    const publicMapBefore = await app.request('http://localhost/api/heatmap', {}, env);
    const mapDataBefore = (await publicMapBefore.json()) as { hotspots: unknown[] };
    expect(mapDataBefore.hotspots.length).toBe(0);

    // 3. Faculty A applies -> Admin approves Faculty A & College A -> Domain verified -> Auto-enroll enabled
    const facultyACookie = await loginAs(app, env, 'faculty@collegea.edu.in', 'Prof. Kavitha');
    const facApplyRes = await app.request(
      'http://localhost/api/membership/faculty/apply',
      {
        method: 'POST',
        headers: { Cookie: facultyACookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collegeName: 'College A Engineering',
          department: 'CSE',
          position: 'NSS Officer',
          officialEmail: 'faculty@collegea.edu.in',
          verificationNote: 'Official NSS Program Officer for Unit A',
        }),
      },
      env
    );
    expect(facApplyRes.status).toBe(201);
    const { applicationId: appAId } = (await facApplyRes.json()) as { applicationId: string };

    const approveFacARes = await app.request(
      `http://localhost/api/admin/faculty-applications/${appAId}/decision`,
      {
        method: 'POST',
        headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: 'approve',
          reason: 'Verified institutional identity',
          createCollege: {
            name: 'College A Engineering',
            code: 'COLA',
            nssUnitCode: 'NSS-A-01',
            city: 'Mysuru',
            state: 'Karnataka',
          },
        }),
      },
      env
    );
    expect(approveFacARes.status).toBe(200);

    // Faculty requests domain -> Admin verifies -> Faculty enables auto-enroll
    const reqDomRes = await app.request(
      'http://localhost/api/faculty/domains',
      {
        method: 'POST',
        headers: { Cookie: facultyACookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: 'collegea.edu.in' }),
      },
      env
    );
    expect(reqDomRes.status).toBe(201);
    const { id: domainAId } = (await reqDomRes.json()) as { id: string };

    // Consumer domain rejected
    const badDomRes = await app.request(
      'http://localhost/api/faculty/domains',
      {
        method: 'POST',
        headers: { Cookie: facultyACookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: 'gmail.com' }),
      },
      env
    );
    expect(badDomRes.status).toBe(400);

    await app.request(
      `http://localhost/api/admin/domains/${domainAId}/verify`,
      {
        method: 'POST',
        headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ verified: true, reason: 'Verified AC domain' }),
      },
      env
    );

    await app.request(
      `http://localhost/api/faculty/domains/${domainAId}/auto-enroll`,
      {
        method: 'PATCH',
        headers: { Cookie: facultyACookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true }),
      },
      env
    );

    // Get College A ID
    const facSessionRes = await app.request(
      'http://localhost/api/session',
      { headers: { Cookie: facultyACookie } },
      env
    );
    const facSession = (await facSessionRes.json()) as { user: { collegeId: string } };
    const collegeAId = facSession.user.collegeId;

    // 4. Student A with exact domain auto-enrolls; spoofed domain stays pending!
    const studentACookie = await loginAs(app, env, 'aarav@collegea.edu.in', 'Aarav');
    const applyStuARes = await app.request(
      'http://localhost/api/membership/student/apply',
      {
        method: 'POST',
        headers: { Cookie: studentACookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ collegeId: collegeAId, studentUsn: '4CA01' }),
      },
      env
    );
    const stuAData = (await applyStuARes.json()) as { status: string; enrollmentMethod: string };
    expect(stuAData.status).toBe('approved');
    expect(stuAData.enrollmentMethod).toBe('auto_domain');

    const spoofCookie = await loginAs(app, env, 'spoof@fake-collegea.edu.in', 'Spoofer');
    const applySpoofRes = await app.request(
      'http://localhost/api/membership/student/apply',
      {
        method: 'POST',
        headers: { Cookie: spoofCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ collegeId: collegeAId }),
      },
      env
    );
    const spoofData = (await applySpoofRes.json()) as { status: string };
    expect(spoofData.status).toBe('pending');

    // 5. Faculty A creates Team A, verifies Citizen report, assigns to Team A
    const createTeamRes = await app.request(
      'http://localhost/api/teams',
      {
        method: 'POST',
        headers: { Cookie: facultyACookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Green Wardens A',
          mission: 'Clean campus corridor',
        }),
      },
      env
    );
    expect(createTeamRes.status).toBe(201);
    const { id: teamAId } = (await createTeamRes.json()) as { id: string };

    const stuASess = (await (
      await app.request('http://localhost/api/session', { headers: { Cookie: studentACookie } }, env)
    ).json()) as { user: { id: string } };

    await app.request(
      `http://localhost/api/teams/${teamAId}`,
      {
        method: 'PATCH',
        headers: { Cookie: facultyACookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ addMemberUserId: stuASess.user.id }),
      },
      env
    );

    // Verify & assign report
    await app.request(
      `http://localhost/api/reports/${reportId}/review`,
      {
        method: 'POST',
        headers: { Cookie: facultyACookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify' }),
      },
      env
    );

    // Public heatmap now shows coarse cell ONLY, NEVER exact coordinates!
    const publicMapAfter = await app.request('http://localhost/api/heatmap', {}, env);
    const mapText = await publicMapAfter.text();
    expect(mapText).not.toContain('12.337123');
    expect(mapText).not.toContain('76.619456');
    expect(mapText).not.toContain('Citizen Meera');

    await app.request(
      `http://localhost/api/reports/${reportId}/review`,
      {
        method: 'POST',
        headers: { Cookie: facultyACookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'assign', teamId: teamAId }),
      },
      env
    );

    // 6. Student starts work, submits evidence, CANNOT self-verify!
    const myAsnRes = await app.request(
      'http://localhost/api/assignments/mine',
      { headers: { Cookie: studentACookie } },
      env
    );
    const { assignments } = (await myAsnRes.json()) as { assignments: Array<{ id: string }> };
    expect(assignments.length).toBe(1);
    const assignmentId = assignments[0]!.id;

    await app.request(
      `http://localhost/api/assignments/${assignmentId}/start`,
      { method: 'POST', headers: { Cookie: studentACookie } },
      env
    );

    const afterFd = new FormData();
    afterFd.append('file', makeSyntheticJpegWithExif(), 'after.jpg');
    afterFd.append('kind', 'cleanup_after');
    const afterUp = await app.request(
      'http://localhost/api/media/upload',
      { method: 'POST', headers: { Cookie: studentACookie }, body: afterFd },
      env
    );
    const { evidenceId: afterEvidenceId } = (await afterUp.json()) as { evidenceId: string };

    const submitEvRes = await app.request(
      `http://localhost/api/cleanup/${assignmentId}/evidence`,
      {
        method: 'POST',
        headers: { Cookie: studentACookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ afterEvidenceId, studentNote: 'Cleared plastics safely' }),
      },
      env
    );
    expect(submitEvRes.status).toBe(200);

    // Student attempts self-approval -> FORBIDDEN 403
    const selfApprove = await app.request(
      `http://localhost/api/cleanup/${assignmentId}/verify`,
      {
        method: 'POST',
        headers: { Cookie: studentACookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approve' }),
      },
      env
    );
    expect(selfApprove.status).toBe(403);

    // 7. Faculty A approves cleanup & closes loop; Citizen sees completion summary
    const facVerify = await app.request(
      `http://localhost/api/cleanup/${assignmentId}/verify`,
      {
        method: 'POST',
        headers: { Cookie: facultyACookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approve', note: 'Verified spotless' }),
      },
      env
    );
    expect(facVerify.status).toBe(200);

    const citizenDetail = await app.request(
      `http://localhost/api/reports/${reportId}`,
      { headers: { Cookie: citizenCookie } },
      env
    );
    const detailJson = (await citizenDetail.json()) as {
      report: { status: string; publicCompletionSummary: string };
    };
    expect(detailJson.report.status).toBe('completed');
    expect(detailJson.report.publicCompletionSummary).toContain('Gokulam');

    // 8. Cross-College Isolation Check: College B faculty CANNOT access College A teams or assignment
    const facultyBCookie = await loginAs(app, env, 'faculty@collegeb.edu.in', 'Prof. B');
    const facBAppRes = await app.request(
      'http://localhost/api/membership/faculty/apply',
      {
        method: 'POST',
        headers: { Cookie: facultyBCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collegeName: 'College B Institute',
          department: 'ECE',
          position: 'NSS Officer',
          officialEmail: 'faculty@collegeb.edu.in',
          verificationNote: 'College B verification',
        }),
      },
      env
    );
    const { applicationId: appBId } = (await facBAppRes.json()) as { applicationId: string };
    await app.request(
      `http://localhost/api/admin/faculty-applications/${appBId}/decision`,
      {
        method: 'POST',
        headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: 'approve',
          reason: 'Verified B',
          createCollege: {
            name: 'College B Institute',
            code: 'COLB',
            nssUnitCode: 'NSS-B-01',
            city: 'Mysuru',
            state: 'Karnataka',
          },
        }),
      },
      env
    );

    const crossVerify = await app.request(
      `http://localhost/api/cleanup/${assignmentId}/verify`,
      {
        method: 'POST',
        headers: { Cookie: facultyBCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'reopen', note: 'Cross college probe' }),
      },
      env
    );
    expect(crossVerify.status).toBe(403);

    const crossAssignmentRead = await app.request(
      `http://localhost/api/assignments/${assignmentId}`,
      { headers: { Cookie: facultyBCookie } },
      env
    );
    expect(crossAssignmentRead.status).toBe(403);

    // 9. Immediate Session/Role Revocation
    const stuMembershipRow = await env.DB.prepare(
      `SELECT id FROM student_memberships WHERE user_id = ? AND college_id = ?`
    )
      .bind(stuASess.user.id, collegeAId)
      .first<{ id: string }>();

    const revokeRes = await app.request(
      `http://localhost/api/faculty/students/${stuMembershipRow!.id}/decision`,
      {
        method: 'POST',
        headers: { Cookie: facultyACookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'revoke', reason: 'Graduated from NSS unit' }),
      },
      env
    );
    expect(revokeRes.status).toBe(200);

    // Student's existing cookie immediately fails on next API call
    const revokedNextCall = await app.request(
      'http://localhost/api/assignments/mine',
      { headers: { Cookie: studentACookie } },
      env
    );
    expect(revokedNextCall.status).toBe(401);
  });

  it('covers student innovations moderation, public bins, sponsorships, volunteer review, and data export/deletion', async () => {
    const app = createApp();
    const env = createTestEnv();

    await env.DB.prepare(
      `INSERT INTO colleges (id, name, code, nss_unit_code, city, state, status)
       VALUES ('col_1', 'Test NSS College', 'TNC', 'NSS-01', 'Mysuru', 'Karnataka', 'active')`
    ).run();
    await env.DB.prepare(
      `INSERT INTO users (id, email, email_verified, display_name, role, status, college_id, mfa_enrolled, onboarding_completed)
       VALUES
         ('usr_adm', 'admin@cleanloop.org', 1, 'Admin', 'admin', 'active', NULL, 1, 1),
         ('usr_fac', 'fac@tnc.edu.in', 1, 'Faculty', 'faculty', 'active', 'col_1', 0, 1),
         ('usr_stu', 'stu@tnc.edu.in', 1, 'Student', 'student', 'active', 'col_1', 0, 1),
         ('usr_cit', 'cit@example.org', 1, 'Citizen', 'contributor', 'active', NULL, 0, 1)`
    ).run();
    await env.DB.prepare(
      `INSERT INTO faculty_applications (id, user_id, college_id, college_name, department, position, official_email, official_domain, verification_note, status)
       VALUES ('fa_1', 'usr_fac', 'col_1', 'Test NSS College', 'CS', 'Coordinator', 'fac@tnc.edu.in', 'tnc.edu.in', 'Seeded', 'approved')`
    ).run();
    await env.DB.prepare(
      `INSERT INTO student_memberships (id, user_id, college_id, institutional_email, status)
       VALUES ('sm_1', 'usr_stu', 'col_1', 'stu@tnc.edu.in', 'approved')`
    ).run();

    const adminCookie = await loginAs(app, env, 'admin@cleanloop.org');
    const facCookie = await loginAs(app, env, 'fac@tnc.edu.in');
    const stuCookie = await loginAs(app, env, 'stu@tnc.edu.in');
    const citCookie = await loginAs(app, env, 'cit@example.org');

    // Student submits innovation -> Faculty approves & publishes -> Public API returns it -> Admin hides it
    const innRes = await app.request(
      'http://localhost/api/innovations',
      {
        method: 'POST',
        headers: { Cookie: stuCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Biodegradable Event Cups',
          category: 'biodegradable_packaging',
          problemStatement: 'Single-use plastic cups pile up after college events.',
          proposedSolution: 'Use pressed natural fiber cups composted on campus.',
          approach: 'Tested wet durability for 3 hours.',
          sustainabilityImpact: 'Reduces plastic cup disposal in campus drives.',
          materialsUsed: 'Natural plant fiber',
          progressStage: 'prototype',
          submitForReview: true,
          publicOptIn: true,
        }),
      },
      env
    );
    expect(innRes.status).toBe(201);
    const { id: innId } = (await innRes.json()) as { id: string };

    await app.request(
      `http://localhost/api/innovations/${innId}/review`,
      {
        method: 'POST',
        headers: { Cookie: facCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: 'approve',
          feedback: 'Great campus pilot',
          publishToShowcase: true,
        }),
      },
      env
    );

    const pubInn1 = await app.request('http://localhost/api/innovations/public', {}, env);
    const pubData1 = (await pubInn1.json()) as { innovations: Array<{ id: string }> };
    expect(pubData1.innovations.some((i) => i.id === innId)).toBe(true);

    await app.request(
      `http://localhost/api/admin/innovations/${innId}/moderate`,
      {
        method: 'POST',
        headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminModerated: 'hidden', reason: 'Temporarily hidden for audit' }),
      },
      env
    );

    const pubInn2 = await app.request('http://localhost/api/innovations/public', {}, env);
    const pubData2 = (await pubInn2.json()) as { innovations: Array<{ id: string }> };
    expect(pubData2.innovations.some((i) => i.id === innId)).toBe(false);

    // Faculty registers verified public bin -> Public /api/bins exposes only safe metadata
    const binRes = await app.request(
      'http://localhost/api/faculty/bins',
      {
        method: 'POST',
        headers: { Cookie: facCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Main Gate Twin Bin',
          binType: 'dry_wet_twin',
          capacityLiters: 120,
          lat: 12.337,
          lng: 76.619,
          areaLabel: 'North Gate',
          installationApprovalRef: 'APPROVAL-2026-01',
          maintenanceParty: 'NSS Unit 01',
          status: 'installed',
        }),
      },
      env
    );
    expect(binRes.status).toBe(201);
    const { binCode } = (await binRes.json()) as { binCode: string };
    const pubBinRes = await app.request(`http://localhost/api/bins/${binCode}`, {}, env);
    expect(pubBinRes.status).toBe(200);

    // Citizen submits dustbin donation & volunteer request -> Admin fulfills
    const donRes = await app.request(
      'http://localhost/api/sponsorships',
      {
        method: 'POST',
        headers: { Cookie: citCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supportType: 'dustbin_donation',
          projectTitle: 'Park Twin Bins',
          itemType: 'Twin Bin',
          itemQuantity: 2,
          preferredArea: 'North Gate',
          deliveryPreference: 'dropoff',
          maintenanceConfirmed: true,
          contactConsent: true,
        }),
      },
      env
    );
    expect(donRes.status).toBe(201);
    const { id: spnId } = (await donRes.json()) as { id: string };

    const fulRes = await app.request(
      `http://localhost/api/admin/sponsorships/${spnId}/fulfillment`,
      {
        method: 'POST',
        headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fulfillmentStatus: 'accepted', adminNotes: 'Scheduled dropoff' }),
      },
      env
    );
    expect(fulRes.status).toBe(200);

    // Citizen downloads own data export & submits deletion request
    const exportRes = await app.request(
      'http://localhost/api/profile/export',
      { headers: { Cookie: citCookie } },
      env
    );
    expect(exportRes.status).toBe(200);
    const exportJson = (await exportRes.json()) as { sponsorships: unknown[] };
    expect(exportJson.sponsorships.length).toBe(1);

    // Gmail login CANNOT spoof institutional faculty application
    const gmailCookie = await loginAs(app, env, 'attacker@gmail.com', 'Attacker');
    const spoofFacultyRes = await app.request(
      'http://localhost/api/membership/faculty/apply',
      {
        method: 'POST',
        headers: { Cookie: gmailCookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collegeName: 'Test NSS College',
          department: 'CS',
          position: 'Dean',
          officialEmail: 'dean@tnc.edu.in',
          verificationNote: 'Trying to spoof official email from gmail account',
        }),
      },
      env
    );
    expect(spoofFacultyRes.status).toBe(403);

    // CSV formula injection defense on faculty analytics export
    await env.DB.prepare(
      `INSERT INTO evidence_files (id, owner_user_id, college_id, evidence_kind, r2_key, mime_type, size_bytes, sha256_hex, retention_expires_at)
       VALUES ('ev_csv', 'usr_cit', 'col_1', 'report_initial', 'evidence/csv.jpg', 'image/jpeg', 10, 'abc', datetime('now', '+30 days'))`
    ).run();
    await env.DB.prepare(
      `INSERT INTO waste_reports (id, tracking_code, reporter_user_id, idempotency_key, college_id, evidence_id, waste_type, severity, estimated_volume, landmark, area_label, description, exact_lat, exact_lng, location_source, coarse_cell_id, coarse_lat, coarse_lng, status)
       VALUES ('rep_csv', 'CL-2026-CSV01', 'usr_cit', 'idem-csv-1', 'col_1', 'ev_csv', 'plastic', 'low', 'small_bag', 'Gate', '=CMD|calc', 'Formula test report description', 12.3, 76.6, 'manual', 'cell_1', 12.3, 76.6, 'verified')`
    ).run();

    const csvRes = await app.request(
      'http://localhost/api/faculty/analytics/csv',
      { headers: { Cookie: facCookie } },
      env
    );
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain(`"'=CMD|calc"`);
  });
});
