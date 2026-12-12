# CleanLoop: system design and pilot plan

CleanLoop turns reports of recurring waste into work that a college’s National Service Scheme (NSS) unit can review, assign, complete and check again. Residents can follow their own report status and find approximate verified hotspots or registered bins on a shared map. The map is a planning aid, not a public complaint feed.

## Current status and boundaries

The owner-private preview uses test accounts, illustrative reports and sample photos. It demonstrates the proposed workflow, but does not enroll real students or open evidence intake to the public. A separate existing public site has its own accounts and data; no migration or public rollout of this build has been completed. The next production entry point disables demonstration accounts and blocks photo intake until its identity, storage, queue and approval settings are in place.

## Components and data flow

| Component | Job |
| --- | --- |
| Browser app | Displays the map, accounts, report status and role-specific tools. A report can start with the camera or a photo picker and a manually selected pin; device location is optional and requested only when used. Expiring device drafts can be reopened and submitted manually. |
| Worker API | Validates reports, checks permissions, routes eligible reports to a responsible NSS unit, and records decisions. Duplicate retries with the same submission key return the existing report rather than creating another one. |
| D1 database | Stores accounts, college scopes, invites, report references, workflow history, public map snapshots and planning records. |
| Private R2 storage | Holds the before and after photos. Evidence is streamed through an authorized API, not exposed at public bucket URLs. |
| AI screening and manual queue | A resident can opt into a Cloudflare image relevance check before submission. Human decisions still control verification. The preview uses an in-process queue adapter; the production configuration specifies a managed queue and background screening without AI for non-opted-in submissions. |
| Map and planning | Staff verification contributes to a coarse-cell hotspot snapshot. Ordinarily snapshots are refreshed at most once per eligible half-hour window, and the map version changes only if its visible content changes. A separate audited admin confirmation can add a new coarse cell immediately. Staff tools use historical observations to compare sites and coverage. |
| Interface and exports | English, Kannada, Hindi, Marathi, Gujarati and Bengali are supported in the interface; staff-facing printable and CSV exports can use the selected language. User-entered text and third-party basemap labels are not automatically translated. |

```mermaid
flowchart LR
    R["Resident browser"] -->|"Photo, pin and explicit storage consent"| W["Worker API"]
    R -->|"Separate optional photo check"| S["Image relevance screening"]
    S -->|"Status and category only"| W
    N["NSS student or coordinator"] -->|"Scoped workspace"| W
    A["Administrator"] -->|"Audited review or confirmation"| W
    W --> D[("D1: records and decisions")]
    W --> P[("Private R2: evidence")]
    W --> Q["Review queue"]
    Q --> N
    D -->|"Eligible observations only"| H["Approximate map snapshot"]
    H --> R
    D -->|"Scoped historical records"| T["Staff planning and reports"]
```

### Roles and college routing

- **Resident:** submits a report, tracks only their own report status and uses the shared map. Photos are not displayed in the resident report history.
- **NSS student:** sees assigned cleanup work and can submit follow-up evidence, propose interventions or adopt zones through the unit’s workflow.
- **NSS coordinator:** reviews reports and evidence within their college's scope, manages eligible student invitations, and makes or records cleanup, installation and inspection decisions.
- **Administrator:** manages colleges and their service areas, handles reports without a matching unit and can publish a personally confirmed observation with an audit reason. An ordinary queued submission cannot be silently promoted by resubmitting its key through the direct-publication route.

An adopted zone is checked first when routing a report. Outside those zones, the matching logic selects the nearest eligible active college service area. A matching email domain is not sufficient authorization: student and coordinator roles require a valid invitation and a verified account. Production administrator access is bound to the identity provider’s configured subject identifier.

### Logical data model

These are application concepts, not a database migration or a list of physical table names. An evidence record in the diagram represents a reference to a private object, not a relational table containing image bytes.

```mermaid
erDiagram
    COLLEGE o|--o{ ACCOUNT : scopes
    COLLEGE ||--o{ INVITATION : issues
    COLLEGE o|--o{ REPORT : reviews
    ACCOUNT ||--o{ REPORT : submits
    ACCOUNT o|--o{ REPORT : assigned_to
    REPORT ||--|{ EVIDENCE_OBJECT : references
    REPORT ||--o{ REVIEW_EVENT : records
    REPORT ||--o{ INTERVENTION_PROPOSAL : inspires
    HOTSPOT o|--o{ REPORT : groups
    HOTSPOT ||--o{ FIELD_OBSERVATION : tracks
    COLLEGE ||--o{ ADOPTED_ZONE : manages
    ADOPTED_ZONE ||--o{ ZONE_CHECK : records
    BIN ||--o{ BIN_INSPECTION : receives
```

### Report state machine

```mermaid
stateDiagram-v2
    [*] --> Queued : Resident submits
    [*] --> Verified : Administrator confirms and audits
    Queued --> Verified : Staff verifies
    Queued --> Rejected : Staff rejects
    Queued --> Duplicate : Staff merges into eligible nearby report
    Verified --> Assigned : Staff assigns cleanup
    Assigned --> Assigned : Staff reassigns
    Assigned --> EvidenceSubmitted : Assignee submits after-photo
    EvidenceSubmitted --> Completed : Staff confirms completion
    Completed --> Closed : Staff records follow-up once due
    Completed --> Verified : Staff reopens
    Closed --> Verified : Staff reopens
```

Rejection or deduplication does not add a map observation. Cleanup completion starts a seven-day follow-up window; closing it requires staff action once due. The separate screening status can change without advancing the report. Pending student cleanup or bin proposals likewise do not publish anything: staff approval and, for bins, confirmed installation are distinct steps.

## AI, privacy and reliability choices

- **AI is an optional aid, not proof.** It screens for apparent waste relevance and category; it cannot establish authenticity, capture time, location, ownership or risk. The opt-in request sends the image for screening, not the pin or note. An unavailable or uncertain result can still go to staff. An unrelated result calls for replacing the image or explicitly requesting human review.
- **Minimize evidence exposure.** The browser prepares a JPEG and removes embedded metadata; the app checks the upload and keeps evidence in private storage. Names, original photos, notes and exact report pins do not belong in the shared map feed. The public map does show exact registered bin locations, which should be confirmed public assets. Avoid faces, number plates, home addresses and hazardous-waste handling even in the preview.
- **Make the numbers modest and explainable.** The map counts distinct days with eligible reports in a coarse location cell. The bin simulator ranks uncovered, verified site-days under chosen budget and distance assumptions; a candidate is not an approved installation site. Recurrence and before/after comparisons are descriptive. More reports may reflect better reporting, and no reports do not prove no waste.
- **Keep browsing and evidence separate.** The shared basemap comes from a third-party map provider. The provider can receive ordinary tile requests for the viewed area. The app does not collect continuous background location. A local draft can be retained for up to 24 hours for resumption; that is not automatic sync or a full offline mode. The draft expiration is checked when reopening rather than promising immediate device erasure.
- **Keep changes auditable.** Staff decisions include a reason, report transitions and their audit entries are written together, and the map output is versioned. Untrusted input is validated at the server; the UI is not the source of authorization.

## Implemented ideas and next steps

| Demonstrated or implemented in the private build | Still to do before relying on it with real participants |
| --- | --- |
| Report submission, same-device draft resumption, scoped review, cleanup assignment, after-photo evidence and follow-up. | Test the full flow on physical Android, including permission denial, slow networks, retry, accessibility and long translations. |
| College test roles, invitations, service areas, adopted zones and coordinator-scoped actions. | Configure production Google OAuth for the final HTTPS origin. Test authorized accounts and cross-college isolation with two approved test colleges. |
| Verified hotspot history, field observations, recurrence tracking, bin placement estimates and before/after comparisons. | Validate assumptions with field visits; gain site authorization and name a collection and maintenance owner before installing a bin. |
| Bin registry and inspection log, local QR label generation, staff-only printable draft reports and data exports. | Agree on who can export what, and test audit, access revocation and deletion. A printed draft is not a certificate and does not certify volunteer hours. |
| Public viewing of coarse hotspot cells and registered bins within the intended map design. | Decide approved map precision and disclosures with pilot partners. Government access, sponsor payments, outreach and migration are outside this release. |

### Release gates

1. **Separate the environments.** Provision staging and production bindings independently, apply migrations in order, verify storage isolation and test rollback without changing the existing public site.
2. **Verify authentication and permissions.** Test sign-in at the final origin, invitation expiry and reuse, session behavior, least-privilege roles, and cross-college access. Demonstration identities and photo routes must remain disabled by default in production.
3. **Agree on real-data handling.** Approve evidence intake, privacy notice, retention and deletion, access review, and incident ownership with the college. Check exactly what the map, AI request, logs and exports expose.
4. **Run a narrow pilot.** Use approved accounts, a defined service area and an identified escalation contact. Track turnaround, successful and duplicate submissions, completed follow-ups and evidence access issues. Review feedback before widening eligibility or discussing any data migration.
