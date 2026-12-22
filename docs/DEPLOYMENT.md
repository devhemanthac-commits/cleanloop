# CleanLoop 2.0 — Deployment & Operations Guide

> **Important**: Keep the legacy CleanLoop v1 repository, website, D1/databases, and accounts completely untouched. CleanLoop 2.0 uses brand-new resource names (`cleanloop-v2-*`) and isolated staging/production environments.

## 1. Prerequisites
- Node.js 22+ and npm 10+
- Cloudflare account + Wrangler CLI (`npx wrangler login`)
- Firebase project with Authentication enabled (Google + Email/Password providers; optional TOTP MFA for Admin accounts)

## 2. Independent Resource Provisioning (Run Once per Environment)

### Staging Environment (`staging`)
```bash
cd apps/api
npx wrangler d1 create cleanloop-v2-db-staging
npx wrangler r2 bucket create cleanloop-v2-media-staging
```
Copy the returned `database_id` into `apps/api/wrangler.toml` under `[env.staging]`.

Apply schema migrations (NEVER apply `0002_seed_local_dev.sql` to staging or production!):
```bash
npx wrangler d1 migrations apply cleanloop-v2-db-staging --env staging --remote
```

Configure server secrets (never commit `.dev.vars` or put secrets in `wrangler.toml`):
```bash
npx wrangler secret put FIREBASE_PROJECT_ID --env staging
npx wrangler secret put SESSION_SECRET --env staging
npx wrangler secret put MEDIA_TOKEN_SECRET --env staging
# Optional AWS SES transactional notification secrets (ap-south-1):
npx wrangler secret put AWS_REGION --env staging
npx wrangler secret put AWS_SES_FROM_EMAIL --env staging
npx wrangler secret put AWS_ACCESS_KEY_ID --env staging
npx wrangler secret put AWS_SECRET_ACCESS_KEY --env staging
```

Optional AWS Add-On Stack (`infra/aws/template.yaml`, strictly tagged `Project=cleanloop-v2` and isolated from existing apps):
```bash
aws cloudformation deploy --template-file ../../infra/aws/template.yaml --stack-name cleanloop-v2-aws-staging --capabilities CAPABILITY_NAMED_IAM --parameter-overrides EnvironmentName=staging NotificationSenderEmail=noreply@yourdomain.org
```

Google Maps Platform Key Configuration:
- Create an API key (or Maps Demo Key for prototyping) and set `VITE_GOOGLE_MAPS_API_KEY` + `VITE_GOOGLE_MAPS_MAP_ID` in Cloudflare Pages environment variables.
- Enable **Maps JavaScript API** (and **Places API (New)** if autocomplete is enabled) and restrict the production key by **HTTP referrer** to your exact Cloudflare Pages/custom domain.

Deploy Worker API & Pages Frontend:
```bash
npx wrangler deploy --env staging
cd ../web
npm run build
npx wrangler pages deploy dist --project-name cleanloop-v2-web-staging
```

### Production Environment (`production`)
Repeat with `cleanloop-v2-db-prod`, `cleanloop-v2-media-prod`, `--env production`, `REQUIRE_ADMIN_MFA=true`, and verify `ENABLE_LOCAL_DEV_AUTH` is unset/`false` and `VITE_LOCAL_DEV_AUTH` is omitted from `.env`.

### Provisioning the First System Owner Admin
Admin accounts are **never** created via signup or domain matching. Provision the owner admin explicitly after they sign in once (creating their base user record) or directly by Firebase UID/email:
```bash
cd apps/api
npx wrangler d1 execute cleanloop-v2-db-prod --env production --remote --command "UPDATE users SET role='admin', mfa_enrolled=1 WHERE email='owner@example.org';"
```

## 3. Pre-Release Security & Quality Gates
1. `npm run test` — Unit + D1 API integration tests pass.
2. `npm run build` — Frontend TypeScript & Vite bundle succeeds with zero errors.
3. `npm run verify:bundle` — Confirms built `apps/web/dist` contains zero `LOCAL_DEV_AUTH`, zero hardcoded secrets, and zero private credentials.
4. `npm run test:e2e` — Mobile (`320px`, `390px`) & desktop Playwright workflows pass against local Worker + Pages build.
5. Verify Cloudflare R2 bucket has **no public access / public r2.dev subdomain** enabled.
6. Verify Firebase Authorized Domains include only your exact `pages.dev` / custom domain.
