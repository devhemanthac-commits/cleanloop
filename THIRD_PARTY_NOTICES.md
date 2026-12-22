# Third-Party Notices and Attributions

CleanLoop 2.0 uses open-source libraries and properly attributed public data services. All licenses below were reviewed for compatibility with CleanLoop 2.0 (MIT).

## Core Frontend & UI
- **React & React DOM** (MIT) — UI rendering
- **React Router** (MIT) — Client-side routing
- **TanStack Query** (MIT) — Server-state caching & retries
- **React Hook Form** (MIT) — Accessible form state management
- **Zod** (MIT) — Schema validation (shared client/server)
- **Tailwind CSS** (MIT) — Utility styling & design tokens
- **Framer Motion** (MIT) — Accessible motion & reduced-motion transitions
- **Lucide React** (ISC) — Open-source UI icons
- **Three.js & @react-three/fiber** (MIT) — Lazy-loaded 3D environmental ecosystem scene
- **@vis.gl/react-google-maps** (MIT) — Google Maps Platform React wrapper (`APIProvider`, `Map`, `AdvancedMarker`, `Pin`)
- **Leaflet** (BSD-2-Clause) — Fallback interactive public heatmap and location picker when Google Maps API key is unconfigured

## Map Tile Attribution
- Public map tiles use OpenStreetMap (`© OpenStreetMap contributors`, ODbL) or CARTO basemaps (`© CARTO`). Attribution is always displayed visibly on interactive map views.

## Backend & Edge Runtime
- **Hono** (MIT) — Lightweight TypeScript web framework for Cloudflare Workers
- **Cloudflare Workers / D1 / R2 / Pages / Wrangler** (Apache-2.0 / Cloudflare Terms) — Edge API, SQLite database, private object storage, and static hosting

## Typography
- **Plus Jakarta Sans**, **Inter**, and **Noto Sans** (including Devanagari, Kannada, Gujarati, and Bengali fallbacks) — SIL Open Font License (OFL 1.1)

## Testing & Quality
- **Vitest** (MIT) — Unit and integration test runner
- **Playwright** (Apache-2.0) — End-to-end mobile and desktop browser tests
- **better-sqlite3** (MIT, devDependency only) — Local SQLite test harness mirroring D1 schema
