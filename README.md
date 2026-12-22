# CleanLoop 2.0

> **Small actions. Cleaner communities.**  
> **Mission:** An NSS project that actually creates a real, measurable impact.

CleanLoop 2.0 is a production-ready, mobile-first environmental and community waste-management platform connecting local citizens, National Service Scheme (NSS) student volunteers, faculty coordinators, community supporters, and system administrators.

## Key Capabilities
- **Public Exploration (No Login Required):** Interactive 3D community ecosystem (with reduced-motion/low-power SVG fallback), 6-step cleanup workflow, real aggregate public impact metrics, approximate (~400m privacy-snapped) public waste heatmap & confirmed bins, approved NSS innovations showcase, and team profile page.
- **Mobile-First Waste Reporting:** Camera capture or photo selection with automatic device-side + server-side EXIF metadata stripping, magic-byte validation (`JPEG`/`PNG`/`WebP` <= 5MB), one-time GPS or manual map pin, explicit upload consent + separate AI advisory opt-in, expiring local drafts, and idempotent retries.
- **Strict Server-Side RBAC & Multi-College Isolation:**
  - Every account begins as `contributor`.
  - **NSS Student:** Auto-enrolls *only* when verified exact email domain matches an admin-verified institutional domain with faculty auto-enroll enabled; otherwise awaits faculty approval. Students cannot verify their own cleanup work.
  - **NSS Faculty Coordinator:** Requires verified institutional identity and CleanLoop admin approval; strictly scoped to own college unit.
  - **Admin:** Isolated `/admin/login` namespace, owner-provisioned, MFA-capable, full immutable audit log.
- **Multilingual & Accessible:** English (`en`), Kannada (`kn`), Hindi (`hi`), Marathi (`mr`), Gujarati (`gu`), and Bengali (`bn`), light and dark themes, WCAG AA contrast, 44px+ touch targets, keyboard-navigable map lists.

## Repository Layout
- `packages/shared` — Shared Zod schemas, report state machine, privacy grid snapping, exact domain verification, 6-language i18n catalog.
- `apps/api` — Cloudflare Workers + Hono REST API, versioned D1 SQL migrations (`migrations/`), private R2 media handler, local-only dev seed (`seed/`).
- `apps/web` — React 19 + TypeScript + Vite + Tailwind CSS + Framer Motion + Three.js (`@react-three/fiber`) + Leaflet frontend.
- `docs/` — [ARCHITECTURE.md](docs/ARCHITECTURE.md), [ROUTES_AND_DESIGN.md](docs/ROUTES_AND_DESIGN.md), [CLOUD_COST_PLAN.md](docs/CLOUD_COST_PLAN.md), [DEPLOYMENT.md](docs/DEPLOYMENT.md).
- `tests/` — Unit tests (`tests/unit/`), D1/Hono API integration tests (`tests/integration/`), Playwright mobile & desktop E2E tests (`tests/e2e/`).

## Quick Start (Local Development)
1. Copy `.env.example` to `apps/web/.env` and `apps/api/.dev.vars.example` to `apps/api/.dev.vars`.
2. Install workspace dependencies:
   ```bash
   npm install
   ```
3. Apply D1 local migrations and optionally load synthetic local-only demo data:
   ```bash
   npm run db:migrate:local
   npm run db:seed:local
   ```
4. Run Worker API and Vite frontend in two terminals:
   ```bash
   npm run dev:api
   npm run dev:web
   ```
5. Run automated tests and bundle security checks:
   ```bash
   npm run typecheck
   npm test
   npm run build
   npm run verify:bundle
   ```

## CleanLoop v1 Reference
- Legacy repository reference (untouched): https://github.com/devhemanthac-commits/cleanloop
- CleanLoop 2.0 is built from scratch as an independent repository and deployment (`cleanloop-v2`).

## License
MIT — see [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
