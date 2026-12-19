# API reference (implemented endpoints)

Base URL: `http://localhost:5050/api`. Send `Authorization: Bearer <token>` for protected routes.
Errors are JSON: `{ "error": "message" }`. Times are ISO strings in UTC; dates are `YYYY-MM-DD` in the business timezone.

## Public
| Method | Endpoint | Notes |
|---|---|---|
| GET | `/health` | Liveness check |
| GET | `/public/business` | Published business details, opening hours, timezone offset |
| GET | `/public/services` | Active services with eligible staff |
| GET | `/public/services/:id` | One active service |
| GET | `/public/availability?serviceId=&date=&staffId=` | Slots calculated on the server |
| POST | `/auth/register` | `{ name, email, phone, password, marketingConsent? }` |
| POST | `/auth/login` | `{ email, password }` -> `{ token, user }` |
| GET | `/auth/me` | Current user |

## Customer (role `customer`, own data only)
| Method | Endpoint | Notes |
|---|---|---|
| POST | `/customer/appointments` | `{ serviceId, staffId?, startAt, idempotencyKey? }` |
| GET | `/customer/appointments` | Own appointments |
| GET | `/customer/appointments/:id` | One own appointment |
| PATCH | `/customer/appointments/:id/cancel` | Enforces cancellation deadline |
| PATCH | `/customer/appointments/:id/reschedule` | `{ startAt, staffId? }` |
| POST | `/customer/waitlist` | `{ serviceId, date, fromTime, toTime, staffId? }` |
| GET | `/customer/waitlist` | Own active entries |
| DELETE | `/customer/waitlist/:id` | Leave the list or decline an offer |
| GET | `/customer/waitlist/offer/:token` | Offer details (owner only) |
| POST | `/customer/waitlist/claim/:token` | Re-checks availability, then books |
| PATCH | `/customer/communication-preferences` | `{ channel?, marketing? }` |

## Admin (roles `owner`, `manager`, `staff`)
Staff can only use appointments, limited to their own. Settings changes are owner-only.

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/admin/dashboard` | Metrics (owner, manager) |
| GET, POST, PUT, DELETE | `/admin/services` | Write: owner, manager |
| GET, POST, PUT, DELETE | `/admin/staff` | Write: owner, manager |
| GET | `/admin/appointments?from=&to=&status=&staffId=&q=` | Staff see only their own |
| POST | `/admin/appointments` | Phone / walk-in booking |
| PATCH | `/admin/appointments/:id/status` | `{ status?, reason?, notes?, checkedIn? }` |
| GET | `/admin/availability` | Slots for staff-made bookings |
| GET | `/admin/customers`, `/admin/customers.csv` | Search / export |
| PATCH | `/admin/customers/:id` | Notes and tags |
| GET | `/admin/waitlist`, `/admin/notifications` | Read-only history |
| GET, PATCH | `/admin/settings` | PATCH: owner only |

## Webhooks
`POST /webhooks/telephony/call` with body `{ "callId": "...", "event": "missed_call", "from": "+91..." }`
and header `x-signature` = hex HMAC-SHA256 of the raw body using `TELEPHONY_WEBHOOK_SECRET`.
Invalid signatures get `401`; repeated `callId`s are ignored.
