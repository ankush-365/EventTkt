# EventTkt: Event Ticket Booking System

A full-stack event ticket booking app. Users sign up, browse and search upcoming concerts, conferences, sports and theatre events, book tickets and cancel bookings. Admins manage events and seating.

- **Backend:** Node.js · TypeScript · Express 5 · Prisma · SQLite · JWT · zod
- **Frontend:** React 19 · TypeScript · Vite · Tailwind CSS 4 · React Router
- **Tests:** Jest + Supertest (98 backend tests) · Vitest + React Testing Library (40 frontend tests) · headless-Chrome end-to-end smoke test

| Document | What's in it |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Design, data model, API contract, where each business rule is enforced |
| [SOLUTION_NOTES.md](SOLUTION_NOTES.md) | How the solution works end to end, the challenges found while building it and how each was solved |
| [docs/test-report-backend.txt](docs/test-report-backend.txt) · [docs/test-report-frontend.txt](docs/test-report-frontend.txt) | Full test runs with coverage |

---

## Features

**Users**
- Register and log in (JWT; the session survives a page refresh and an expired token logs you out automatically)
- Dashboard of all **upcoming** events, soonest first
- Search and filter by **name, venue, category, date range and price range**
- **Book** any number of tickets (limited to the seats available), with a live total. The button is disabled and labelled **Sold out** or **Started** when booking isn't possible.
- **My Bookings**: every booking with its status and the price paid. **Cancel** appears only while a booking can still be cancelled.

**Admins**
- Create, edit and delete events, and **add seats**
- Clear inline errors from the server, e.g. `Event code 'THR-HAMLET' already exists`

**Business rules enforced by the API** (all covered by tests)
- Event codes are unique (case-insensitive) on create **and** update → `409`
- Ticket count must be a whole number ≥ 1 and ≤ seats available. Rejected requests **never change seats**.
- Events that have already started can't be booked
- Each booking stores the user, event, tickets, **total at the booking-time price**, booked-at time and status
- Only the booking's owner can cancel it, only before the event starts, and only once. Its seats are returned.
- No overselling under concurrent requests (atomic conditional update in a transaction)

---

## Running locally

**Prerequisites:** Node.js 20+ and npm. Nothing else; the database is a SQLite file created for you.

### 1. Backend (http://localhost:4000)

```bash
cd backend
npm install
cp .env.example .env        # defaults work out of the box for local use
npx prisma db push          # creates prisma/dev.db from the schema
npm run seed                # admin account + 9 sample events
npm run dev
```

### 2. Frontend (http://localhost:5173)

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. In development, Vite forwards `/api` to the backend, so no CORS setup is needed.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@example.com` | `Admin@123` (set by `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `backend/.env`) |
| User | Register any account on the sign-up page | |

Public registration **always** creates a regular user. Admins come only from the seed script, so nobody can register themselves as an admin.

### Environment variables (`backend/.env`)

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `file:./dev.db?connection_limit=1` | SQLite file. `connection_limit=1` makes concurrent writes queue instead of timing out. |
| `JWT_SECRET` | *(set one)* | Secret used to sign tokens |
| `JWT_EXPIRES_IN` | `1d` | Token lifetime |
| `PORT` | `4000` | API port |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | `admin@example.com` / `Admin@123` | Admin created by `npm run seed` |

For a deployed backend, set `VITE_API_URL` in the frontend (see `frontend/.env.example`).

---

## API

Base URL `/api`. All responses are JSON, and errors are always `{ "error": "<message>" }`.
🔒 = requires `Authorization: Bearer <token>` · 👑 = admin only.

| Method | Path | Auth | Body / query | Success |
|---|---|---|---|---|
| POST | `/auth/register` | | `{ name, email, password }` | `201 { token, user }` |
| POST | `/auth/login` | | `{ email, password }` | `200 { token, user }` |
| GET | `/events` | 🔒 | | upcoming events |
| GET | `/events/search` | 🔒 | `?name&venue&category&dateFrom&dateTo&minPrice&maxPrice` (all optional) | matching upcoming events |
| POST | `/events` | 🔒👑 | `{ code, name, venue, category, dateTime, price, seatsAvailable }` | `201` event |
| PUT | `/events/:id` | 🔒👑 | any subset of the fields above | `200` event |
| DELETE | `/events/:id` | 🔒👑 | | `204` |
| POST | `/events/:id/book` | 🔒 | `{ "tickets": 2 }` | `201` booking |
| POST | `/events/:id/add-seats` | 🔒👑 | `{ "seats": 50 }` | `200` event |
| GET | `/bookings/me` | 🔒 | | the caller's bookings (newest first, with event) |
| POST | `/bookings/:id/cancel` | 🔒 | | `200` booking (`status: "CANCELLED"`) |

- `category` is one of `concert`, `conference`, `sports`, `theatre` (any case).
- `price` and `totalPrice` are in rupees (e.g. `499.99`) and are stored internally as integer paise.

Status codes: `400` invalid input or rule broken (e.g. event already started) · `401` not logged in · `403` not allowed · `404` not found · `409` conflict (duplicate code, not enough seats, already cancelled).

Example:

```bash
curl -X POST http://localhost:4000/api/events/<id>/book \
  -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \
  -d '{"tickets": 2}'
```

---

## Tests

```bash
cd backend  && npm test                 # 98 tests; real SQLite test DB (prisma/test.db), separate from dev.db
cd backend  && npm run test:coverage
cd frontend && npm test                 # 40 tests
cd frontend && npm run test:coverage
```

| Suite | Tests | Line coverage |
|---|---|---|
| Backend (Jest + Supertest, real database) | **98 passed** | **97.5 %** |
| Frontend (Vitest + React Testing Library) | **40 passed** | **94.5 %** |
| End-to-end (headless Chrome, full stack) | **17 checkpoints passed** | n/a |

Full output: [docs/test-report-backend.txt](docs/test-report-backend.txt) and [docs/test-report-frontend.txt](docs/test-report-frontend.txt).

Every rejection test also checks the side effects, e.g. *"rejects 1.5 tickets with 400 **and seats are unchanged and no booking was created**"*. A concurrency test fires 30 simultaneous bookings at a 10-seat event and expects exactly 10 successes.

**End-to-end smoke test (optional).** With both servers running and the database seeded:

```bash
cd e2e && npm install && CHROME_PATH=/usr/bin/google-chrome npm test
```

It registers a user, searches, books, cancels, and checks that seats are returned. It also logs in as admin to create (including a duplicate-code error), edit, add seats and delete, and checks the mobile layout. Along the way it regenerates the screenshots below.

---

## Screenshots

| | |
|---|---|
| **Login**<br>![Login](docs/screenshots/01-login.png) | **Upcoming events**: the sold-out event's button is disabled<br>![Events](docs/screenshots/03-events-dashboard.png) |
| **Search & filters**<br>![Filters](docs/screenshots/04-search-filters.png) | **Booking modal** with ticket count and total<br>![Booking](docs/screenshots/05-booking-modal.png) |
| **My Bookings** with Cancel<br>![My bookings](docs/screenshots/06-my-bookings.png) | **Cancelled booking** (seats released)<br>![Cancelled](docs/screenshots/07-booking-cancelled.png) |
| **Admin console**<br>![Admin](docs/screenshots/08-admin-console.png) | **Duplicate event code** rejected with a clear error<br>![Duplicate](docs/screenshots/09-admin-duplicate-code.png) |
| **Edit event**<br>![Edit](docs/screenshots/10-admin-edit.png) | **Mobile**<br><img src="docs/screenshots/11-mobile-events.png" width="260" alt="Mobile" /> |

---

## Project structure

```
backend/
  prisma/schema.prisma      data model (User, Event, Booking)
  prisma/seed.ts            admin + sample events
  src/routes → controllers → services → Prisma   (business rules live in src/services)
  src/schemas/              zod input validation
  src/middleware/           authenticate, requireAdmin, errorHandler
  tests/                    integration tests per feature
frontend/
  src/pages/                Events, My Bookings, Admin, Login, Register
  src/components/           EventCard, BookingModal, BookingRow, SearchFilters, EventForm, ui
  src/api/client.ts         typed API client (JWT, error handling)
  src/utils/eventStatus.ts  "can book?" / "can cancel?" rules for the UI
e2e/smoke.cjs               full-stack browser test
docs/                       test reports and screenshots
prompts/                    AI chat history (see below)
```

---

## My AI Usage

> ✍️ **TODO (author):** this section is a factual draft of how AI was used. Rewrite it in your own words before submitting, especially the reflection, which has to be yours.

**Tools used**
- **Claude Code** (Anthropic, model Claude Opus 5.5), run inside VS Code.

**How I used it**
- **Planning:** I gave it the assessment PDF and asked for the simplest architecture that met every requirement. That produced [ARCHITECTURE.md](ARCHITECTURE.md), and the list of open decisions in it (cascade deletes, 409 vs 400, prices in paise) became my documented assumptions.
- **Implementation:** it wrote the backend (schema, services, controllers, validation), the integration tests for every business rule, and the React frontend with its component tests.
- **Verification and debugging:** it ran a concurrency stress test that exposed SQLite lock timeouts (fixed with `connection_limit=1`). It temporarily broke the race guard to check whether the concurrency test could catch it, and found that on SQLite it can't (see SOLUTION_NOTES, challenge 1). It drove the real app in headless Chrome, which found a toast covering the Delete button.
- **Documentation:** this README, the architecture doc, and [SOLUTION_NOTES.md](SOLUTION_NOTES.md), which explains each challenge and its fix.
- Commits where AI contributed carry a `Co-authored-by:` trailer, and the full, unedited chat history is in [`prompts/`](prompts/).

**Reflection**
- *(Your own words: what sped you up, what you had to check or correct, what you'd do differently, and how you made sure you understood every part of the code.)*
