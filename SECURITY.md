# Griv security policy

## Security model

Griv treats the Node/Express application and PostgreSQL database as the trusted server boundary. Browser-submitted workout time, geofence distances, user identifiers, and authorization decisions are not trusted.

### Authentication and sessions

- Passwords are hashed with bcrypt using a cost factor of 12. Password hashes are never selected into normal view models.
- Passport Local uses a generic login failure message. Login and registration attempts are limited in PostgreSQL by an HMAC of the client IP, so limits apply across application instances without retaining raw IP addresses.
- Authentication regenerates the session before establishing the logged-in Passport state, preventing session fixation.
- Sessions are stored in PostgreSQL. Production cookies are HTTP-only, Secure, SameSite=Lax, path-scoped to `/`, and marked High priority.
- Production refuses to start with session or cron secrets shorter than 32 characters, a non-HTTPS `APP_URL`, or a non-PostgreSQL database URL.

### Authorization and data access

- Authenticated routes use `requireAuthentication` before controller execution.
- Repositories scope user-owned reads and mutations by the authenticated user ID. Workout-session operations acquire a lock only after matching both session ID and user ID.
- All SQL values use PostgreSQL placeholders. The few dynamic SQL fragments are fixed server-controlled clauses, never request content.
- Account deletion locks and deletes the user in a transaction, purges all PostgreSQL sessions belonging to that user, and relies on reviewed foreign-key cascades for gyms, schedules, workouts, samples, partners, and notification logs.

### Browser security

- Every browser state-changing form and JSON request requires a session-bound, 256-bit CSRF token. The bearer-authenticated cron endpoint is intentionally outside browser CSRF protection.
- EJS escapes user values by default. Raw EJS output is limited to server-controlled partials and fixed attribute fragments.
- Helmet sets CSP, HSTS in production, MIME sniffing protection, frame protection, referrer policy, and related headers. CSP blocks objects, frames, inline script attributes, and unapproved network destinations.
- Google Maps requires allowlisted Google script, image, and connection origins. `style-src 'unsafe-inline'` remains enabled because Maps renders dynamic inline styles; inline scripts remain prohibited.
- Request bodies are limited to 10 KB. Static dotfiles and directory indexes are denied.

### Workout and location integrity

- The server calculates Haversine distance and verified seconds from server timestamps. Submitted elapsed time and client-calculated distances are ignored.
- Samples and check-ins validate coordinate ranges and accuracy. Location sampling and check-in endpoints are rate-limited.
- User ownership is checked before location samples are read or written. Exact coordinates are not returned by dashboard, history, statistics, partner, or email views.
- Location samples are deleted when the owning account or workout session is deleted.

### Email, invitations, and cron

- Invitation links contain 256-bit random tokens. Only SHA-256 token digests are stored, and invitations expire after seven days and are single-use.
- Workout email logs have uniqueness constraints preventing duplicate sends. Temporary failures use bounded retry/backoff; permanent failures are not retried.
- Production never logs email bodies, coordinates, request bodies, passwords, tokens, or complete exception objects. Development email previews intentionally contain recipient data and invitation URLs and must not be enabled in shared production logs.
- The cron endpoint requires an HTTPS bearer secret of at least 32 characters and compares SHA-256 digests with a timing-safe operation. The secret must never be placed in a URL.

## Known limitations

- Griv does not yet support password reset, MFA, email verification, account-recovery codes, or a user-facing session/device list.
- Authentication limits are keyed by HMAC-protected client IP. Large NAT/shared-network populations may share a limit, while attackers with many source IPs can distribute attempts. Edge/WAF rate limiting is recommended in addition to application limits.
- The CSP permits inline styles for Google Maps compatibility. Removing that allowance requires replacing Maps or isolating it behind a separately constrained document.
- Detailed location samples and duplicated start/end coordinates are covered by the configurable 30, 90, 180, or 365-day retention process. Operators must actually schedule `npm run locations:cleanup` or the protected equivalent endpoint; backups need a separate, reviewed deletion policy.
- Individual samples can be deleted after a workout is no longer active. Active-session deletion is blocked because those samples are inputs to the server-side verified-time chain. Aggregate workout outcomes remain after coordinates are removed.
- PostgreSQL transport encryption depends on deployment configuration. Production enables TLS and verifies certificates by default. `DATABASE_SSL_REJECT_UNAUTHORIZED=false` is available only for managed providers that cannot supply a verifiable chain and weakens protection against database endpoint impersonation.
- Registration responses can reveal that an email cannot be reused. Login responses do not reveal whether an account exists.
- Application rate-limit records and notification logs require normal operational retention/cleanup policies.

## Secret and deployment requirements

- Never commit `.env`; it is ignored by Git.
- Use independent random values for `SESSION_SECRET` and `CRON_SECRET`.
- Restrict the Google Maps browser key by exact production origins and by Maps JavaScript API plus Places API only.
- Restrict database access to the application network and use a dedicated least-privilege database role.
- Set `APP_URL` to the exact public HTTPS origin. Terminate TLS at the trusted proxy and keep Express `trust proxy` limited to one hop unless the topology is explicitly reviewed.
- Run `npm audit` in CI and before deployment. Review lockfile changes and do not automatically apply breaking audit fixes without tests.

## Responsible disclosure

Please do not publish suspected vulnerabilities or access data that is not yours. Use the repository host's private security-advisory feature to contact the maintainers. If private advisories are unavailable, contact the maintainer through the private support channel listed by the deployed service and request an encrypted reporting method.

Include the affected route or component, reproduction steps, impact, and any suggested mitigation. Remove passwords, session cookies, invitation tokens, precise coordinates, and personal data from reports. Maintainers should acknowledge a report promptly, provide status updates during investigation, and coordinate disclosure after a fix is available.
