# ACME Hotel
presentation link: https://docs.google.com/presentation/d/1MbA8B9uSw1aVut2wweits89j0XCLX--1-sDyaFucW_I/edit?usp=sharing 
ACME Hotel is a React frontend for customer reservations, employee front-desk work, and administrator account and pricing management. The existing hotel dashboard has been extended into a working browser demo.

**Scope:** `backend/` contains the team's Spring Boot/JDBC service and its PostgreSQL schema. The frontend currently runs independently and saves its records in browser local storage; it does not call that service or process payments. Backend integration and full-system verification remain outstanding.

## Run locally

Use Node.js 22.12+ and npm. Development and checks for this revision were run with Node.js 24.19.0 and npm 11.17.0.

```powershell
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite. The initial administrator login is **admin**, password **admin**. On first sign-in, the administrator must choose and confirm a different password of 8–128 characters before accessing the dashboard. The new password replaces the starter password for future sign-ins in this browser; it survives refreshes and server restarts, but clearing site data resets the demo. Existing saved admins still using the starter password also need to change it. Create employee accounts through Administration and customer accounts through Create new user. No other accounts are initially seeded.

```powershell
npm test
npm run build
npm run preview
```

`npm test` checks the hotel rules with Node's test runner. `npm run build` generates `dist/`. `npm run preview` serves that build for local review. Use localhost or HTTPS so browser password hashing is available.

An optional Chrome/Edge smoke test exercises all three roles:

```powershell
npm run test:browser
```

This test starts its own Vite server on port 5179 and a headless browser on debugging port 9239, with a separate temporary browser profile. Install Chrome/Edge or set `CHROME_PATH` to its executable. No extra test package is required. Set `KEEP_BROWSER_ARTIFACTS=1` to retain screenshots in the temporary profile; otherwise it is removed after the run.

In a restricted execution environment where the browser renderer cannot start its own sandbox, this local-only smoke test also accepts `CHROME_NO_SANDBOX=1`. This option was needed for the workspace browser check; it is not used by the app or its development server.

## Included documentation

| File | Purpose |
| --- | --- |
| [User Manual](docs/USER_MANUAL.md) | Setup, initial credentials, and instructions for every role |
| [Assumptions](docs/ASSUMPTIONS.md) | Proposed rules and client decisions that still need confirmation |
| [Work Log](docs/WORK_LOG.md) | Team contribution and time outline to complete before submission |
| [Requirements and Verification](docs/REQUIREMENTS.md) | Requirement coverage, acceptance checks, and implementation gaps |
| [Database Notes](docs/DATABASE.md) | Table dictionary, backend integration rules, and SQL setup |
| [Backend Create Table Commands](backend/src/main/resources/schema.sql) | Existing PostgreSQL schema used by the team's Java backend |
| [Proposed Schema](database/schema.sql) | Alternative design for review; not a migration for the existing backend |

The ER diagram and slides are intentionally excluded from this change. Reconcile the proposed SQL design with the existing backend schema and eventual ER diagram before adopting it; it was not generated from a supplied diagram. Do not initialize the backend using the alternative design: its table names and credential format differ.

## Source layout

- `frontend/src/main.jsx`: session, state loading, persistence, and role-aware page routing.
- `frontend/src/data/hotelData.js`: 60-room inventory, rates, availability, billing rules, and demo password hashing.
- `frontend/src/components/`: authentication, dashboards, forms, room grid, reservations, administration, and billing.
- `frontend/tests/`: domain tests and an optional browser workflow check.
- `backend/`: existing Spring Boot/JDBC service, Maven wrapper, and runtime schema.
- `database/`: alternative PostgreSQL design for review.
- `docs/`: project documentation.

## Submission

The local handoff archive is `deliverables/ACME-hotel-frontend.zip`. It contains this frontend, tests, package lockfile, database design, and documentation, excluding `node_modules`, `.git`, and browser profiles. It is a frontend handoff, not the completed course submission.

Before submitting, complete the team log, confirm assumptions with the instructor, connect the frontend to the Java/PostgreSQL backend, reconcile their rules and data models, add the ER diagram and slides, and verify the final full-system workflows. Rebuild the final project ZIP with those deliverables and no real personal/payment data. One team member should upload the final ZIP to Canvas. No Canvas upload is performed by this change.
