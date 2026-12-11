# City 311 Islands — Citizen App Plan

1. Purpose: Build `citizen.html` ("Report it. Track it.") matching the City 311 Islands gouache editorial design.
2. Neon Setup: Provision project `city311-citizen`, keep default branch for demo, do all work on `dev` branch.
3. Database: `db/schema.sql` (`complaints`, `complaint_events`, per-year ref sequence) and `db/seed.sql` (3 demo rows).
4. API: Vercel-style serverless handlers in `api/` using `@neondatabase/serverless` + `zod` validation + hashed 6-char PINs.
5. Local Dev: Add `citizen` build input and dev-only `/api` middleware in `vite.config.ts` reading `.env.local`.
6. Client API: Typed `src/citizen/api.ts` exporting citizen and analyst helpers without modifying `src/app/**`.
7. Real Expectations: Compute agency+borough medians, open counts, and percentiles from `loadSample()` (`data/requests.csv`).
8. Screens: 6 hash-routed screens (`#/`, `#/report`, `#/done/:ref`, `#/track`, `#/mine`, `#/borough/:name`).
9. Hero & Motion: Lazy-loaded single `GouacheIslandsScene` island tinted to borough + SVG fallback + GSAP reveals.
10. Verification: `tsc --noEmit`, `vitest run`, `vite build`, zero-error `/app.html` & `/kit.html`, multi-viewport screenshots.
