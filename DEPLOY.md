# Deploy CleanLoop

## Current production: Cloudflare Pages

The production URL is **[cleanloop-community.pages.dev](https://cleanloop-community.pages.dev/)**. This build uses Firebase Authentication, Pages Functions in advanced mode, a fresh D1 database, and optional Workers AI. It contains no demo roles or fixtures. The database stores original photos as private, size-limited BLOBs because R2 is not enabled on this account. Only scoped reviewers can read original evidence. An uploaded photo is limited to 1.5 MB; a database trigger caps evidence storage at 100 MB; evidence expires from reads after 30 days and is purged in bounded maintenance runs.

### Build and deploy the production Pages release

1. Use a Firebase web app with Google and verified email enabled, and authorize the exact production hostname in Firebase. Use the web client configuration only, not Admin SDK credentials. Save the filled configuration module outside the Git checkout; see [the example](pages-production/firebase-config.example.js).
2. Run `node --test *.test.mjs pages-production/pages.test.mjs` and `node scripts/build-pages-production.mjs /path/to/firebase-config.js`.
3. Create an **empty** D1 database and bind it as `CL_PROD_DB` in the Pages project's production environment. Never reuse the old sample-report database. The deployed code applies the core repository migrations, production media tables, and separate college-profile migration in bounded batches on startup; only an empty database should be attached to this initial release. Verify initialization via `GET /api/production-status`.
4. Set `AUTH_ORIGIN` to the exact HTTPS Pages origin without a trailing slash. Put the owner's verified Google sign-in email in the encrypted `CLEANLOOP_OWNER_EMAIL` setting. No email domain grants staff access. Set `CLEANLOOP_INTAKE=closed` for the first deployment. Enable the `AI` binding and `CLEANLOOP_AI_ENABLED=1` only if using the opt-in Cloudflare check; otherwise leave AI off.
5. ZIP the **contents** of `dist/pages-production/`, keeping `index.html` and `_worker.js` at the root. Use the production **Create deployment** option for the Direct Upload Pages project. Do not copy a signed preview, test credentials, sample photos, or SQLite files into this archive.
6. Check the exact live origin, wait for schema readiness, and verify real sign-in, admin scope, and anonymous 401/403 responses. Verify the test-login and sample-photo URLs are absent. On HTTPS, check that Take photo asks for camera permission and does not open a file chooser. Confirm that closing the camera ends the video stream and Choose a photo still opens the picker. Set `CLEANLOOP_INTAKE=open`, redeploy the verified archive, and test the live form. If needed, close intake again and redeploy; a code rollback does not restore or delete data.

Pages supports the [binding types](https://developers.cloudflare.com/pages/functions/bindings/) used here. See [Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) and [Firebase token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens) for the associated provider workflows.

## Earlier environments and the standalone Worker alternative

## What has actually run

| Environment | What ran | What that does not establish |
| --- | --- | --- |
| Earlier Cloudflare Pages pilot | An earlier app ran on Cloudflare Pages with Firebase Authentication. | That deployment is not the Worker in this repository. Its login configuration and database are not reused by these steps. |
| Owner-private preview | The later Worker replica ran behind an owner-only preview gate, with D1 (`DB`) and private R2 evidence storage (`PHOTOS`). It used synthetic accounts and fixtures. The optional photo pre-check used a separate, signed Cloudflare Workers AI gateway. | The test-role shortcuts and fixture data are not suitable for public access. Preview infrastructure, credentials, and gateway access are not distributed. |
| Standalone Worker in this repository | `production.mjs` and `wrangler.production.toml.example` provide a reproducible release candidate. The production entry point turns off synthetic sign-in, rejects sample-photo URLs, and starts with real evidence intake disabled. | This config has not been deployed and verified as the public production service. Live Google OAuth, service bindings, triggers, privacy controls, and rollout still need validation on the target account. |

The standalone Worker uses a **Google OAuth web client**, not Firebase. Its optional Llama pre-check can use a native Workers AI binding instead of the preview's private gateway.

## Full prototype on Cloudflare Pages

The earlier browser-only prototype is available at **[cleanloop-prototype.pages.dev](https://cleanloop-prototype.pages.dev/)**. Cloudflare Pages serves the full six-language interface and static runtime assets. The same application modules and eight SQL migrations run against a temporary SQLite database in a dedicated browser Web Worker, using [sql.js](https://github.com/sql-js/sql.js). Test sign-in, the report queue, review, planning and map state behave locally. The Pages project has **no** deployed API, D1/R2 binding, Google/Firebase sign-in, or hosted AI. Map tiles are fetched from the map provider, but report and photo contents are not sent to a backend. Refresh resets submitted test reports; an explicitly saved draft can remain on the device.

To reproduce the Pages build from the repository root (Node.js 22.13+):

```sh
mkdir -p /tmp/cleanloop-sql
npm pack sql.js@1.13.0 --pack-destination /tmp/cleanloop-sql
tar -xzf /tmp/cleanloop-sql/sql.js-1.13.0.tgz -C /tmp/cleanloop-sql
node scripts/build-browser-prototype.mjs /tmp/cleanloop-sql/package
cd dist/prototype
zip -r ../cleanloop-prototype.zip .
```

In Cloudflare **Workers & Pages**, use **Create application → Continue to Pages → Drag and drop your files** to create a Direct Upload project, or create a new production deployment in the existing Direct Upload project. Upload the ZIP, with **`index.html` at its root**, then select **Deploy site**. Do not upload the repository root, SQLite database files, old preview artifacts or secret files. No environment variables are needed for this static build. For the exact current flow, see [Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/).

After deployment, open the stable Pages URL without signing in. Test each language, choose the Community test role, submit a synthetic report and verify it as a test administrator. Confirm refresh starts a new session. The earlier short demo and production Worker instructions below serve different purposes.

### How the existing preview was assembled

1. The earlier Pages pilot shipped the older web build with Firebase handling sign-in. It remains separate; this repository does not change that deployment.
2. For the newer preview, the build bundled the site assets and Worker code, declared the D1 and R2 bindings, and applied the numbered schema migrations to the preview database. The hosting layer enforced owner-only access. R2 served no public URLs. The preview populated synthetic map observations and kept test roles behind the owner gate.
3. For the opt-in pre-check, a separate Cloudflare Worker used a Workers AI binding. The preview sent only the resized JPEG, with a short-lived signed request binding its timestamp and image digest. The gateway held the matching public verification key. The signing key stayed in hosted secret storage, never in the browser. This private route is not part of the public release configuration; use the native binding below when deploying a new instance.
4. The six-language release was built and tested before the private preview was updated. Public Pages traffic, production OAuth, and real evidence intake were not switched over.

## 1. Verify the source locally

Use Node.js 22.13 or newer for the SQLite-based tests and optional local runner. From the repository root:

```sh
node --test ./*.test.mjs
node scripts/serve-local.mjs
```

Open the loopback URL it prints and use synthetic pictures, locations, and accounts only. Local SQLite and in-memory storage tests do not verify remote D1, R2, Google OAuth, or Workers AI. `production.mjs` itself intentionally rejects non-HTTPS or noncanonical origins.

## 2. Provision isolated resources

These commands change the signed-in Cloudflare account. Execute them only in an approved account after checking the current service plan and potential charges. Pick unique staging names; do not reuse the earlier Pages project, owner preview, storage, or any production bindings.

```sh
npx wrangler login
npx wrangler whoami
npx wrangler d1 create cleanloop-next-db
npx wrangler r2 bucket create cleanloop-next-private-evidence
npx wrangler queues create cleanloop-next-review
cp wrangler.production.toml.example wrangler.production.toml
```

In your local Wrangler config:

- Keep `main = "production.mjs"` and assets pointing at `./public` with `run_worker_first = true`. This ensures the production gate handles fixture URLs and disallowed origins before assets are served.
- Set `AUTH_ORIGIN` to the final **exact** HTTPS origin (scheme and host, no path or trailing slash). Set the Worker name and binding targets to the new resources. Copy only the newly created D1 ID into your local config.
- In `[[d1_databases]]`, set `binding = "DB"` and ensure `migrations_dir = "drizzle"`. Keep R2 bound as `PHOTOS` and the new queue bound as `REPORT_QUEUE` and configured as its own consumer.
- Keep `EVIDENCE_MODE = "disabled"` and do not set preview-only origin, test roles, or signed-gateway secrets. Leave `PILOT_CAMPUS` and `PILOT_BOUNDS` blank unless an authorized operator configures a real service area.
- Keep the R2 bucket private. Do not enable an `r2.dev` public URL, public custom domain, or browser access to the bucket; evidence is served by the Worker after authorization. Do not use publicly reachable staging aliases without explicitly reviewing access. Before deploying to a public route, prepare the HTTPS hostname and restrict staging traffic using Cloudflare Access or an equivalent organization-approved gate.

See [Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/), [D1 CLI](https://developers.cloudflare.com/workers/wrangler/commands/d1/), and [R2 CLI](https://developers.cloudflare.com/workers/wrangler/commands/r2/).

## 3. Apply database migrations in order

Use the new DB binding and run the same numbered migrations locally before touching staging:

```sh
npx wrangler d1 migrations list DB --local --config wrangler.production.toml
npx wrangler d1 migrations apply DB --local --config wrangler.production.toml
npx wrangler d1 migrations list DB --remote --config wrangler.production.toml
npx wrangler d1 migrations apply DB --remote --config wrangler.production.toml
npx wrangler d1 migrations list DB --remote --config wrangler.production.toml
```

Wrangler reads the top-level SQL files from `drizzle/` in numeric order: auth, reports, map snapshots, NSS service areas, intervention workflow, pre-check records, hotspot intelligence, then asset management. Apply any later numbered files in that same sequence. Do not rename already-applied files or run seed fixtures against a remote DB. Confirm the target database and review the migration list before using `--remote`. [Cloudflare D1 migration guide](https://developers.cloudflare.com/d1/reference/migrations/).

Inspect the resulting schema without reading report rows:

```sh
npx wrangler d1 execute DB --remote --config wrangler.production.toml --command "SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name"
```

Core groups: `auth_users` and `auth_colleges` own access scope; `reports` and `activity_log` track decisions; `heatmap_snapshot` is the public aggregation; `hotspot_sites` and `hotspot_incidents` track recurrence; `adopted_zones`, `bin_registry` and `bin_inspections` support follow-up. D1 stores evidence object keys, not original image bytes. Migrations and data are distinct: GitHub ships only the SQL schema, not a database dump.

## 4. Configure sign-in and deploy behind the staging gate

Create a **Web application** OAuth client with Google. Register `<AUTH_ORIGIN>/auth/callback` exactly, configure the OAuth consent screen and authorized test users for staging, and use a separate client for a different hostname. Configure `GOOGLE_ADMIN_SUB` with the approved administrator's verified, provider-issued Google subject identifier. Do not infer this value from email or make a domain an administrator allowlist. The app requests `openid email`, stores no Google access or refresh tokens, and requires a verified Workspace domain plus a scoped invitation for a student or faculty role. [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect).

With the release still restricted and real photo intake disabled:

```sh
npx wrangler deploy --dry-run --config wrangler.production.toml
npx wrangler deploy --config wrangler.production.toml
npx wrangler secret put GOOGLE_CLIENT_ID --config wrangler.production.toml
npx wrangler secret put GOOGLE_CLIENT_SECRET --config wrangler.production.toml
npx wrangler secret put GOOGLE_ADMIN_SUB --config wrangler.production.toml
```

Paste values only into the prompted secret input. Do not place credentials in the example config, shell commands, GitHub, or client JavaScript. Each `secret put` can deploy a version; this is why the staging gate must already be in place. Before secrets are complete, the production API deliberately refuses to start account/evidence flows. [Cloudflare Workers secrets](https://developers.cloudflare.com/workers/configuration/secrets/).

## 5. Set limits for optional vision and verify schedules

For a manual-review-only pilot, remove the `[ai]` block from the local config. If enabling it, the authorized operator must first review the model license, Cloudflare account terms, current inference pricing, and consent policy, then configure the native `AI` binding. Llama 3.2 11B Vision is used only for the opt-in photo relevance and visible-material pre-check. It does not decide approval, prove authenticity, or receive the map pin or report note. The production adapter explicitly disables background model inference for reports without that opt-in. Provider errors and quota exhaustion leave human review available.

The current pre-check source caps reservations at 12 per UTC day globally and 6 per account. Change those policy constants and retest only if the operator approves a different limit. The app's request caps are not Cloudflare spending limits. Keep an independent usage alert or operator review, and use only synthetic photos to validate inference in staging. [Cloudflare Workers AI binding](https://developers.cloudflare.com/workers-ai/get-started/workers-wrangler/) · [Llama vision activation](https://developers.cloudflare.com/workers-ai/guides/tutorials/llama-vision-tutorial/).

The config uses two UTC schedules: `*/5 * * * *` handles missed or stalled manual-screen jobs; `0,30 * * * *` considers eligible changes for the shared map. The latter does not guarantee a map change every half-hour. Test the queue and both scheduled paths in staging and verify that a separately confirmed admin publication does not flush pending or ordinary changes. [Cloudflare Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/).

## 6. Validate before enabling real submissions or public access

- Confirm real Google sign-in and logout, a normal account unable to reach staff views, campus-scoped review, single-use invitations, and a separate administrator check.
- Test on a physical Android phone: camera and location permissions and refusal, pin fallback, weak-network retries, saved-draft behavior, consent, and translated reporting.
- Verify that approximate map cells and aggregate exports contain no reporter identity, exact private report pins, or original photos; require a scoped staff session to fetch evidence. Confirm the photo bucket itself has no public access.
- Confirm the operator's authority, upload notice and separate AI consent, retention and deletion process, capacity/queue monitoring, and privacy requirements before accepting real photos. Do not use the old fixture data or test-role paths publicly.
- Only after these checks and explicit release approval, change `EVIDENCE_MODE` to `approved-pilot`, redeploy, and retest with approved evidence. Do not switch traffic from the earlier Pages site merely because staging renders.

## 7. Roll back deliberately

Record the known-good version and binding targets before each rollout. Keep database and object-store recovery records in approved private storage. If intake needs to stop first, restore `EVIDENCE_MODE = "disabled"` or remove approved staging/public route access, then verify photo endpoints reject new intake.

```sh
npx wrangler deployments list --config wrangler.production.toml
npx wrangler versions list --config wrangler.production.toml
npx wrangler rollback <KNOWN_GOOD_VERSION_ID> --config wrangler.production.toml
```

A Worker rollback is **not** a database, queue, or R2 rollback. Verify compatibility with the current schema and bindings. For data recovery, use a separately approved D1 recovery plan and account for queued work and evidence objects; do not restore or delete production data as part of an automatic code rollback. After any rollback, recheck auth, evidence access, submissions, map publication, and the configured production intake mode. [Cloudflare Worker rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/).
