# MedRelay

A community equipment bank for Pune. Borrowers request a free loan, rental or donation, join a waitlist and collect the equipment with a one-time code. An approved provider checks returns before lending the same unit again.

![Wheelchair journey through Pune](public/hero.webp)

## Two spaces

| Path | Purpose |
| --- | --- |
| `/` | Practice with twelve sample listings in an isolated workspace. One person controls both sides. |
| `/network` | Invite-only pilot. Separate accounts share approved listings. New networks start empty. |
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
npm audit
```

The tests use the migration SQL with a transactional SQLite adapter. They exercise synthetic identities, booking conflicts, code expiry, permissions, checkout validation and email retry. External calls use test doubles. CI installs from the lockfile, type-checks, tests, builds, checks repeat migration runs and audits dependencies.

## Walkthrough

1. Try practice mode. Request a wheelchair, open Provider to approve it and simulate a neighbour waiting. Show the code in My requests. Confirm pickup, record a return and inspect the chair. The next request moves to review.
2. In the network, the operator can open a MedRelay community desk under Admin review. Use a public collection point and opening hours.
3. An invited organisation signs in with a different account, opens Account & NGO access and submits its name and public pickup point. An administrator independently checks its identity and location before accepting it. Suspension pauses listings and handovers.
4. The provider lists one physical unit at a time. A different member requests it. The provider approves it. The borrower generates a ten-minute code at pickup. The provider receives a short booking reference and checks the code in person. Five pickup attempts per booking are allowed in a ten-minute window.
5. Free loans return for inspection. Donations leave the catalogue permanently. Each listing can have one pending, approved or active reservation. Others can queue for a loan.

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

Keep settings in the hosting secret manager. Never commit credentials. The hosting gateway must enforce invitation access and replace client-supplied identity headers. The public source package contains no project identifier, sessions or live database.

| Setting | Behaviour |
| --- | --- |
| MEDRELAY_ORIGIN | Exact trusted HTTPS site origin without a trailing slash. Required for production API access. |
| MEDRELAY_ADMIN_EMAIL | Private owner email matched against authenticated identity. No match means no admin rights. |
| RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET | Optional hosted checkout for new listings. Leave unset for pay at pickup. Start with test keys if evaluating checkout. |
| ENABLE_LIVE_PAYMENTS | Live keys also require this flag set to true. Keep disabled during pilot testing. |
| RESEND_API_KEY and MAIL_FROM | Optional verified sender. Email is opt-in. In-app activity is available independently. |

Optional Razorpay checkout uses one merchant account. The server calculates INR in paise from the original rate and duration after handover. It retrieves or creates a Payment Link by booking reference and checks its paid amount on explicit refresh. A browser redirect cannot mark a payment complete. Test and live listings stay separate. Returns remain possible even during payment outages. The operator must reconcile unpaid invoices. There are no automatic provider payouts, refunds or settlement webhooks.

Email notifications are generic. The database outbox retries on subsequent network writes, up to five attempts within 24 hours. Unsubscribing clears queued messages. Without traffic, delivery can be delayed. Monitor queue depth before relying on email.

## Release checklist

- Verify two independent hosted sign-ins and one approved organisation using synthetic data. Try a suspended provider, a stale request and a repeated pickup. Check that the old demo remains isolated.
- Before taking money, verify the provider, pricing, refund process and reconciliation procedure. Test any optional payment channel separately, including pending and failed transactions. Confirm the sender domain and test opt-in delivery.
- Establish a retention and deletion schedule, backup and restore drill, operator escalation, privacy review and equipment inspection procedures. Test load with realistic inventory sizes. Listings and account histories currently load as a whole.
- Keep access restricted until those checks pass. For an incident, suspend the affected provider or restrict access at the gateway, disable optional integrations, reconcile pending transactions and restore the last compatible Worker. Preserve migration history and verify readiness before reopening.

## Attribution

Generated illustrations, bundled DM Sans and Fraunces with their OFL licences, and the QR encoder from qrcode-terminal and Kazuhiko Arase with acknowledgements under vendor.
