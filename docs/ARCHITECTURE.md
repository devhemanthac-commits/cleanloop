# CleanLoop 2.0 — System Architecture & Security Flow

> **Tagline**: Small actions. Cleaner communities.  
> **Mission**: An NSS project that actually creates a real, measurable impact.

## 1. High-Level Cloud Architecture

CleanLoop 2.0 runs on a single primary edge-native stack to eliminate multi-cloud media duplication, reduce cost, and keep latency low on mobile networks across India.

```mermaid
flowchart TB
    User["Citizen / NSS Student / Faculty / Admin\n(Mobile-First React + Vite SPA)"]
    Auth["Firebase Authentication\n(Google Sign-In, Verified Email, Password Reset, Admin MFA)"]
    Pages["Cloudflare Pages\n(Static Frontend + PWA Shell)"]
    Worker["Cloudflare Worker API (Hono + Zod)\nEdge Routing, AuthN/AuthZ, State Machine, Rate Limit"]
    D1[("Cloudflare D1 (SQLite)\nUsers, Colleges, Domains, Reports, Teams,\nAssignments, Bins, Innovations, Audits")]
    R2[("Private Cloudflare R2 Bucket\nEXIF-Stripped Evidence & Proof Media\n(Zero public bucket access)")]
    AI["Cloudflare Workers AI (Optional)\nAdvisory Waste Screening Only"]
    Queues["Cloudflare Queues (Optional Paid)\nAsync Media/Digest Jobs w/ Inline Fallback"]

    User -->|HTTPS| Pages
    User -->|Sign-In / Verify Email| Auth
    User -->|HTTPS + HttpOnly Cookie / CSRF| Worker
    Worker -->|Verify RS256 JWKS| Auth
    Worker -->|Parameterized SQL| D1
    Worker -->|Private Put/Get via HMAC Expiring URLs| R2
    Worker -->|Opt-In Advisory Only| AI
    Worker -.->|WaitUntil / Queue| Queues
```

## 2. Waste Report & Cleanup State Machine

Every report lifecycle transition is enforced centrally on the server (`packages/shared/src/state-machine.ts`) inside transaction-safe D1 updates and recorded in `report_status_events`.

```mermaid
stateDiagram-v2
    [*] --> queued: Citizen / User Submits Report (idempotency_key)
    queued --> verified: Faculty/Admin Approves
    queued --> rejected: Faculty/Admin Declines (reason required)
    queued --> duplicate: Faculty/Admin Marks Duplicate (target ID)
    verified --> assigned: Faculty/Admin Assigns NSS Team
    assigned --> in_progress: Assigned Team Student Starts Work
    in_progress --> evidence_submitted: Student Submits Before/After Evidence
    evidence_submitted --> completed: Faculty/Admin Verifies Completion (never Student)
    evidence_submitted --> in_progress: Faculty Requests Revisions
    evidence_submitted --> reopened: Faculty Declines Evidence
    completed --> rechecked: Faculty Logs Follow-up Inspection
    completed --> closed: Faculty/Admin Closes Loop
    completed --> reopened: Faculty/Admin Reopens Recurrence
    rechecked --> closed: Faculty/Admin Closes Loop
    rechecked --> reopened: Hotspot Recurred
    reopened --> assigned: Faculty Reassigns Team
    reopened --> closed: Faculty/Admin Closes
```

## 3. Privacy, Identity & Multi-College Isolation Boundaries

1. **Identity & Role Enforcement**:
   - Selecting a role on `/get-started` only sets onboarding navigation intent. Every new account starts as `contributor` in D1.
   - **NSS Student** auto-enrollment triggers **only** when: `email_verified === true`, the normalized exact email domain matches a `verified = 1` row in `college_domains`, and `auto_enroll_students = 1` is enabled by that college's verified faculty. Substring/suffix matches and consumer domains (`gmail.com`, etc.) are strictly rejected.
   - **NSS Faculty** accounts require an explicit `faculty_applications` submission approved by a system owner `admin`.
   - **Admin** accounts are provisioned exclusively via owner database scripts (`scripts/create-admin.ts`), accessed via `/admin/login`, never via self-service signup or domain matching.
2. **Cross-College Tenant Isolation**:
   - Faculty and Student endpoints read `user.college_id` strictly from the verified server session + D1 `users` / `student_memberships` records — never from request headers or client parameters.
   - Cross-college access to student rosters, teams, cleanup assignments, private evidence, and analytics fails with `403 Forbidden`.
   - Role revocation marks `student_memberships.status = 'revoked'` / downgrades `users.role` and revokes active `sessions`, taking immediate effect on the next API request.
3. **Media & Location Privacy**:
   - Images are compressed client-side and stripped of EXIF metadata (via canvas re-encoding on client + binary magic-byte inspection `JPEG`/`PNG`/`WebP` <= 5 MB on server).
   - Media is stored in **private R2** under non-guessable keys and served solely through `/api/media/:id?token=<HMAC_EXPIRING_TOKEN>` after verifying user authorization.
   - Public `/map` and `/api/heatmap` return **only** coarse snapped grid cells (`~400m` grid via `snapToCoarseGrid`) for verified/active/resolved reports and confirmed `public_bins`. Exact coordinates, reporter IDs, private evidence keys, and student details are never included in public payloads.
