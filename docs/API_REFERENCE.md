# LIFE LINK REST API Reference

Base URL: `/api`

## Health & Public Endpoints
- `GET /api/health` — Service, database, Supabase, and SMTP status.
- `GET /api/public/overview` — Live blood group unit totals, verified hospitals, and network counts.
- `POST /api/public/contact` — Submit a public contact inquiry.

## Authentication & Profile
- `POST /api/auth/register` — Register donor or hospital account via Supabase Auth + create DB profile.
- `POST /api/auth/login` — Authenticate and return session token.
- `POST /api/auth/bootstrap` — Provision DB profile for an existing Supabase Auth JWT.
- `GET /api/auth/me` — Fetch authenticated user profile & organization link.
- `PATCH /api/auth/me` — Update own name, phone, and notification preferences (role changes blocked).
- `DELETE /api/auth/me` — Soft-delete and anonymize own account.

## Donor Endpoints
- `GET /api/donors/search` — Privacy-safe search of verified, consenting donors.
- `GET /api/donors/me` — Donor self-profile, donation history, and match invitations.
- `PATCH /api/donors/me` — Update donor profile, availability, and privacy consent flags.
- `PATCH /api/donors/matches/:matchId` — Accept or decline a match invitation.
- `POST /api/donors/:donorId/contact` — Verified hospital/admin privacy-safe match outreach.
- `POST /api/donors/:donorId/report` — Report suspicious or inaccurate donor profile.

## Blood Request Endpoints
- `GET /api/requests/public` — List verified active public blood requests.
- `GET /api/requests` — Role-scoped blood requests.
- `POST /api/requests` — Create blood request (duplicate & idempotency protected; always starts `submitted`/`pending`).
- `PATCH /api/requests/:requestId` — Edit pending request.
- `POST /api/requests/:requestId/verify` — Admin verification decision (`verified` | `rejected`).
- `PATCH /api/requests/:requestId/status` — Strict state-machine status update.
- `POST /api/requests/:requestId/match-donors` — Invite compatible verified donors to a verified request.

## Inventory Endpoints (Verified Organizations & Admin)
- `GET /api/inventory` — List blood units with filters & pagination.
- `POST /api/inventory` — Add traceable unit lot with component-specific shelf-life validation.
- `PATCH /api/inventory/:unitId` — Update storage location or quality status.
- `POST /api/inventory/:unitId/reserve` — Transaction-safe unit reservation.
- `POST /api/inventory/:unitId/issue` — Transaction-safe unit issuance (blocks expired/failed units).
- `POST /api/inventory/:unitId/reconcile` — Release reserved units, discard, or reconcile.
- `GET /api/inventory/movements` — Inventory transaction ledger.
- `POST /api/inventory/scan-expiry` — Mark expired units and emit low-expiry notifications.

## Notifications & Admin
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`
- `GET /api/admin/analytics`, `GET/PATCH /api/admin/users`, `GET /api/admin/organizations`
- `POST /api/admin/organizations/:id/verify`, `POST /api/admin/donors/:id/verify`
- `GET /api/admin/donor-reports`, `GET /api/admin/audit-logs`
