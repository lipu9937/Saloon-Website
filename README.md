# Salon & Spa Booking Management Platform

A full-stack salon, spa, and beauty-parlour management website with two separate experiences:

1. **Admin Dashboard** – the owner and staff manage the website, services, appointments, customers, offers, schedules, and automated messages.
2. **Customer Website** – customers explore the business, view services and prices, choose a staff member (optional), and book, reschedule, or cancel appointments.

The platform also includes an appointment assistant that can respond to eligible incoming-call events with a booking link, send appointment reminders, manage a cancellation waitlist, and re-engage customers who have not visited for a configurable number of days.

> **Important:** An ordinary website cannot detect every phone call made to an owner's personal mobile number. Incoming-call automation requires a supported telephony provider/virtual business number or phone-system integration that sends call events to the backend. Configure customer messaging only for people who have provided the required consent, and follow local telecom, privacy, and WhatsApp/SMS provider rules.

---

# Quick Start: Run This Project

This repository contains a working implementation of the platform described in this README: a React customer website, an admin dashboard, and an Express + MongoDB API with background jobs for reminders, waitlist offers, missed-call follow-up and re-engagement.

## What you need

- **Node.js 18 or newer** (check with `node -v`) and npm. That is all.
- **MongoDB is optional.** If MongoDB is running on your computer the app uses it. If not, the app starts a built-in database automatically and stores the data in `server/.data`. The first start downloads MongoDB once (about 1 to 2 minutes, needs internet). Later starts take seconds.
- Redis is **not** required. Background jobs run inside the API process.

## 1. Install

From the project root:

```bash
npm run setup
```

## 2. Start

```bash
npm run dev
```

This starts the API and the website together. On the very first start with an empty database, demo data and accounts are created automatically (you will see them printed in the terminal).

| What | URL |
|---|---|
| Customer website | http://localhost:5173 |
| Admin dashboard (sign in as owner/manager/staff) | http://localhost:5173/admin |
| API health check | http://localhost:5050/api/health |

Wait until the terminal shows `API listening on http://localhost:5050` and `Local: http://localhost:5173/`, then open the website.

Demo accounts:

| Role | Email | Password |
|---|---|---|
| Owner | `owner@salon.test` | `Owner@12345` |
| Manager | `manager@salon.test` | `Manager@12345` |
| Staff | `staff@salon.test` | `Staff@12345` |
| Customer | `customer@salon.test` | `Customer@12345` |

Change or delete these accounts before going live. To reset the demo data at any time, stop the app and run `npm run seed`.

## 3. Optional configuration

Everything works without a `.env` file. To change settings, copy `server/.env.example` to `server/.env` (Windows: `copy server\.env.example server\.env`) and edit it:

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | Use your own MongoDB or an Atlas cluster instead of the automatic choice |
| `PORT` | API port (default 5050). If you change it, start the client with `VITE_API_PROXY=http://localhost:<port>` |
| `JWT_SECRET` | Long random string (required in production) |
| `MESSAGING_PROVIDER` | `console` (default) prints messages in the terminal; `twilio` sends real SMS/WhatsApp |
| `AUTO_SEED` | Set to `false` to stop demo data being created on an empty database |

To run MongoDB yourself with Docker instead: `docker run -d --name salon-mongo -p 27017:27017 mongo:7`.

## 4. Try it out

1. **Book as a customer:** open the website, click **Book an appointment**, pick a service, date and time, sign in as the demo customer and confirm. The confirmation message appears in the server terminal.
2. **Manage as the owner:** sign in as `owner@salon.test`, then open **Appointments**, **Services**, **Staff** and **Website & settings**. Changes to services, prices, hours and business details show on the public website straight away.
3. **Test reminders:** in **Website & settings**, set "Send reminder (hours before)" to 48 and save. Book an appointment for tomorrow. Within a minute the reminder is printed in the server terminal and logged under **Messages**.
4. **Test the waitlist:** as the owner, set "Slot interval" to `600` in **Website & settings**, so each stylist has one slot a day (10:00 AM). Then:
   - Book **Haircut & Styling** for tomorrow as the demo customer. It takes the only slot.
   - Register a second customer account, pick the same service and date, and choose **Join the waitlist** (use 09:00 to 12:00).
   - As the owner, cancel the first appointment in **Appointments**. The second customer's offer message, with a claim link held for the configured time, is printed in the server terminal. Open the link while signed in as that customer to book the slot.
   - Set the slot interval back to `30` afterwards.
5. **Test missed-call follow-up:** in **Website & settings**, turn on "Send the booking link after a missed call". Then simulate a provider webhook (the demo customer's phone is `+919999999999`):

```bash
export TELEPHONY_WEBHOOK_SECRET=change-me          # the same value as in server/.env
BODY='{"callId":"call-001","event":"missed_call","from":"+919999999999"}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$TELEPHONY_WEBHOOK_SECRET" | awk '{print $NF}')
curl -X POST http://localhost:5050/api/webhooks/telephony/call \
  -H "Content-Type: application/json" -H "x-signature: $SIG" -d "$BODY"
```

Put the same `TELEPHONY_WEBHOOK_SECRET=change-me` line in `server/.env` first (the server restarts automatically when you save code, but restart it yourself after editing `.env`). An invalid signature returns `401`, and the same `callId` is only processed once.

## Run the tests

```bash
npm test
```

These cover slot generation, buffers, breaks, leave, closed days, notice periods and webhook signature checks. They do not need a database.

## Build for production

```bash
npm run build                       # outputs client/dist
cd server && NODE_ENV=production npm start
```

See `docs/DEPLOYMENT.md` for hosting, environment variables and running the job worker as a separate process (`npm run worker`). Endpoint details are in `docs/API.md`.

## Use real SMS / WhatsApp

Set `MESSAGING_PROVIDER=twilio` in `server/.env` and fill in `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_SMS_FROM` and, for WhatsApp, `TWILIO_WHATSAPP_FROM`. Use sandbox numbers while testing. Customers choose SMS, WhatsApp or email on their appointments page. Offers and re-engagement messages are only sent to customers who ticked the consent box.

## Troubleshooting

| Problem | Fix |
|---|---|
| First start seems stuck on "Starting the built-in database" | It is downloading MongoDB once (1 to 2 minutes). Wait for `Built-in database ready` |
| `Could not start the built-in database` | No internet for the one-time download, or a firewall blocked it. Install MongoDB or run the Docker command above, then start again |
| `Could not connect to MongoDB using MONGODB_URI` | The address in `server/.env` is wrong or the database is down. Fix it, or delete the line to use the automatic option |
| `Port 5050 is already in use` | Close the other program, or set a different `PORT` (see the configuration table) |
| Website says "Cannot reach the server" | The API is not running yet. Check the terminal for errors from the `[api]` lines |
| `npm run setup` fails | Check `node -v` is 18 or higher, then delete any `node_modules` folders and run it again |
| Can't sign in | Use the demo passwords above, or run `npm run seed` to reset them |
| Times look off by hours | Set "Timezone offset from UTC" in **Website & settings** (India is `330`) |

## Implementation status

**Included:** public website with live service menu and opening hours; customer sign-up/login, booking, cancel, reschedule, waitlist and communication preferences; admin dashboard, appointments (list, check-in, complete, no-show, cancel, phone/walk-in booking), services, staff (skills, breaks, days off), customers with CSV export, waitlist view, message history and website settings; role-based access control enforced on the server; server-side availability with double-booking protection and idempotent booking; confirmation and reminder messages; waitlist offers with expiry and hand-over to the next customer; consent-checked re-engagement with cooldown; signed missed-call webhook; audit log for admin changes.

**Simplified compared with the full spec above (good next steps):**
- Authentication uses a JWT access token kept in the browser. No refresh tokens, OTP login or password reset yet.
- Background jobs use `node-cron` instead of BullMQ + Redis, so there is no retry queue or dead-letter handling.
- Double-booking is prevented with a unique index plus a post-insert overlap check, not multi-document transactions, so it works on a standalone MongoDB.
- The business timezone is a fixed UTC offset (no daylight-saving handling).
- Email is logged only. SMS and WhatsApp work through Twilio.
- Not yet built: coupons, loyalty and referrals, reviews, payments and deposits, image uploads and gallery, add-ons and packages, rooms/resources, charts and revenue reports beyond the dashboard numbers, Playwright end-to-end tests and database-backed API tests.

> Tested: the unit tests, an end-to-end API test (booking, double-booking race, cancel, waitlist offer and claim, reschedule, admin screens, role permissions, webhook) and a browser-style test of every page and the booking flow, all against a MongoDB-compatible database. The one-time download of the built-in database could not be tested in the build environment (no internet), so if it fails on your network use the Docker or Atlas option.


---

## 1. Project Goals

- Give the business owner control over all customer-facing website content.
- Make appointment booking simple on mobile and desktop.
- Prevent double-booking of staff, rooms, or appointment slots.
- Reduce missed appointments with automatic reminders.
- Fill cancelled appointments through a fair waitlist process.
- Bring inactive customers back with personalised re-engagement messages.
- Keep a record of customers, appointments, payments, and communication history.

## 2. User Roles

| Role | Access |
|---|---|
| Super Admin / Owner | Full access to settings, staff, services, bookings, customers, reports, and website content |
| Manager | Manage bookings, customers, staff schedules, and operational reports according to permissions |
| Staff / Beautician | View their schedule and assigned appointments; update appointment status |
| Customer | Browse the public website and manage their own bookings and profile |

Use role-based access control (RBAC) on the backend. Hiding a button in the frontend is not sufficient authorization.

## 3. Main Features

### 3.1 Admin Dashboard

**Dashboard overview**
- Today's appointments, upcoming appointments, completed appointments, and cancellations.
- Revenue summaries and popular services.
- New customers, returning customers, and inactive customers.
- Waitlist count and reminder/message delivery status.

**Website content management**
- Update business name, logo, photos, address, map link, phone number, email, opening hours, and social links.
- Add, edit, publish, unpublish, and delete services.
- Manage service categories, descriptions, duration, price, discounts, and images.
- Manage banners, gallery images, testimonials, FAQs, policies, and announcements.
- Changes published by the admin appear on the customer website without a code deployment.

**Service management**
- Create categories such as Hair, Skin, Spa, Makeup, Nails, and Packages.
- Set service duration, price, buffer time, and optional deposit.
- Mark a service as available or unavailable.
- Support add-ons and package deals.

**Staff and resource management**
- Add staff profiles, skills, working hours, breaks, leave, and service eligibility.
- Configure rooms, chairs, or other limited resources if required.
- Assign appointments manually or automatically.
- Prevent appointments outside staff working hours or during leave.

**Appointment management**
- Calendar views: day, week, and month.
- Search and filter by date, customer, staff, service, and status.
- Create, confirm, reschedule, cancel, check in, complete, or mark as no-show.
- Add internal notes.
- View appointment and message history.
- Configure booking lead time, cancellation deadline, slot interval, and buffer time.

**Customer management**
- Customer profile with contact details and consent preferences.
- Booking history, visit count, last visit, total spend, and notes.
- Customer tags such as New, Regular, VIP, and Inactive.
- Export permitted customer records for business reporting.

**Waitlist management**
- Let a customer request a fully booked date/time or a preferred time range.
- Store service, date, preferred time range, staff preference, and notification preference.
- When a matching appointment is cancelled, identify eligible waitlisted customers.
- Notify the first eligible customer with a secure booking/claim link.
- Give the offer a configurable expiry period.
- If the offer expires or is declined, notify the next eligible customer.
- Remove the waitlist entry when a booking is successfully confirmed.

**Promotions and loyalty**
- Create coupon codes, limited-time offers, referral codes, and loyalty points.
- Configure eligibility, expiry, minimum spend, and usage limits.
- Show active offers on the customer website.

**Reports**
- Booking and cancellation trends.
- Revenue by date, service, and staff member.
- New versus returning customers.
- No-show rate and waitlist conversion.
- Export reports to CSV.

### 3.2 Customer Website

- Responsive home page with business details, services, offers, and gallery.
- Service category and service detail pages.
- Service duration, price, and available staff shown clearly.
- Booking flow: choose service → choose date → choose available time → enter details → confirm.
- Customer sign-up/login using secure authentication or verified OTP.
- View upcoming and past appointments.
- Reschedule or cancel according to the business policy.
- Join a waitlist when a preferred slot is unavailable.
- Receive booking confirmation and reminders through enabled channels.
- View business address, map, opening hours, phone number, and contact links.
- Optional customer reviews and ratings, subject to admin moderation.

### 3.3 Appointment Assistant and Automated Messaging

The assistant is an event-driven backend service. It should use approved message templates and deterministic booking rules; an LLM may help classify an enquiry or personalise wording, but it must never invent availability or confirm a booking that the booking service has not saved.

#### A. Incoming-call booking invitation

**Desired flow**
1. A customer calls the business number.
2. The connected telephony provider sends a call event/webhook to the backend.
3. The backend checks the event type and whether the caller's number is available and eligible for contact.
4. If the call is missed or otherwise meets the configured rule, send a short SMS or WhatsApp message containing the customer booking link.
5. The customer opens the link and books a slot on the website.
6. The system sends a booking confirmation after the appointment is successfully created.

Example message:

> Hi! Thanks for contacting **[Business Name]**. You can view our services and book your preferred appointment here: [Booking Link]. Reply STOP to opt out of SMS messages.

**Implementation note:** A call webhook does not automatically grant permission to send promotional messages. Separate service/transactional messages from marketing messages, collect and store consent where required, support opt-out, and check provider and regional requirements. Do not send messages for every call by default.

#### B. Appointment confirmation

After a booking is successfully saved:
- Send confirmation by the customer's selected, consented channel.
- Include service, date, time, location, and a secure manage-booking link.
- Include the cancellation/rescheduling policy.
- Record provider message ID, status, timestamp, and any delivery error.

#### C. One-day appointment reminder

- Schedule a reminder for 24 hours before the appointment (configurable).
- Re-check that the appointment is still confirmed before sending.
- Include appointment details and a secure reschedule/cancel link.
- Optionally send a second reminder a few hours before the appointment.
- Do not send reminders for cancelled or completed appointments.

#### D. Cancellation and waitlist automation

1. Customer or admin cancels an appointment.
2. Backend releases the relevant slot/resource inside a database transaction or equivalent safe operation.
3. Find waitlist entries matching the service, date, time range, staff preference, and other constraints.
4. Offer the slot to the highest-priority eligible entry.
5. Send a secure claim link with an expiry time.
6. Temporarily hold the slot while the customer responds, if supported by the booking design.
7. On confirmation, re-check availability and atomically create the appointment.
8. If the offer expires or is declined, release the hold and offer the slot to the next eligible customer.

**Important booking rule:** Do not silently book a slot for a waitlisted customer unless the customer explicitly opted into automatic booking and the business has clearly disclosed that policy. The safer default is to offer the slot and require customer confirmation.

#### E. Inactive-customer re-engagement

- Calculate inactivity from the customer's last completed visit, not from the last booking attempt.
- Admin can configure intervals, for example 60, 90, or 120 days.
- Send at most one message per campaign/customer and apply a cooldown to prevent repeated messages.
- Exclude customers who opted out, have invalid contact details, or are otherwise ineligible.
- Provide an unsubscribe/opt-out method and record the campaign result.

Example:

> Hi [Customer Name], it's been a while since your last visit to [Business Name]. We'd love to welcome you back! Explore our latest services and book here: [Booking Link]. Reply STOP to opt out.

Re-engagement is marketing communication in many jurisdictions. Send it only when the required marketing consent and provider rules permit it.

### 3.4 Notifications

Support one or more channels:
- SMS through a provider such as Twilio or an appropriate local provider.
- WhatsApp Business Platform through an approved provider/API.
- Email through an email service.

Keep notification delivery separate from appointment creation. A provider outage must not cause a booking to be lost.

## 4. Suggested Technology Stack

This project can be built with the MERN stack.

| Layer | Suggested technology |
|---|---|
| Frontend | React + Vite |
| UI | Tailwind CSS + shadcn/ui (optional) |
| Routing | React Router |
| Server state | TanStack Query |
| Backend | Node.js + Express.js |
| Database | MongoDB + Mongoose |
| Authentication | JWT access tokens + secure refresh/session strategy; OTP provider if enabled |
| Background jobs | BullMQ + Redis |
| Real-time updates | Socket.IO (optional) |
| SMS / WhatsApp | Twilio or an approved regional/WhatsApp Business provider |
| Incoming calls | Telephony provider with signed webhooks and call-event support |
| Email | Resend, SendGrid, or another email provider |
| Image storage | Cloudinary or S3-compatible storage |
| Testing | Vitest, React Testing Library, Supertest, and Playwright |
| Deployment | Vercel (frontend), Render/Railway/AWS (backend), MongoDB Atlas, managed Redis |

Provider availability, pricing, sender registration, template approval, and local compliance vary. Choose providers based on the country where the business operates.

## 5. High-Level Architecture

```text
Customer Website (React)              Admin Dashboard (React)
          |                                      |
          +------------------+-------------------+
                             |
                       Express API
                             |
       +---------------------+----------------------+
       |                     |                      |
 Authentication        Booking Service        Admin/CMS Service
       |                     |                      |
       +---------------------+----------------------+
                             |
                         MongoDB
                             |
                     Event / Job Queue
                             |
                         Redis
                             |
                    Background Workers
       +---------------------+----------------------+
       |                     |                      |
 Appointment reminders   Waitlist processor   Re-engagement jobs
       |                     |                      |
       +---------------------+----------------------+
                             |
                    Notification Service
                             |
                  SMS / WhatsApp / Email

Incoming call provider
          |
   Signed call webhook
          |
     Express API
          |
  Eligibility + consent check
          |
  Notification job queue
```

## 6. Suggested Project Folder Structure

```text
salon-spa-platform/
├── client/
│   ├── public/
│   └── src/
│       ├── app/
│       ├── assets/
│       ├── components/
│       ├── features/
│       │   ├── auth/
│       │   ├── booking/
│       │   ├── services/
│       │   ├── customer/
│       │   └── admin/
│       ├── layouts/
│       ├── pages/
│       │   ├── public/
│       │   ├── customer/
│       │   └── admin/
│       ├── routes/
│       ├── services/
│       ├── hooks/
│       ├── utils/
│       └── main.jsx
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   │   ├── booking/
│   │   │   ├── availability/
│   │   │   ├── waitlist/
│   │   │   ├── notifications/
│   │   │   └── telephony/
│   │   ├── jobs/
│   │   ├── workers/
│   │   ├── validators/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   └── tests/
│
├── docs/
│   ├── API.md
│   ├── DATABASE.md
│   └── DEPLOYMENT.md
├── .gitignore
├── .env.example
├── package.json
└── README.md
```

## 7. Core Database Collections

The exact schema can evolve during development. Store dates in UTC and convert them to the business/customer timezone for display.

### User
- `name`
- `email`
- `phone`
- `passwordHash` or external authentication identifier
- `role` (`owner`, `manager`, `staff`, `customer`)
- `isActive`
- `createdAt`

### CustomerProfile
- `userId`
- `dateOfBirth` (optional; collect only if needed)
- `lastCompletedVisitAt`
- `totalVisits`
- `tags`
- `communicationPreferences`
- `consents` (channel, purpose, status, source, timestamp, policy version)
- `marketingOptOutAt`

### Service
- `name`
- `categoryId`
- `description`
- `durationMinutes`
- `bufferMinutes`
- `price`
- `image`
- `isActive`
- `eligibleStaffIds`

### Staff
- `userId`
- `displayName`
- `skills`
- `workingHours`
- `breaks`
- `leaveDates`
- `isActive`

### Appointment
- `customerId`
- `serviceId`
- `staffId`
- `resourceId` (optional)
- `startAt`
- `endAt`
- `status` (`pending`, `confirmed`, `cancelled`, `completed`, `no_show`)
- `priceSnapshot`
- `bookingSource`
- `cancellationReason`
- `createdAt`
- `updatedAt`

### WaitlistEntry
- `customerId`
- `serviceId`
- `preferredDate`
- `preferredStartAt`
- `preferredEndAt`
- `staffId` (optional)
- `status` (`waiting`, `offered`, `booked`, `expired`, `cancelled`)
- `offerExpiresAt`
- `createdAt`

### Notification
- `customerId`
- `appointmentId` (optional)
- `channel`
- `purpose` (`booking_confirmation`, `reminder`, `waitlist_offer`, `call_followup`, `re_engagement`)
- `templateId`
- `providerMessageId`
- `status` (`queued`, `sent`, `delivered`, `failed`, `skipped`)
- `scheduledAt`
- `sentAt`
- `error`

### BusinessSettings
- `businessName`
- `logo`
- `contactDetails`
- `address`
- `timezone`
- `openingHours`
- `bookingRules`
- `reminderSettings`
- `waitlistSettings`
- `reEngagementSettings`
- `publishedWebsiteContent`

### AuditLog
- `actorId`
- `action`
- `entityType`
- `entityId`
- `metadata`
- `createdAt`

Add indexes for common lookups, including appointment start/end times, staff IDs, customer IDs, waitlist status/date, and notification schedule/status. Add unique or idempotency constraints where appropriate.

## 8. Booking and Availability Rules

Availability must be calculated on the backend. Never trust a list of available slots submitted by the browser.

1. Read the service duration and buffer time.
2. Read business opening hours and special closures.
3. Find eligible staff and their working hours, breaks, and leave.
4. Find existing appointments and active slot holds.
5. Find available resources if the business uses rooms or chairs.
6. Generate valid start times based on the configured slot interval.
7. Re-check availability when the customer confirms.
8. Save the appointment using a transaction or another concurrency-safe strategy.

**Preventing double bookings**
- Use a transaction and appropriate database constraints/locking strategy.
- Make booking requests idempotent so retrying a request does not create duplicate appointments.
- Re-check conflicts at confirmation time.
- Expire temporary slot holds automatically.
- Test two customers trying to book the same slot at the same time.

## 9. Example API Endpoints

All protected routes must enforce authentication, role permissions, input validation, and ownership checks.

### Public
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/public/business` | Get published business details |
| GET | `/api/public/services` | List active services |
| GET | `/api/public/services/:id` | Get service details |
| GET | `/api/public/availability` | Search available slots |
| POST | `/api/auth/register` | Register customer |
| POST | `/api/auth/login` | Customer/admin login |
| POST | `/api/auth/otp/request` | Request OTP (if enabled) |
| POST | `/api/auth/otp/verify` | Verify OTP (if enabled) |

### Customer
| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/customer/appointments` | Create appointment |
| GET | `/api/customer/appointments` | List own appointments |
| GET | `/api/customer/appointments/:id` | View own appointment |
| PATCH | `/api/customer/appointments/:id/cancel` | Cancel own appointment |
| PATCH | `/api/customer/appointments/:id/reschedule` | Reschedule own appointment |
| POST | `/api/customer/waitlist` | Join waitlist |
| DELETE | `/api/customer/waitlist/:id` | Leave waitlist |
| PATCH | `/api/customer/communication-preferences` | Update consent/preferences |

### Admin
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/admin/dashboard` | Dashboard metrics |
| CRUD | `/api/admin/services` | Manage services |
| CRUD | `/api/admin/staff` | Manage staff |
| GET | `/api/admin/appointments` | Search all appointments |
| PATCH | `/api/admin/appointments/:id/status` | Update appointment status |
| CRUD | `/api/admin/customers` | Manage customer records |
| GET | `/api/admin/waitlist` | View waitlist |
| CRUD | `/api/admin/offers` | Manage offers |
| GET/PATCH | `/api/admin/settings` | Read/update business settings |
| GET | `/api/admin/reports` | View reports |
| GET | `/api/admin/notifications` | View message delivery history |

### Provider webhooks
| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/webhooks/telephony/call` | Receive incoming-call events |
| POST | `/api/webhooks/messaging/status` | Receive delivery-status updates |
| POST | `/api/webhooks/payment` | Receive payment events, if payments are enabled |

Verify webhook signatures, reject invalid requests, and make webhook processing idempotent.

## 10. Background Jobs

Use a queue such as BullMQ so scheduled work survives server restarts.

| Job | Trigger | Required checks |
|---|---|---|
| Appointment reminder | Scheduled for 24 hours before appointment | Appointment still confirmed; consent/channel eligible |
| Optional second reminder | Configured interval before appointment | Appointment still confirmed |
| Waitlist offer | Matching appointment cancellation | Slot still available; customer still eligible |
| Waitlist offer expiry | Offer expiry time | Offer still pending; continue to next eligible customer |
| Inactive-customer campaign | Daily scheduled scan | Last completed visit exceeds configured days; consent and cooldown checks |
| Call follow-up | Eligible incoming-call webhook | Correct call event; caller number available; messaging eligibility |
| Notification retry | Provider failure/transient error | Retry policy, idempotency, and provider limits |

Use retry limits, exponential backoff, dead-letter handling, and structured logs. Do not retry permanent errors indefinitely.

## 11. Environment Variables

Create `.env` files locally and never commit real secrets.

Example `server/.env.example`:

```env
NODE_ENV=development
PORT=5050
CLIENT_URL=http://localhost:5173

MONGODB_URI=mongodb://127.0.0.1:27017/salon_spa
JWT_ACCESS_SECRET=replace_with_a_long_random_secret
JWT_REFRESH_SECRET=replace_with_another_long_random_secret

REDIS_URL=redis://127.0.0.1:6379

BUSINESS_TIMEZONE=Asia/Kolkata

SMS_PROVIDER=
SMS_API_KEY=
SMS_API_SECRET=
SMS_SENDER_ID=

WHATSAPP_PROVIDER=
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_WEBHOOK_VERIFY_TOKEN=

TELEPHONY_PROVIDER=
TELEPHONY_ACCOUNT_ID=
TELEPHONY_AUTH_TOKEN=
TELEPHONY_WEBHOOK_SECRET=

EMAIL_PROVIDER=
EMAIL_API_KEY=
EMAIL_FROM=

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

PAYMENT_PROVIDER=
PAYMENT_PUBLIC_KEY=
PAYMENT_SECRET_KEY=
```

Only configure the providers you actually use. Use a secrets manager for production secrets. Do not expose private API keys in frontend environment variables.

## 12. Local Development Setup

> This repository already includes working scripts. Follow **Quick Start** at the top of this file. The generic notes below are the original guidance (BullMQ/Redis and the separate worker are optional here).

### Prerequisites
- Node.js LTS
- npm
- MongoDB local instance or MongoDB Atlas
- Redis (for background jobs)
- Provider sandbox accounts for messaging/telephony integrations (optional during initial development)

### Install

```bash
git clone <your-repository-url>
cd salon-spa-platform

# Install root dependencies if your root package.json defines workspaces/scripts
npm install

# Install frontend dependencies
cd client
npm install

# Install backend dependencies
cd ../server
npm install
```

Create `server/.env` using `.env.example` as a guide and configure the database. Start MongoDB and Redis.

### Run the application

In separate terminals:

```bash
# Terminal 1 - backend
cd server
npm run dev

# Terminal 2 - frontend
cd client
npm run dev

# Terminal 3 - background worker (if configured as a separate process)
cd server
npm run worker
```

Open the Vite URL printed in the terminal (usually `http://localhost:5173`). The API commonly runs at `http://localhost:5050`.

Add these scripts to the relevant `package.json` files during implementation:

```json
{
  "scripts": {
    "dev": "nodemon src/server.js",
    "start": "node src/server.js",
    "worker": "node src/workers/index.js",
    "test": "jest"
  }
}
```

The example scripts are illustrative; adjust the test runner and entry points to match the implementation.

## 13. Security, Privacy, and Reliability

- Hash passwords with Argon2 or bcrypt; never store plain-text passwords or OTPs.
- Use secure, HTTP-only cookies where appropriate, CSRF protection where needed, and rate limits on authentication and booking endpoints.
- Validate and sanitize all user input on the server.
- Enforce RBAC and customer ownership checks for every protected resource.
- Verify telephony, messaging, and payment webhook signatures.
- Keep provider credentials on the backend.
- Store communication consent with purpose, channel, source, timestamp, and policy version.
- Honour opt-outs promptly and maintain suppression lists.
- Use approved templates where the messaging platform requires them.
- Minimise personal data collection, define retention periods, and provide a process for data access/deletion requests where applicable.
- Avoid exposing customer phone numbers or appointment details in public URLs.
- Use secure, expiring, single-purpose links for appointment management and waitlist claims.
- Maintain audit logs for admin changes and appointment status updates.
- Back up the database and test restoration.
- Follow applicable privacy, consumer, and telecom regulations in the business's operating region.

## 14. Testing Plan

### Frontend tests
- Customer can browse services and view service details.
- Customer can select a valid date and available slot.
- Customer sees validation errors for missing or invalid details.
- Customer can view their own appointments.
- Admin can add/edit services and publish website content.
- Staff sees only appointments permitted by their role.

### Backend tests
- Unauthenticated users cannot access protected endpoints.
- Customers cannot view or modify another customer's appointment.
- Inactive services cannot be booked.
- Booking outside opening hours is rejected.
- Staff leave and existing appointments are excluded from availability.
- Two simultaneous requests cannot book the same staff/resource slot.
- Repeated idempotency keys do not create duplicate appointments.
- Cancellation releases the slot correctly.
- Waitlist matching respects service, date, time range, and staff preferences.
- Expired waitlist offers move to the next eligible customer.
- Reminder jobs skip cancelled appointments.
- Marketing jobs skip opted-out customers.
- Invalid webhook signatures are rejected.
- Provider failures are logged and retried safely.

### End-to-end tests
- Customer books an appointment from the public website.
- Customer receives a confirmation in provider test mode.
- Reminder is scheduled and sent in a controlled test.
- Customer cancels and a waitlisted customer receives an offer.
- Waitlisted customer claims the slot and the booking is confirmed.
- Eligible inactive customer receives one re-engagement message.
- Admin changes a service price and the public website reflects the published update.

Use provider sandbox/test numbers and mock clocks for scheduled-message tests. Never send real marketing messages from automated test runs.

## 15. Recommended Development Phases

### Phase 1 – Foundation
- Create React and Express applications.
- Connect MongoDB.
- Implement authentication and role permissions.
- Build business settings and responsive public website.
- Build admin dashboard layout.

### Phase 2 – Services, Staff, and Booking
- Service/category management.
- Staff schedules, breaks, and leave.
- Availability calculation.
- Customer booking, cancellation, and rescheduling.
- Admin calendar and appointment management.
- Double-booking prevention and tests.

### Phase 3 – Notifications
- Notification service abstraction.
- Booking confirmations.
- One-day reminders.
- Delivery logs and opt-out/preferences.
- SMS/WhatsApp/email sandbox integration.

### Phase 4 – Waitlist Automation
- Waitlist sign-up.
- Matching and priority rules.
- Secure slot offer links and expiry.
- Confirmation flow and concurrency tests.

### Phase 5 – Call Assistant and Retention
- Telephony provider integration and signed call webhooks.
- Eligible missed-call follow-up with booking link.
- Configurable inactive-customer campaigns.
- Consent checks, suppression, cooldowns, and analytics.

### Phase 6 – Business Growth Features
- Coupons, loyalty, reviews, and referrals.
- Revenue and customer analytics.
- CSV reports.
- Optional online deposits/payments.
- Production monitoring, backups, and deployment.

Build and test each phase before moving to the next. A useful first release is the public website, admin CMS, staff schedule, booking calendar, and confirmation/reminder workflow. Add call automation and marketing campaigns only after consent and provider integrations are working correctly.

## 16. Future Enhancements

- AI website chat assistant that answers questions using published business information.
- AI-assisted service recommendations, with clear explanations and no medical claims.
- Voice assistant for enquiries, connected to a supported phone system.
- Multi-branch management with branch-specific staff, services, and schedules.
- Memberships and prepaid packages.
- Online deposits and refunds.
- QR check-in at the salon.
- Customer feedback and review requests after completed appointments.
- Multi-language website and messages.
- Advanced analytics for repeat visits, service popularity, and campaign performance.

## 17. Definition of Done

The first production-ready release should meet these conditions:

- Admin can update website content without developer involvement.
- Customer can book, view, cancel, and reschedule within configured rules.
- Backend prevents conflicting bookings.
- Appointment confirmation and 24-hour reminder jobs work reliably.
- Cancellation can trigger a waitlist offer and safely transfer the slot after customer confirmation.
- Call follow-up works only through a configured telephony integration and eligible contact rules.
- Inactive-customer campaigns use last completed visit, configurable intervals, consent checks, and cooldowns.
- Admin can inspect appointment and notification history.
- Automated tests cover permissions, booking conflicts, cancellations, waitlist progression, and message eligibility.
- Production secrets are protected and backups/monitoring are configured.

---

## Project Summary

**Project name:** Salon & Spa Booking Management Platform

**Purpose:** A configurable website and appointment-management system for salons, spas, and beauty parlours. The owner controls the public website through an admin dashboard, while customers can discover services and manage their appointments. Background automation handles reminders, eligible missed-call booking invitations, waitlist offers after cancellations, and consent-based customer re-engagement.
