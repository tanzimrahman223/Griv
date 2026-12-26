# Griv — general accountability beta

A persistent general-purpose goal flow is implemented at /goals. The original gym dashboard remains at /dashboard.

## Run

Use the existing Node 20+ / PostgreSQL project:

1. Copy .env.example to .env and supply a PostgreSQL URL, long SESSION_SECRET and CRON_SECRET, and APP_URL.
2. Run npm ci, npm run db:migrate, then npm start.
3. Register two separate accounts, create a goal, copy its invitation link, sign in as the partner, reopen the link, and accept.
4. The daily schedule starts the following local day. The deadline and timezone are fixed in the commitment.
5. Open /goals for actions, approval queue and friends' rankings.

## Verification and points

- Starting balance: 1,000; verified completion +10; missed/rejected completion subtracts the user's selected 1–100 points; display floor zero.
- Partner must explicitly accept before tasks are created. Partners can withdraw and owners can cancel future work without changing existing points.
- Timer checks elapsed server time, location checks proximity using accuracy and distance, images and written claims require human review. No AI photo recognition or anti-spoof guarantee is claimed.
- Photo evidence is restricted to the accepted signed-in partner; it is erased after a review, cancellation or seven-day review expiration. A partner who fails to review does not cause a points deduction.
- Ranking is among accepted registered partners, not a global leaderboard. Completion rate shows verified over decided tasks; pending reviews are excluded. Points are not money.
- The chosen penalty is points only; no financial or physical punishments.

## Notifications

The server sweeps deadlines and processes the notification outbox each minute; an always-on worker or a secure external scheduler is necessary for timely alerts. An authenticated cron endpoint POST /goals/internal/sweep also exists using the project's cron authentication. Sleeping/free hosts can delay alerts.

With BREVO_API_KEY and EMAIL_FROM configured, Griv delivers invitation and review/missed emails. With GRIV_SMS_ENABLED=true and TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM configured, accepted partners who opt in and provide a phone number receive SMS instead for review/missed notices. No providers were provisioned here. Do not enable live SMS before confirming phone ownership, consent/opt-out handling, provider rules and costs. Unconfigured providers are shown as unconfigured, never sent. Failed/ambiguous delivery is logged rather than automatically double-sent. Invitation links can always be copied manually.

## Testing and launch checklist

- `node --test checks/goalRules.node.js` tests validation, location radius, invitation signing, and image detection without dependencies.
- `npm test` with an isolated TEST_DATABASE_URL runs existing tests and general goal database integration tests.
- Production launch requires real database/HTTP test, end-to-end browser and mobile testing, validated migration and rollback, persistent hosting, secure credential management, consent/phone verification and abuse/rate-limit review, independent security and privacy review, and reviewed legal pages. No AI or SMS vendor costs were incurred.
