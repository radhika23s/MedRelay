# MedRelay

A full-stack medical equipment sharing demo for Pune. Borrowers can find nearby equipment, request a free loan or donation, and compare rental estimates. Providers manage individual units from pickup through return and inspection.

![Illustrated wheelchair journey through the hills of Pune](public/hero.webp)

## What happens when two people request the same wheelchair?

Only one reservation can be pending, approved or active for that unit. If two requests arrive together, the database accepts one update and the other client gets a conflict. After refreshing, the second borrower can join the waitlist. Returning the chair sends it to inspection. Once the provider clears it for reuse, the first waiting request moves to review.

Built with React, TypeScript, Vinext, Cloudflare Workers, D1 SQL, Drizzle and Zod.

> **Demo only.** The two views share one workspace. All listings and providers are fictional. Use synthetic data only.

## Run locally

Use Node.js 24 and npm. Clone or download this repository and open a terminal in the directory containing package.json. On Windows, PowerShell or a VS Code terminal works.

```sh
npm ci
npm run build
npm run db:local
npm run dev
```

Open the local address printed by Vite. Run the database command once for a new local database. Subsequent launches only need `npm run dev`. If a local dev port is occupied, use the address printed by the server. The build creates the Worker configuration used for local migrations. Local development uses a dedicated demo workspace. Bind only to localhost. Hosted production requires authenticated identity from the trusted host and the DB binding.

```sh
npm test
npm run typecheck
```

The tests use Node SQLite with a D1 batch adapter and the actual migration SQL. The adapter wraps each batch in a transaction. Hosted D1 performance and large concurrent workloads are outside this test.

## Demo in two minutes

1. Find Lightweight wheelchair, request seven days and open **My requests**.
2. Review as provider. Simulate a neighbour joining the queue. Approve the first request.
3. Open **My requests**, view the pickup QR and note the demo code. Switch to **Provider** and enter it under **Confirm pickup**.
4. Record a return. Choose inspection or flag a repair. Check both inspection items to release it. The waiting request advances to pending approval.
5. Try a donation. Handover ends it permanently. A rental displays an estimate based on requested days, with no payment collection.

## Where the logic lives

| Area | File | Responsibilities |
| --- | --- | --- |
| Browser | app/page.tsx and app/globals.css | React views, accessible dialogs, mobile layout, filters, QR display |
| Catalog | lib/model.ts | Types, example items, approximate neighbourhood distances |
| API | app/api/relay/route.ts | Identity, JSON limits, same-origin request checks and error handling |
| Business rules | lib/service.ts | Input validation, booking transitions, waitlist, activity and transaction control |
| SQL | db/schema.ts and drizzle/ | D1 schema, migrations and partial unique indexes |
| Tests | tests/relay.test.mjs | Lifecycle, concurrent attempts, isolation and negative tests |

## Data and API

GET /api/relay loads the signed-in workspace, with 12 example items on first use. POST /api/relay accepts JSON with X-MedRelay set to 1. Include the current revision, actor view, action and the relevant item or booking ID. A stale revision returns 409. Refresh before deciding to resubmit.

- Equipment records each physical unit, its provider, mode, rate and readiness.
- Requests refer to one unit. The partial unique index permits one pending, approved or active reservation per unit within a workspace. Another index prevents one borrower holding multiple live queue positions for the same unit.
- Saved records link bookmarks to the workspace.
- Events have a composite key on workspace and revision. Every successful write inserts its event in the same D1 batch. If two writers both read revision 5, only one can insert revision 6. The losing batch rolls back. The UI displays the last 60 events.

## Boundaries for a real pilot

One signed-in owner controls both sides of a simulation. Borrower and provider are demo views, not independently authenticated people. The server scopes each query to its authenticated workspace. The client-supplied view only selects the simulated action context. Access requires the hosting gateway. Never trust the identity headers on a directly exposed server.

Pickup codes simulate handover, are stored in demo records, and are displayed during approval. Successful updates are capped at 50 per minute per workspace. Before onboarding real users, add independent verified provider memberships, server-enforced permissions, rate limits for failed attempts, expiring pickup credentials and a retention policy. Arrange operational checks with participating providers. Do not enter patient details. No live NGOs, real-time maps, external alerts, payments, medical validation or demand prediction are connected.

## Assets

The illustrations were generated for this project. DM Sans and Fraunces are supplied under their included OFL licenses. The bundled QR encoder comes from qrcode-terminal 0.12.0 and Kazuhiko Arase's QRCode implementation. See vendor/QR-LICENSE and vendor/QR-MIT.txt.

