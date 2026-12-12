# Event Ticket Booking System: Architecture & Approach

The goal is the **simplest design that meets every requirement in the brief**. Anything the brief doesn't ask for is left out.

> This document matches the code as built. For the challenges found along the way and how they were solved, see [SOLUTION_NOTES.md](SOLUTION_NOTES.md).

---

## 1. Tech Stack (chosen for simplicity)

| Layer | Choice | Why |
|---|---|---|
| Backend | **Node.js + TypeScript + Express 5** | Small and explicit. Express 5 forwards errors thrown in async handlers to the error handler automatically. |
| ORM / DB | **Prisma 6 + SQLite** (file-based) | A real database file, not in-memory, so it meets the requirement. Nothing to install. You can switch to PostgreSQL by changing one line. |
| Auth | **JWT** (`jsonwebtoken`) + **bcrypt** | Token-based auth, as the brief requires |
| Validation | **zod** | One schema per request body or query |
| Backend tests | **Jest + Supertest** | Tests hit real HTTP routes against a separate test DB file |
| Frontend | **React + Vite + TypeScript + Tailwind + React Router** | As the brief requires |
| Frontend tests | **Vitest + React Testing Library** | |

Use a monorepo with two folders: `backend/` and `frontend/`.

---

## 2. High-Level Architecture

```
┌──────────────────────────┐        HTTP/JSON + Bearer JWT       ┌───────────────────────────────┐
│   React SPA (Vite)       │ ──────────────────────────────────▶ │  Express API (/api/*)         │
│                          │                                     │                               │
│  pages → hooks → api.ts  │ ◀────────────────────────────────── │  routes                       │
│  AuthContext (token,role)│                                     │   → middleware (auth, admin,  │
└──────────────────────────┘                                     │      validate)                │
                                                                 │   → controllers (HTTP only)   │
                                                                 │   → services (business rules) │
                                                                 │   → Prisma client             │
                                                                 │   → errorHandler (maps errors)│
                                                                 └──────────────┬────────────────┘
                                                                                │
                                                                       ┌────────▼────────┐
                                                                       │  SQLite (file)  │
                                                                       └─────────────────┘
```

**Backend layering (each layer has one job, which covers SOLID without over-engineering):**

- **routes**: map URL and method to middleware and a controller.
- **middleware**:
  - `authenticate` checks the JWT and sets `req.user = { id, role }`.
  - `requireAdmin` returns 403 if the user isn't an admin.
  - `errorHandler` turns errors into responses.
- **controllers**: validate input with `parseInput(zodSchema, data)`, which throws a 400 listing every problem. Then they call a service and send the response through a DTO mapper. They contain no business logic.
  - Validation is a helper rather than a middleware because Express 5 makes `req.query` read-only, and a helper also returns a typed result.
- **services** (`authService`, `eventService`, `bookingService`): **all business rules live here**. They throw typed errors.
- **utils/dto.ts**: shapes database rows into API objects. It converts cents to `price`/`totalPrice` and never exposes `passwordHash`.
- **errors**: `AppError(status, message)` with subclasses `ValidationError 400`, `UnauthorizedError 401`, `ForbiddenError 403`, `NotFoundError 404` and `ConflictError 409`. A single `errorHandler` middleware turns them into `{ "error": "message" }`.
- **Prisma** acts as the repository layer. Don't add a separate repository layer; it adds indirection with no benefit here.

---

## 3. Data Model (Prisma schema)

```prisma
enum Role          { USER ADMIN }
enum Category      { CONCERT CONFERENCE SPORTS THEATRE }
enum BookingStatus { CONFIRMED CANCELLED }

model User {
  id           String    @id @default(uuid())
  name         String
  email        String    @unique
  passwordHash String
  role         Role      @default(USER)
  bookings     Booking[]
  createdAt    DateTime  @default(now())
}

model Event {
  id             String    @id @default(uuid())   // unique ID
  code           String    @unique                // unique event code (DB-level guarantee too)
  name           String
  venue          String
  category       Category
  dateTime       DateTime
  priceCents     Int                               // integer cents: no float rounding bugs
  seatsAvailable Int
  bookings       Booking[]
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt
}

model Booking {
  id              String        @id @default(uuid())
  user            User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  userId          String
  event           Event         @relation(fields: [eventId], references: [id], onDelete: Cascade)
  eventId         String
  tickets         Int
  totalPriceCents Int                              // snapshot: price at booking time × tickets
  status          BookingStatus @default(CONFIRMED)
  bookedAt        DateTime      @default(now())
  cancelledAt     DateTime?
}
```

Notes:
- `totalPriceCents` is **stored, not computed**. If an admin changes the event price later, past bookings keep the price that was paid, as the brief requires.
- **Prices in the API are decimal numbers in rupees**, e.g. `"price": 499.99` and `"totalPrice": 1499.97`, and search uses `minPrice`/`maxPrice` in rupees. They are **stored as integer cents (paise)**. The conversion happens only at the boundary: in the zod input and the DTO output.
- `DATABASE_URL` uses `?connection_limit=1` with SQLite so that concurrent write transactions queue instead of failing with lock timeouts. See SOLUTION_NOTES.md, challenge 2.

---

## 4. API Contract

All routes are prefixed with `/api`. 🔒 means a JWT is required. 👑 means the user must be an admin.

| Method & Path | Auth | Body / Query | Success | Errors |
|---|---|---|---|---|
| `POST /auth/register` | – | `{name, email, password}` | 201 `{token, user}` | 400 invalid, 409 email taken |
| `POST /auth/login` | – | `{email, password}` | 200 `{token, user}` | 400, 401 bad credentials |
| `GET /events` | 🔒 | – | 200 upcoming events sorted by date | 401 |
| `GET /events/search` | 🔒 | `?name&venue&category&dateFrom&dateTo&minPrice&maxPrice` | 200 matching upcoming events | 400 bad query |
| `POST /events` | 🔒👑 | `{code, name, venue, category, dateTime, price, seatsAvailable}` | 201 event | 400 (incl. date in the past), 403, **409 duplicate code** |
| `PUT /events/:id` | 🔒👑 | partial event fields | 200 event | 400, 403, 404, **409 duplicate code** |
| `DELETE /events/:id` | 🔒👑 | – | 204 | 403, 404 |
| `POST /events/:id/book` | 🔒 | `{tickets}` | 201 booking | 400 invalid count / past event, 404, 409 not enough seats |
| `POST /events/:id/add-seats` | 🔒👑 | `{seats}` | 200 event | 400, 403, 404 |
| `GET /bookings/me` | 🔒 | – | 200 user's bookings (with event) | 401 |
| `POST /bookings/:id/cancel` | 🔒 | – | 200 booking | 403 not owner, 404, 409 already cancelled, 400 event started |

⚠️ Register `/events/search` **before** `/events/:id` in Express, or Express will match "search" as an `:id`.

**Search semantics:** `name` and `venue` match partial text, case-insensitive. `category` must match exactly. Dates match an inclusive range on `dateTime`. Prices match an inclusive range. All filters are optional and combined with AND. Like `GET /events`, search only returns upcoming events.

---

## 5. Business Rules → Where & How They're Enforced

| Rule | Implementation |
|---|---|
| **Unique event code** | `eventService.create/update` first checks `findUnique({code})`. On update it ignores the event being updated. If the code is taken, it throws `ConflictError("Event code 'X' already exists")`. The DB `@unique` constraint is a backstop: catch Prisma error `P2002` and turn it into 409. |
| **Ticket count** | zod `z.number().int().min(1)` rejects 0, negatives, decimals, strings and missing values with 400. Exceeding the available seats is checked atomically (see below) and returns 409. On every failure path the seat count is never touched. |
| **No past events** | `bookingService.book`: `if (event.dateTime <= now) throw ValidationError("Event has already started")`. |
| **Booking record** | Created in the same transaction as the seat decrement, with `userId`, `eventId`, `tickets`, `totalPriceCents = event.priceCents * tickets`, `bookedAt`, and `status = CONFIRMED`. |
| **Cancellation** | Load the booking with its event. Return 404 if it doesn't exist. Return 403 if `booking.userId !== req.user.id`. Return 409 if it's already `CANCELLED`. Return 400 if the event has started. Otherwise, in a transaction, set `status = CANCELLED` and `cancelledAt = now`, and increment `seatsAvailable` by `tickets`. |
| **Admin only** | The `requireAdmin` middleware on POST/PUT/DELETE `/events` and on `add-seats`. |

### Atomic booking (no overselling, and seats are never touched on failure)

From [bookingService.ts](backend/src/services/bookingService.ts):

```ts
return prisma.$transaction(async (tx) => {
  const event = await tx.event.findUnique({ where: { id: eventId } });
  if (!event) throw new NotFoundError('Event not found');
  if (event.dateTime <= now) throw new ValidationError('This event has already started ...');

  // Conditional decrement: only succeeds if enough seats exist (race-safe)
  const { count } = await tx.event.updateMany({
    where: { id: eventId, seatsAvailable: { gte: tickets } },
    data:  { seatsAvailable: { decrement: tickets } },
  });
  if (count === 0) throw new ConflictError('Not enough seats: requested 4, but only 3 available');

  return tx.booking.create({ data: { userId, eventId, tickets,
    totalPriceCents: event.priceCents * tickets, status: 'CONFIRMED', bookedAt: now } });
});
```

This one conditional `UPDATE … WHERE seatsAvailable >= tickets` is the simplest correct answer to concurrency. You don't need locks or a queue.

### Validation details (keep these consistent)
- `tickets` and `seats` must be integers ≥ 1.
- `price` must be a number ≥ 0 with at most 2 decimal places.
- `seatsAvailable` must be an integer ≥ 0.
- `category` must be one of the enum values.
- `dateTime` must be a valid ISO date **in the future**, on both create and update.
- `code` must be a non-empty string, trimmed. Store it uppercased, so `abc` and `ABC` count as the same code.

### Admin users
`register` **always** creates a `USER`. It must never accept `role` from the request body, because that would be a privilege-escalation hole. Admins are created by a **seed script** (`npm run seed`) that reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`. Document this in the README.

---

## 6. Backend Folder Structure

```
backend/
├─ prisma/
│  ├─ schema.prisma
│  └─ seed.ts                 # admin user + sample events
├─ src/
│  ├─ app.ts                  # builds the Express app (exported for Supertest; no listen())
│  ├─ server.ts               # app.listen()
│  ├─ config.ts               # env: JWT_SECRET, DATABASE_URL, PORT
│  ├─ db.ts                   # single PrismaClient
│  ├─ errors.ts               # AppError + subclasses
│  ├─ middleware/
│  │  ├─ authenticate.ts
│  │  ├─ requireAdmin.ts
│  │  └─ errorHandler.ts
│  ├─ schemas/                # zod schemas + parseInput() helper
│  ├─ utils/                  # dto.ts (row → API shape), money.ts (cents helpers)
│  ├─ services/
│  │  ├─ authService.ts
│  │  ├─ eventService.ts
│  │  └─ bookingService.ts
│  ├─ controllers/
│  │  ├─ authController.ts
│  │  ├─ eventController.ts
│  │  └─ bookingController.ts
│  └─ routes/
│     ├─ authRoutes.ts
│     ├─ eventRoutes.ts       # also hosts /:id/book and /:id/add-seats
│     └─ bookingRoutes.ts
└─ tests/
   ├─ setup/                  # env.ts (test DB url), globalSetup.ts (fresh test.db)
   ├─ helpers.ts              # resetDb(), createUser(), createAdmin(), makeEvent(), seatsOf()
   ├─ auth.test.ts
   ├─ events.test.ts
   ├─ search.test.ts
   ├─ booking.test.ts
   └─ cancellation.test.ts
```

---

## 7. Frontend Architecture

```
frontend/src/
├─ api/client.ts            # fetch wrapper: base URL, adds Bearer token, throws error.message
├─ context/AuthContext.tsx  # token + user {id,name,role} in localStorage; login/logout; auto-logout on 401
├─ context/ToastContext.tsx # success / error notifications
├─ components/
│  ├─ ui.tsx                # Button, Input, Select, Field, Modal, Spinner, EmptyState, ErrorAlert
│  ├─ BookingRow.tsx        # one booking on My Bookings, with Cancel when allowed
│  ├─ ProtectedRoute.tsx    # redirect to /login if no token; `adminOnly` prop
│  ├─ Navbar.tsx
│  ├─ EventCard.tsx         # shows details + BookButton
│  ├─ BookingModal.tsx      # ticket quantity input (1..seatsAvailable), shows total
│  ├─ SearchFilters.tsx     # name, venue, category, date range, price range
│  └─ EventForm.tsx         # reused for create & edit
├─ pages/
│  ├─ LoginPage.tsx / RegisterPage.tsx
│  ├─ EventsPage.tsx        # dashboard: upcoming events + filters
│  ├─ MyBookingsPage.tsx    # list + Cancel button
│  └─ AdminPage.tsx         # table of events: add / edit / delete / add seats
├─ utils/format.ts          # ₹ formatting, dates
└─ utils/eventStatus.ts     # hasStarted / isSoldOut / canCancel (UI mirror of backend rules)
```

**UI rules from the brief:**
- **Book button is disabled** when `seatsAvailable === 0` (label "Sold out") or `new Date(dateTime) <= now` (label "Started").
- **Cancel button is shown** only when `status === 'CONFIRMED'` and the event hasn't started.
- Admin links and routes are visible only when `user.role === 'ADMIN'`. This is for UX only; the backend enforces it regardless.
- Show the API `error` message in a toast or inline alert. Re-fetch the events or bookings after a mutation.

Routes: `/login`, `/register`, `/` (events), `/bookings`, `/admin`.

---

## 8. Testing Strategy (TDD)

- **Backend integration tests (most of the value):** Supertest against `app`, with a separate `DATABASE_URL=file:./test.db`. Global setup deletes the file and runs `prisma db push` once, and `beforeEach` clears all tables. Each business rule above becomes one or more tests:
  - Duplicate code on create returns 409. Duplicate code on update returns 409. Updating an event with its own code returns 200.
  - `tickets` set to 0, -1, 1.5, `"2"` or missing returns 400, **and a follow-up GET shows seats unchanged**.
  - Asking for more tickets than seats returns 409 and leaves seats unchanged.
  - Booking a past event returns 400.
  - A booking stores the right `totalPriceCents`. Changing the price afterwards doesn't change the old booking.
  - Cancelling: another user gets 403, cancelling twice gets 409, an event that has started gets 400, and a successful cancel restores the seats.
  - Admin-only routes: a regular user gets 403 and a request with no token gets 401.
  - Search tests cover each filter on its own and filters combined.
- **Unit tests:** zod schemas and any pure helpers.
- **Frontend tests:** RTL tests with `fetch` mocked. They cover: EventCard disables Book when sold out or started, BookingRow shows Cancel only when cancellable, the booking modal's ticket limits, login/register/logout flows, and admin create/edit/delete/add seats.
- **End-to-end smoke test** ([e2e/smoke.cjs](e2e/smoke.cjs)): headless Chrome runs through the real stack and takes the README screenshots.
- Coverage: `jest --coverage`. Save the output to `docs/test-report.txt` (or a screenshot) for the README.

**Red-Green-Refactor in git:** for each behaviour, make three commits:
1. `test: booking rejects non-integer ticket counts` (failing test)
2. `feat: validate ticket count on booking` (passes)
3. `refactor: extract ticket schema` (optional)

Add the `Co-authored-by:` AI trailer to every commit where you used AI.

---

## 9. Build Order (suggested milestones)

1. Initialise the repo (fresh, dated after you received the brief). Add `.gitignore`, a README skeleton and the `prompts/` folder.
2. Backend scaffold: app.ts, error handler, Prisma schema, test helpers. Add a health-check test.
3. **Auth:** register → login → `authenticate` middleware (TDD).
4. **Events CRUD + admin guard + unique code** (TDD).
5. **List upcoming + search** (TDD).
6. **Booking + add-seats** (TDD, including the atomic decrement).
7. **My bookings + cancellation** (TDD).
8. Seed script (admin + sample events).
9. Frontend: auth pages → events dashboard + search → booking modal → my bookings → admin page.
10. Polish the UI (responsive), then add frontend tests.
11. README (setup, screenshots, **My AI Usage**), test report, and the full export of the `prompts/` chat history. Optionally deploy (e.g. Render for the API, Vercel for the SPA).

---

## 10. Deliverables Checklist

- [ ] Public repo or `git bundle`, with the first commit dated after you received the assessment
- [ ] Red-Green-Refactor visible in the commit history, with AI co-author trailers
- [ ] README: overview, backend and frontend setup, env vars, seed/admin credentials, screenshots, **"My AI Usage"** section
- [ ] Test report (backend and frontend)
- [ ] `prompts/`: **raw, unedited** export of every AI session, this one included
- [ ] (Optional) Live deployment link

---

## Documented Assumptions (decisions the brief leaves open)

1. Only the auth endpoints (and `/api/health`) are public. All event and booking endpoints require a token ("Protected").
2. "Upcoming" means `dateTime > now`. Search also returns only upcoming events.
3. Deleting an event cascades to its bookings. This is the simplest option. The alternative is to block deletion when confirmed bookings exist.
4. Prices are stored as integer cents (paise). The API accepts and returns decimal rupees (`price`, `totalPrice`).
5. Event codes are stored uppercased and trimmed, so uniqueness is case-insensitive.
6. Admins are created only by the seed script, never through public registration.
7. Events cannot be created in the past, or moved into the past by an update.
8. "Not enough seats" and "sold out" return **409 Conflict**: the request is valid, but the current state can't satisfy it. A malformed ticket count returns **400**.
9. A booking is cancelled by marking it `CANCELLED` (it stays visible in My Bookings), never deleted.
