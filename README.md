# MedRelay

A community equipment bank for Pune. Borrowers request a free loan, rental or donation, join a waitlist and collect the equipment with a one-time code. An approved provider checks returns before lending the same unit again.

![Wheelchair journey through Pune](public/hero.webp)

[Open the public demo](https://medrelay-pune.broadchord512.chatgpt.site/) · [Request access to the Pune network](https://medrelay-pune.broadchord512.chatgpt.site/network)

## Access

| Path | Purpose |
| --- | --- |
| `/` | Public practice with twelve sample listings. Actions stay in the current tab and reset on reload. No account is required. |
| `/network` | Sign in and request membership. An administrator approves each member before listing or booking data is shared. New networks start empty. |
| `/practice` | Approved members can use a separate saved practice workspace with their previous sample data. |
| `/api/recovery` | Administrator-only snapshot management. This endpoint returns metadata and verification results. |
| `/api/health` | Signed-in database readiness check. Returns 200 for the expected tables or 503 when unavailable. |

The pilot is designed for a small invited group. Use fictional data for evaluation. Keep diagnoses, patient details, prescriptions and home addresses out of all forms. Item images are illustrations. Google Maps links open a neighbourhood search. Distances are approximate centre-to-centre distances.

## Run locally

Use Node.js 24 and npm. Run these commands from the directory containing package.json.

```sh
npm ci
npm run build
npm run db:local
npm run dev
```

Open the address printed by the dev server. The local runner uses a development identity and local D1 storage. Bind only to localhost. Re-run the migration command after schema upgrades. The production Worker requires a trusted hosting gateway. Never expose the development server or accept identity headers from an untrusted client.

```sh
npm run typecheck
npm test
npm run test:load
npm audit
```

The tests use the migration SQL with a transactional SQLite adapter. They exercise synthetic identities, booking conflicts, code expiry, permissions, checkout validation and email retry. External calls use test doubles. CI installs from the lockfile, type-checks, tests, builds, checks repeat migration runs and audits dependencies.

The load script exercises the service locally with 40 synthetic accounts, 200 items and 500 historical requests. It checks 200 inventory reads and requires exactly one success and 39 conflicts when all accounts try to reserve one item at the same revision. Timing reflects the local SQLite adapter. It excludes the hosted gateway, network latency, remote storage and email.

## Walkthrough

1. Try practice mode. Request a wheelchair, open Provider to approve it and simulate a neighbour waiting. Show the code in My requests. Confirm pickup, record a return and inspect the chair. The next request moves to review.
2. Select Join Pune network and sign in. The operator opens Admin review → Member access to decide requests and can open a MedRelay community desk. Use a public collection point and opening hours.
3. An approved member representing an organisation signs in with a different account, opens Account & NGO access and submits its name and public pickup point. An administrator independently checks its identity and location before accepting it. Suspension pauses listings and handovers.
4. The provider lists one physical unit at a time. A different member requests it. The provider approves it. The borrower generates a ten-minute code at pickup. The provider receives a short booking reference and checks the code in person. Five pickup attempts per booking are allowed in a ten-minute window.
5. Free loans return for inspection. Donations leave the catalogue permanently. Each listing can have one pending, approved or active reservation. Others can queue for a loan.

## Two-person test

Use separate sign-ins on the [Pune network](https://medrelay-pune.broadchord512.chatgpt.site/network). This exercise tests a shared booking without sending money. The sample listing is visible to approved members. Use fictional equipment details and a public demonstration location.

1. Both participants request network access. The administrator approves the two known accounts in Admin review → Member access. The provider applies under Account & NGO access, leaving both UPI fields blank. The administrator checks the application and approves it separately.
2. The provider selects List equipment → Rental → **Test rental** and sets a ₹10 daily rate with a ₹20 deposit. Before submitting, check that Test rental is selected. The simulation label is permanent.
3. The borrower selects the listing marked Test and requests two days. Check that the test total is ₹40. The provider approves. The borrower generates a pickup code and shows it directly to the provider. Never send codes, payment addresses or account details in a GitHub review.
4. The provider checks the simulation box and completes the handover. The receipt must show PRACTICE. Record return, request a ₹20 rent refund as the borrower and simulate the ₹20 deposit return and ₹20 rent refund as the provider. Confirm both entries in My requests. Pause the sample listing after inspection.
5. Record only pass or fail and the test date. This verifies the two account views. Bank settlement and real refunds require separate reconciliation by the participants.

## Pay at pickup

Cash works by default. No payment gateway or identity documents are needed to run the practice flow. For a walkthrough, list a rental in practice mode with a ₹100 daily rate and ₹500 deposit, then request it for two days. The pickup total is ₹700. Approve as provider, get the code in My requests and simulate receiving ₹700 at pickup. No real money changes hands in practice mode.

- The provider sets a fixed whole-rupee rate and optional refundable deposit. A borrower can cancel before pickup. The server calculates the amount from the listing and duration and records collection in the same transaction as handover. The provider must confirm receipt and supply a valid borrower pickup code.
- In the pilot, a provider with an existing eligible UPI payment address can enter it and the registered name when applying. The administrator must verify both independently. Only the administrator and that provider can access the saved details. The provider may show the locally generated QR in person on the pickup screen. Confirm the payee and amount in the payment app and verify the credit in the receiving account. Do not rely on a screenshot. If a transfer is pending or a pickup fails after payment, reconcile the original transfer before retrying.
- After return, the provider records a deposit repayment. The borrower can separately request a full rent refund. Use Provider → Rental payments & refunds to record money already returned. The server rejects duplicate entries. My requests shows the borrower’s history and receipt. Choose Print receipt / Save as PDF to use the browser’s print dialog.
- MedRelay records manual confirmations. It does not move funds, verify bank credits, decide disputes or issue tax invoices. Reconcile mismatches outside the app. The practice workspace never displays a UPI payment QR.

## Architecture and safeguards

- React and TypeScript share the interface in app/workspace.tsx. Vinext builds the Cloudflare Worker. Hosted ChatGPT sign-in handles registration, recovery and sign-out.
- The API checks identity, request origin, JSON content type, request size and validation. The shared service authorises actions using server-side membership and unit ownership. The actor field never grants rights.
- D1 constraints prevent duplicate reservations. A unique workspace revision guards every booking batch. A competing write rolls back the batch. Refresh after a conflict. The network uses a single revision, so unrelated writes can also conflict.
- The network restricts request details to the borrower and owning provider. Pickup codes are stored in D1 until consumed, invalidated or cleaned up after expiry. Only the borrower sees a valid code. Restrict database operator access.
- Per-provider demand uses 12 weekly buckets with at least 24 requests. A rolling comparison selects linear trend or trailing average using four historical weeks. The displayed error measures those weeks. This is a planning estimate without prospective validation.

## Operations

Keep settings in the hosting secret manager. Never commit credentials. The hosting gateway must replace client-supplied identity headers. Only the public practice page operates without a server identity. Membership is enforced again on every network operation. The administrator can block a member and suspend their listings. Restoring provider status requires a separate review. The public source package contains no project identifier, sessions or live database.

| Setting | Behaviour |
| --- | --- |
| MEDRELAY_ORIGIN | Exact trusted HTTPS site origin without a trailing slash. Required for production API access. |
| MEDRELAY_ADMIN_EMAIL | Private owner email matched against authenticated identity. No match means no admin rights. |
| RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET | Optional hosted checkout for new listings. Leave unset for pay at pickup. Start with test keys if evaluating checkout. |
| ENABLE_LIVE_PAYMENTS | Live keys also require this flag set to true. Keep disabled during pilot testing. |
| RESEND_API_KEY and MAIL_FROM | Optional verified sender. Email is opt-in. In-app activity is available independently. |

Optional Razorpay checkout uses one merchant account. The server calculates INR in paise from the original rate and duration after handover. It retrieves or creates a Payment Link by booking reference and checks its paid amount on explicit refresh. A browser redirect cannot mark a payment complete. Test and live listings stay separate. Returns remain possible even during payment outages. The operator must reconcile unpaid invoices. There are no automatic provider payouts, refunds or settlement webhooks.

Activity polling runs every 30 seconds while the network tab is visible. Optional generic browser alerts can also check in the background while the tab is open, subject to browser restrictions. Browser permission is requested only after opt-in.

Email notifications are generic. The database outbox retries on subsequent network writes, up to five attempts within 24 hours. Unsubscribing clears queued messages. Without traffic, delivery can be delayed. Monitor queue depth before relying on email.

## Backup and recovery

- Approved network writes trigger a best-effort private R2 snapshot after the database commit. The latest copy for each of seven rotating UTC day slots is retained until overwritten. Idle slots may be older than a week. Pending membership requests alone do not trigger a backup.
- Open Admin review → Network backups. Compare the current revision to the latest copy, use Back up now if needed and select Verify. Investigate snapshot_failed and snapshot_storage_missing in Worker logs. The snapshot size guard is 12 MB. A committed booking remains valid if its snapshot fails.
- Snapshots contain member emails, provider payment addresses, shared inventory, saved items, requests, audit and payment records. Keep the bucket private. Practice data, pickup codes, subscription settings, mail queues and throttle counters are excluded.
- For disaster recovery, restrict the audience, pause writes and preserve the original database. Use an empty migrated shared database attached to the same private bucket and identity gateway. In Network backups verify the chosen revision, then restore and confirm. Recovery is transactional and refuses a populated network. Recheck membership and provider records, reapprove members, regenerate pickup codes and reconcile outstanding payments before reopening.
- The automated recovery drill uses synthetic users, SQLite and an in-memory bucket. It checks a valid restore, a nonempty target, missing audit history and rollback after a duplicate payment record. An additional one-time Worker check uses synthetic records in separate drill tables and a dedicated drill object in R2. It exercises the same snapshot, verification and empty-target restore code. It checks the ledger, membership reset, PIN removal and booking records. The drill_runs row records completion and status. The synthetic drill does not restore customer data or exercise a regional outage.

## Operator checklist for real equipment

- Verify two independent hosted sign-ins and one approved organisation using synthetic data. Try a suspended provider, a stale request and a repeated pickup. Check that the old demo remains isolated.
- Before taking money, verify the provider, pricing, refund process and reconciliation procedure. Test any optional payment channel separately, including pending and failed transactions. Confirm the sender domain and test opt-in delivery.
- Agree a retention and deletion schedule, hosted restore drill, operator escalation, independent security review, privacy review and equipment inspection procedures. Test load with realistic inventory sizes. Listings and account histories currently load as a whole.
- Keep shared bookings approval-only. For an incident, suspend the affected provider or restrict access at the gateway, disable optional integrations, reconcile pending transactions and restore the last compatible Worker. Preserve migration history and verify readiness before reopening.

## Independent review

Reviewers should use the proposed commit and local fixtures. Record the commit ID, scope, tests run, outcomes, unresolved risks and decision. Check membership and provider approvals, pickup-code isolation, payment confirmations, the separation of test and real records, and recovery boundaries. The tests include a simulated storage failure. A passing build alone does not represent an independent audit.

Use the repository owner's private reporting channel for sensitive details. Keep public review comments free of credentials, real user data and payment records. Live service testing and transfers are outside the scope of code review.

## Attribution

Generated illustrations, bundled DM Sans and Fraunces with their OFL licences, and the QR encoder from qrcode-terminal and Kazuhiko Arase with acknowledgements under vendor.
