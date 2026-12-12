# CleanLoop: instructions and rebuild prompts

CleanLoop helps residents report waste and helps NSS students and coordinators act on verified reports. It is not a municipal authority, emergency service, or photo-authentication service. This file is safe to share: local configuration and deployment credentials belong outside the repository.

## How to work here

- If the repository already has working modules, read the source, migrations, tests and release instructions first. Extend the smallest safe slice; do not replace working code just to match a preferred framework. If starting from an empty repository, use the phases below and deliver one working vertical slice first.
- Before editing, identify which environment is active, what data it can reach, and what the requested change does to permissions and privacy. Use synthetic fixtures and isolated bindings. Do not use production data or a real account for automated tests.
- Work through reversible blockers yourself. Verify the change from the route or UI the user actually uses. Distinguish inspected, tested, preview-deployed and public-live results. Say what you could not verify. Do not publish, migrate user data, enable real photo intake, register real colleges, or contact people without explicit authorization.
- Preserve applied migration files. Add forward migrations, test upgrades from representative synthetic state and document rollback or recovery. Do not describe rolling back application code as undoing a database migration.
- Keep source and build output free of credentials, tokens, opaque deployment IDs, reports, evidence, database files and real user or institution records. Use placeholder hostnames, bindings and users. Do not print secrets, exact private coordinates, invite URLs or regulated data to console logs or API error messages.

## Copy/paste: full rebuild

> Build a mobile-first CleanLoop web app using accessible HTML/CSS and browser JavaScript, a Cloudflare Worker, D1 for records, private R2 for evidence, a queue for background triage, and scheduled jobs for map snapshots. Use English as source copy and support full-interface switching between English, Kannada, Hindi, Marathi, Gujarati and Bengali. If a working codebase is present, audit and extend it instead of rebuilding it.
>
> Start with a complete synthetic-data test flow: a resident opens the app on an Android-size screen, chooses or takes a photo, drops a pin or opts into device location, previews what will be stored, submits once, and tracks the private report. A campus-authorized coordinator then inspects the evidence, verifies or declines the report, and sees the verified report appear in the coarsened map. A separately authorized NSS student sees only assigned work and submits cleanup evidence; the assigned coordinator records the outcome. Add a separate audited administrator shortcut for confirmed direct publication, not a bypass for regular members.
>
> Implement Google OAuth with server-side token and session validation. Identity and authorization are separate: an account is a community member until a scoped, valid invitation or an explicit operator role applies. Evidence stays private and is never part of public map responses. Cloudflare photo screening is optional, requires explicit consent, and indicates waste relevance/category only. Nothing AI returns verifies a location, a photo’s origin or genuineness, or a report. Always keep manual review available.
>
> Add durable hotspot histories, staff observations and cautious cause suggestions; geospatial NSS matching with deterministic boundaries; student cleanup and bin proposals; zone adoption and inspections; registered bins with public-safe QR links; cost-based placement estimates; and localized staff exports and printable draft summaries. Keep the government portal outside this MVP. Do not invent service hours, official certificates, existing integrations or a production deployment. Finish with reproducible tests, a clean environment example, a release checklist and an evidence-based status report.

## Copy/paste: phase prompts and acceptance gates

### 1. Phone UX and six-language interface

> Build or update Explore, Report waste, My reports, My cleanup work, Review, Zones and bins, and Account. Show actions appropriate to the current role; enforce role checks on the server too. Localize app-owned labels, including errors, form validation, upload progress, empty states, decisions, statistics, accessibility labels, map controls and staff print/CSV text. Use one source catalog and a safe language whitelist. Apply changes without reloading or clearing input; persist the choice on the device. Do not translate raw user notes, labels supplied by map providers, proper names or machine-facing GeoJSON keys. Render variable values safely and keep them independent of their labels.

**Gate:** Exercise all six languages, a populated and error state, a report draft during a language switch, and switching back to English. At 320 px and 390 px widths, check wrapping, horizontal overflow, touch targets, visible focus, status announcements and reduced motion. Test translation key parity and dynamic templates, not just the menu.

### 2. Sign-in, sessions and role isolation

> Implement Google OAuth on the intended HTTPS origin with an exact allowlisted callback. Validate a one-time state tied to the browser and verify the provider response and ID token, including signature, issuer, audience, expiry, nonce and verified email. Identify administrators by explicitly configured provider subject, not email/domain inference. Use opaque, expiring server sessions and Secure, HttpOnly cookies on HTTPS. Protect mutations against cross-origin requests and bind one-time invites to intended role, college and recipient email. Administrators may bootstrap college/faculty enrollment; faculty can invite students only for their own college. Generate invitation links without sending messages.

**Gate:** Test sign-in, sign-out, invalid or replayed state, wrong recipient, reused/expired invitation, direct role-confusion attempts, and cross-college reads and writes with two synthetic campuses. Test a real browser OAuth round trip separately before launch. No demo-role login or sample route in the public build.

### 3. Report form, camera and evidence storage

> Provide both Android camera capture and photo picker, consent before uploading, a photo preview, a pin selector and opt-in GPS with denial/manual fallback. Encode a size-bounded JPEG with metadata removed; reject invalid or oversized input server-side. Make repeat uploads idempotent with a per-submission reference, keep sessions/drafts independent, and allow users to resume manually saved drafts after closing the page. Keep R2 private; use authenticated evidence reads with role, ownership and campus checks. Do not upload a saved draft automatically or claim the ordinary app works fully offline. Avoid placing photos, exact locations or person details into public URLs, errors or cached responses.

**Gate:** Test invalid image, size limit, GPS denied, cancelled camera, dropped connection, duplicate retry, reload, expired draft, and denied direct evidence access. On a physical Android device, verify camera/picker, permission denial, weak-network retry and draft restore; report the device/browser and evidence actually tested.

### 4. AI screening boundaries

> Offer optional photo precheck only after opt-in. Send the selected image for a narrow waste relevance/category response; do not send coordinates, notes, names or account metadata with the image. Constrain outputs to allowed labels, enforce timeouts and limits, verify a preview gateway’s authorization if one is used, and bind results to the exact submitted image. When the model is uncertain, unavailable, or flags an image as unrelated, provide an explicit human-review path. Do not automatically send non-opted-in images to an AI provider or train a model on evidence.

**Gate:** Verify exact-image binding, no call without consent, bounded model response handling, duplicate request behavior, expiry, a timeout, quota limits and the human-review fallback. Never claim that AI proves a photo is authentic, that a waste site exists, or that a report is verified.

### 5. Public map, NSS work and prevention

> Separate exact report coordinates used for authorized work from approximate public map cells. Post only eligible verified data, keep the map’s scheduled half-hour refresh, and preserve a distinct logged admin-confirmed publication path. Match reports to active NSS service areas by location and a deterministic tie rule; don’t auto-assign outside service areas. Model report status and role permissions explicitly. Keep student-led proposals separate from staff decisions. Approved bin proposals become public pins only after confirmed installation. Keep durable hotspot profiles, recurrence and field-observation records, adopted zones with overlap safeguards, bin inspections, and exportable but appropriately scoped summaries. Explain that the placement tool models coverage and that before/after counts do not demonstrate causation.

**Gate:** Test unauthorized mutations, campus boundaries and ties, pending or rejected items not appearing on the map, stable snapshots and deduplication, staff verification, one-time approvals, evidence submission, zone overlap, approved-but-uninstalled bins, cost limits and sparse before/after data. Public map, bin QR and data exports must not expose private evidence or identities. Draft printables are not signed certificates and must not derive volunteer hours from report counts.

### 6. Local verification

> Keep automated tests reproducible with synthetic fixtures and an in-memory D1/SQLite and R2 adapter. Keep that adapter in this repository at support/local-adapter.mjs so a fresh clone can run the tests independently. Add contract tests for roles and evidence, integration tests for the report lifecycle and localized printable/CSV output, and a mobile browser smoke test for the actual user flow. Run tests from a clean checkout with the documented Node version. Report pass/fail and any untested hardware or external sign-in steps.

Existing check entry points where present:

```sh
node --test *.test.mjs
node scripts/build.mjs
node scripts/validate-artifact.mjs
node scripts/test-preview.mjs
```

The preview smoke test is not proof of Android camera access, real OAuth configuration, correct production bindings or permission to launch. Check those separately.

### 7. Cloudflare release, with preview and public kept separate

> Review the production entry point and Cloudflare configuration template before provisioning. Use separate Worker, D1, R2 and queue resources from the private test and legacy deployments. Use an exact production HTTPS origin, correct OAuth callback, secrets configured directly in the deployment service, disabled demo accounts, and guarded evidence intake disabled by default. Rehearse forward migrations and recovery with synthetic data, confirm private evidence storage and two-campus scoping, and independently validate browser OAuth and physical Android performance. Confirm what is preserved, what must be migrated, and the recovery route before requesting a public cutover. Do not silently reuse one environment’s database, identities, credentials, preview bypass or photo objects.

**Gate:** No authorized launch without an operator, decisions on disclosure/retention/deletion, and explicit approval to turn on real intake and change public routing. Keep prior public traffic unchanged until these gates pass. After an authorized deployment, verify the exact destination with public-safe health and actual-browser smoke checks; do not report a pending deploy as live.

### Separate future prompt: government portal

> Design, but do not deploy or open access to, a separate government/municipal portal. Begin with aggregate-only trends and approved summaries, independent authorization, explicit access governance and auditing. Do not reuse preview test roles, inherit school permissions, or copy individual reports, evidence, names or exact locations. If future municipal workflows need more than public-safe data, document the purpose, minimization, approvals, retention, deletion and access-review process before adding any such fields or integrations.

**Gate:** Scope independently and prove aggregate access only, no evidence or role leakage, and revocable permissions. Do not claim a government partnership or send invites.
