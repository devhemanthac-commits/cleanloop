# CleanLoop 2.0 — Route Map, Component Library & Design Tokens

## 1. Color & Typography Tokens (`apps/web/src/styles/tokens.css`)

| Token | Light Mode | Dark Mode | Purpose |
| --- | --- | --- | --- |
| `--bg-canvas` | `#F7F8F1` (Warm Ivory) | `#0C1B14` (Deep Forest Night) | Main application background |
| `--bg-surface` | `#FFFFFF` | `#12271D` | Elevated card & panel surface |
| `--bg-sage` | `#E7F0DF` (Soft Sage) | `#1A3528` | Supporting containers, callouts |
| `--brand-forest` | `#143C2B` (Deep Forest) | `#D8EAD2` | Headings, trust anchors, sidebar |
| `--brand-leaf` | `#28794C` (Fresh Leaf) | `#3D9E68` | Primary actions, verified status |
| `--accent-lime` | `#A7C768` (Lime) | `#90B84F` | Progress highlights, subtle accents |
| `--accent-terracotta` | `#D68A49` (Muted Terracotta) | `#E2995A` | Waste hotspots, attention badges |
| `--text-primary` | `#193329` (Neutral Charcoal) | `#F3F6EE` | High-contrast body copy (WCAG AA+) |
| `--text-muted` | `#4A6558` | `#AFC4B7` | Supporting metadata & captions |
| `--status-danger` | `#B9382C` | `#F06A5D` | Errors, rejections, urgent hazard warnings |

- **Font Stack**: `'Plus Jakarta Sans', 'Inter', 'Noto Sans', 'Noto Sans Devanagari', 'Noto Sans Kannada', 'Noto Sans Gujarati', 'Noto Sans Bengali', system-ui, sans-serif`
- **Geometry**: `20px`–`28px` card radii (`rounded-[20px]`, `rounded-[24px]`, `rounded-[28px]`), `44px`–`48px` minimum interactive targets on mobile.

## 2. Full Navigation & Route Map

### Public Routes (No login required)
- `/` — Landing Page (Hero + 3D Ecosystem, Problem/Solution, 6-Step Loop, Real Public Impact, Role Intro, Support Overview, Approved Innovations Preview, Team Preview, Footer)
- `/how-it-works` — Illustrated walkthrough + role guides + FAQ
- `/impact` — Verified aggregate progress with area & period filters (honest empty state when empty)
- `/team` — Dedicated team page (`Hemanth Kumar M`, `Prajwal Varma`, `Moksh R Jain`, `Keshav B M`, `Mir Taher Ali Baquri`)
- `/map` — Public Waste Heatmap (coarse verified areas + confirmed bins + accessible list view + nearest location with consent)
- `/support` — Sponsorship & volunteering overview
- `/innovations` — Approved public NSS innovation showcase
- `/faq` — Frequently asked questions
- `/contact` — Public inquiry & institutional onboarding contact form
- `/privacy`, `/terms`, `/accessibility` — Privacy, Terms, and Accessibility statement
- `/offline` & `*` — Custom offline fallback and 404 recovery page

### Auth & Onboarding Routes
- `/get-started` — "Who are you?" spacious role cards (Local Contributor, NSS Student, NSS Faculty)
- `/auth/sign-in`, `/auth/sign-up`, `/auth/verify-email`, `/auth/reset-password`
- `/onboarding/contributor`, `/onboarding/student`, `/onboarding/faculty`
- `/admin/login` — Isolated admin login page

### Local Contributor Workspace (`/app/*`)
- `/app/contributor` — Contributor Dashboard
- `/app/report` — Guided Mobile-First Report Waste Form (camera, EXIF strip, GPS/manual pin, consent, idempotency, draft resume)
- `/app/reports`, `/app/reports/:id` — My Reports & status timeline
- `/app/map` — Authenticated Waste Heatmap & confirmed bins
- `/app/sponsor` — Financial pledge intent, dustbin/material donation, cleanup volunteering
- `/app/account` — Profile, language, theme, notification prefs, export/delete data, membership tracker

### NSS Student Workspace (`/app/student/*`)
Retains Contributor routes (`/app/report`, `/app/reports`, `/app/map`, `/app/sponsor`, `/app/account`) plus:
- `/app/student` — Student Dashboard & checklist
- `/app/student/profile` — NSS Student Profile & approval status
- `/app/student/work`, `/app/student/work/:id` — Cleanup Assignments & before/after evidence submission
- `/app/student/team` — My NSS Team, schedule, responsibilities & activity board
- `/app/student/innovations` — Draft, submit, revise, and track NSS innovations
- `/app/student/contributions` — Verified vs self-reported contributions + exportable summary

### NSS Faculty Workspace (`/app/faculty/*`)
Retains Contributor routes plus:
- `/app/faculty` — Faculty Coordinator Dashboard (scoped to own college)
- `/app/faculty/students` — Student requests, roster, verified college domain requests & auto-enroll settings
- `/app/faculty/teams` — Create/edit/archive teams, assign leaders & responsibilities
- `/app/faculty/reports` — Review queued waste reports, view private photo/pin, AI advisory, approve/decline/duplicate/assign
- `/app/faculty/verifications` — Side-by-side before/after cleanup verification, recheck scheduling, reopen/close
- `/app/faculty/innovations` — Review & approve/publish student innovations
- `/app/faculty/zones-bins` — Authorized zones, recurring hotspots, verified public bins, maintenance logs & QR label generator
- `/app/faculty/analytics` — Scoped college analytics, accessible tables, CSV & printable report

### Administrator Control Panel (`/admin/*`)
- `/admin` — Admin Overview & Operational Health
- `/admin/faculty-applications` — Review, approve, reject, clarify, or revoke faculty coordinators
- `/admin/colleges` — Colleges/NSS units, domain verification & service area configuration
- `/admin/users` — Role moderation, suspension, revocation
- `/admin/reports` — Global escalations & unassigned report routing
- `/admin/sponsorships` — Sponsorship, dustbin donation & volunteer fulfillment tracking
- `/admin/innovations` — Public showcase moderation
- `/admin/audit` — Immutable audit log viewer
- `/admin/privacy` — Data export/deletion queue, retention settings, maintenance banner & feature flags

## 3. Component Library Inventory
- **Primitives (`components/ui/`)**: `Button`, `Card`, `Badge`, `StatusBadge`, `Input`, `Textarea`, `Select`, `Checkbox`, `Dialog`, `Drawer`, `Tabs`, `Skeleton`, `EmptyState`, `Alert`, `Table`, `Toast`.
- **Purposeful Motion (`components/motion/`)**: `GradientText`, `SpotlightCard`, `BlurText`, `ScrollReveal`, `CountUp`, `GooeyNav`.
- **Visual & Spatial (`components/3d/`, `components/map/`)**: `EcoOrbScene` (lazy Three.js/R3F), `EcoOrbFallback` (static accessible SVG), `WasteHeatmap` (Leaflet + accessible list + legend), `LocationPicker` (GPS + manual drag pin).
