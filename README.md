# CleanLoop

CleanLoop helps communities report waste and track what happens after they report it.  
NSS students and coordinators use the same app to verify hotspots, organize cleanups, and plan bin placement.

**[Open CleanLoop](https://cleanloop-community.pages.dev/)**. The live service uses verified Google or email sign-in, saves reports to Cloudflare D1, and restricts original photos to authorized reviewers. Optional Workers AI screening checks whether the photo is relevant to waste; staff make the final decision. The live site has no test accounts or sample reports.

![CleanLoop home screen with report and cleanup tracking actions](docs/screenshots/home.jpg)

## What CleanLoop does

- **Report waste:** Take a photo with the in-app camera or choose an existing photo, add a location using GPS or a map pin, and send it for review. You can save a draft on the device and submit it later; it never uploads itself.
- **Track cleanup:** Residents see their own report status and completion date, without seeing evidence photos. NSS coordinators can review reports in their scope, assign cleanups, and review before-and-after evidence.
- **Explore the shared map:** See approximate areas for verified hotspots and confirmed public bins. A separate administrator publishing flow requires deliberate confirmation and a recorded reason.
- **Organize local work:** NSS students can propose cleanup projects or adopt zones. Coordinators can review proposals, log inspections, and manage the confirmed-bin registry. Public bin labels link to the bin rather than to private records.
- **Plan and document:** Compare estimated bin coverage and review recurrence data. Export aggregate data or prepare printable NSS drafts. Coverage estimates are not installation approvals, before/after counts do not prove causation, and drafts are not signed certificates.

The interface supports **English, Kannada, Hindi, Marathi, Gujarati, and Bengali**. The language picker changes interface text without reloading the page. User-entered notes and names are kept as written.

![CleanLoop report screen with photo and location controls](docs/screenshots/report.jpg)

## Run locally for development

Requires **Node.js 22.13 or newer**. From the repository root:

```bash
node scripts/serve-local.mjs
```

Open the loopback URL printed in the terminal. No Cloudflare account, Google credentials, or real student data is needed for the local demo. From **Account**, use the generated test roles to switch between **Community member**, **NSS student**, **NSS coordinator**, and **Administrator**. These test roles are for local use only and are not a way to sign into production.

A short demo: submit a sample photo and location as a community member, switch to a coordinator or administrator to verify it, then switch back to check **My reports**. The shared map shows only eligible verified changes at the next eligible checkpoint; the report status updates when the review is saved.

The local app binds only to port 8789 on loopback. To reset the synthetic demo, stop the server and remove the local, git-ignored `.local-data/` folder.

Run the automated tests from the repository root:

```bash
node --test *.test.mjs pages-production/pages.test.mjs
```

## Privacy and deployment

- **Photos and location:** GPS is requested only when you ask the app to use it. Evidence and exact report pins are kept out of the shared map. Use synthetic photos and locations in local and private preview environments.
- **AI photo check:** When configured, the optional check sends the photo to Cloudflare with opt-in, without the report pin or note. It estimates whether the photo shows waste; it does not establish authenticity, date, location, or whether a cleanup happened. An unavailable check does not block human review.
- **Access:** Public, student, coordinator, and administrator permissions are enforced separately. Saved profile details are displayed under Account; the setup questions return only after choosing **Edit profile**. Anyone can add an optional college name to their profile for grouping; it never grants access. Only administrators can create college invitations. A campus email alone does not grant NSS or administrator access.
- **Release boundary:** Production and development use separate storage and authentication. Public users cannot use development roles; local demo data never migrates to the live service. This repository does not include production credentials, photos, or records.

## Repository guide

| Path | Purpose |
| --- | --- |
| [`public/`](public/) | Web UI, reporting and mapping flows, language catalogs, and sample assets |
| [`worker.mjs`](worker.mjs) and root modules | API, role checks, reporting, planning, and screening |
| [`drizzle/`](drizzle/) | Ordered database migrations |
| [`scripts/`](scripts/) and [`support/local-adapter.mjs`](support/local-adapter.mjs) | Local server, packaging, and local test adapters |
| [`pages-production/`](pages-production/) | Live Pages runtime, Firebase bridge, private evidence and release checks |
| [`prototype/`](prototype/) | Earlier browser-local prototype adapter |
| [`demo/`](demo/) | Earlier short, synthetic walkthrough |
| `*.test.mjs` | Automated workflow, privacy, deployment-guard, and translation tests |

See [PLAN.md](PLAN.md) for the project plan, [DEPLOY.md](DEPLOY.md) for deployment and release checks, and [CLAUDE.md](CLAUDE.md) for contributor guidance.
