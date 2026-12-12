# Solution Notes: How It Works, What Was Hard, and Why

Use this as a study guide for explaining the solution in the interview. It has three parts:

1. **The overall solution**: what was built and how a request flows through it.
2. **Challenges and how each was solved**: the problems that came up while building and testing, including bugs the tests caught.
3. **Interview prep**: likely questions with short answers, plus what I'd improve next.

For the structural reference (folders, data model, API table), see [ARCHITECTURE.md](ARCHITECTURE.md).

---

## Part 1: The overall solution

### The one-minute pitch

> A full-stack event ticket booking app. The backend is an **Express 5 + TypeScript REST API** with **Prisma on SQLite**, secured with **JWT**. Every business rule lives in a small **service layer**, and **98 integration tests** run against a real test database. The frontend is a **React + Tailwind SPA**, with 40 component and page tests, plus a headless-Chrome end-to-end smoke test of the whole stack.
>
> The two hardest correctness problems were **never overselling seats under concurrent bookings** and **never changing seats when a request is rejected**. Both are solved with one technique: a **conditional, atomic database update inside a transaction**.

### The layers (each has one job)

```
React SPA ──HTTP/JSON + Bearer JWT──▶ routes ─▶ middleware ─▶ controller ─▶ service ─▶ Prisma ─▶ SQLite
                                               (auth, admin)  (validate +    (ALL business
                                                              shape output)   rules live here)
                                                                    │
                                     errorHandler ◀── typed errors ─┘  (400/401/403/404/409 → {"error": "..."})
```

| Layer | Job | Example |
|---|---|---|
| **Route** | Maps URL and method to handlers | `POST /api/events/:id/book` → `authenticate` → `book` |
| **Middleware** | Cross-cutting checks | `authenticate` (JWT → `req.user`), `requireAdmin` (403 if not admin) |
| **Controller** | Validate input, call service, format output | `parseInput(bookTicketsSchema, req.body)` → `bookingService.book(...)` → `toBookingDto` |
| **Service** | Business rules, nothing HTTP-specific | "no past events", "not more than seats available", "only owner cancels" |
| **Errors** | Typed errors become HTTP statuses in one place | `throw new ConflictError('This event is sold out')` → 409 |

**Why it's built this way:** services know nothing about HTTP and controllers know no business rules. So a rule is easy to find (it's in a service), and changing how errors look is a one-file change (`errorHandler.ts`). This is the Single Responsibility part of SOLID in practice, without adding layers the brief doesn't need. For example, there's no repository layer, because Prisma already is one.

### Walkthrough: what happens when a user books 3 tickets

1. **Frontend:** the user clicks **Book** on an event card. The button is disabled if the event is sold out or has started (`bookingBlockReason()`). In the modal they choose a ticket count with a stepper limited to 1 and the seats available. Then `api.bookEvent(id, 3)` sends `POST /api/events/:id/book` with `{"tickets": 3}` and the JWT.
2. **`authenticate`** verifies the JWT and puts `{id, role}` on `req.user`, or returns 401.
3. **Controller** validates the body with zod. `tickets` must be a JSON **number**, a **whole number**, and **≥ 1**. Anything else returns 400 with a clear message, and nothing has been written yet.
4. **Service** (`bookingService.book`) runs in **one transaction**:
   - loads the event → 404 if missing
   - if `event.dateTime <= now` → 400 "already started"
   - `UPDATE event SET seats = seats - 3 WHERE id = ? AND seats >= 3`. If **0 rows** were updated, there weren't enough seats → 409, and the transaction rolls back.
   - creates the booking with `totalPriceCents = priceCents × 3` (a price snapshot), `status = CONFIRMED` and `bookedAt = now`
5. **DTO** converts cents back to rupees (`totalPrice: 1800`) and returns 201.
6. **Frontend** shows a toast and re-fetches the events, so the card shows the new seat count.

### Requirement → where it's implemented → what proves it

| Requirement | Implemented in | Proven by |
|---|---|---|
| Register / login, JWT | `authService.ts`, `authenticate.ts` | `auth.test.ts` (19 tests) |
| Admin-only create/update/delete/add-seats | `requireAdmin.ts` on those routes | 403 tests in `events.test.ts` |
| List **upcoming** events | `eventService.listUpcoming` (`dateTime > now`) | "lists only upcoming events, soonest first" |
| Search by name/venue/category/date range/price range | `eventService.search` | `search.test.ts` (15 tests) |
| **Unique event code** on add **and** update | service check + DB `@unique` + normalisation | duplicate on create / update / case-insensitive tests |
| **Ticket count** is a whole number, ≥ 1, ≤ seats; **seats unchanged** on rejection | zod `positiveInt` + conditional update in a transaction | every rejection test also asserts `seatsOf(event) === before` |
| **No booking past events** | `book()` date check | "rejects booking an event that has already started" |
| **Booking record** (user, event, tickets, total at booking-time price, booked at, status) | `Booking` model + `book()` | "stores the full booking record", "keeps the price paid even if the price changes later" |
| **Cancellation**: owner only, before start, not twice, seats returned | `bookingService.cancel` | `cancellation.test.ts` (9 tests, including a concurrent double cancel) |
| Book button disabled when sold out or started | `EventCard` + `eventStatus.ts` | `EventCard.test.tsx` and the e2e smoke test |
| Cancel button only when cancellable | `BookingRow` + `canCancel()` | `BookingRow.test.tsx` and the e2e smoke test |
| Admin UI: add/update/delete/add seats | `AdminPage.tsx`, `EventForm.tsx` | `pages.test.tsx` and the e2e smoke test |

---

## Part 2: Challenges and how they were solved

These are listed roughly by importance. Each one says what the problem was, why it matters, what was done, and how I know it works.

### Challenge 1: Overselling seats when two people book at the same time

**Problem.** The obvious code is *read seats → check in JavaScript → write seats − n*. Two requests can both read "5 seats left", both pass the check, and both write. The result is 8 tickets sold for 5 seats. This is called a **check-then-act race**.

**Solution.** Let the database check and write in **one atomic statement**:

```ts
const { count } = await tx.event.updateMany({
  where: { id: eventId, seatsAvailable: { gte: tickets } },   // the check...
  data:  { seatsAvailable: { decrement: tickets } },           // ...and the write, atomically
});
if (count === 0) throw new ConflictError('Not enough seats ...');
```

If the condition fails, no row is updated (`count === 0`) and the booking is rejected. No locks, queues or retries are needed. The same idea is used for cancellation: `UPDATE booking SET status='CANCELLED' WHERE id=? AND status='CONFIRMED'`. That way a double cancel can only succeed once and seats are only returned once.

**Proof.** One test fires **30 simultaneous booking requests at an event with 10 seats**. It expects exactly 10 × 201 and 20 × 409, with seats at 0 and exactly 10 bookings in the database. Another test fires 4 simultaneous cancels of the same booking and expects exactly one 200, three 409s, and seats returned once.

**Honest nuance, a good thing to mention.** To check the test, I temporarily replaced the atomic update with the naive check-then-act version. **The test still passed.** The reason is that SQLite allows only one writer at a time, so on SQLite the race can't actually happen. The conditional update matters on PostgreSQL or MySQL, where transactions really run concurrently at the default isolation level. I kept it because it is what makes the code correct on any database, not just this one. The test is still useful: it proves there's no overselling and no errors under load.

### Challenge 2: Lock timeouts under concurrent load (found by a stress test)

**Problem.** While stress-testing challenge 1 (60 concurrent requests), some requests failed with **500 errors**. The cause was Prisma error `P1008: Socket timeout`. Prisma opens several connections to the SQLite file, the write transactions fight over SQLite's single write lock, and some time out.

**Solution.** Add `?connection_limit=1` to the SQLite `DATABASE_URL`. Prisma then sends all queries through one connection, so write transactions **queue up** instead of colliding.

**Proof.** Before the fix, the 60-request burst produced 500s. After it, three runs in a row gave exactly 20 bookings, 40 clean "sold out" 409s, 0 seats left and 0 errors. The 30-request version of this test is now part of the suite.

**Trade-off.** One connection means writes are serialised, which is fine for SQLite (it serialises writes anyway). On PostgreSQL you'd remove the limit and rely on the conditional update from challenge 1.

### Challenge 3: "Invalid requests must be rejected, and seats available must not change"

**Problem.** It's easy to change seats and then fail, for example decrementing seats and then failing to create the booking.

**Solution.** Two layers of defence:

1. **Validate before touching the database.** zod rejects `0`, `-2`, `1.5`, `"2"` (a string), `null` and a missing value, before any query runs.
2. **Every write happens in a transaction.** If anything throws after the decrement (event started, booking insert fails), the whole transaction rolls back.

**Proof.** Every rejection test (6 invalid ticket values, too many tickets, sold out, past event, cancelling a started event, a stranger cancelling) also asserts that `seatsAvailable` is **exactly what it was before** and that no booking row was created.

**Design choice:** `"2"` (a string) is **rejected**, not converted. JSON clients should send numbers, and silently converting hides client bugs. "Whole number" is taken literally.

### Challenge 4: Money: floating-point errors and price changes after booking

**Problem 1: floats.** In JavaScript, `0.29 * 100 = 28.999999999999996`. Storing prices as floats leads to off-by-one-paisa bugs and totals like `₹1499.9699999`.
**Solution:** store **integer cents (paise)** (`priceCents`, `totalPriceCents`) and convert only at the edges: `Math.round(price * 100)` on input and `/100` on output. The API still uses friendly decimals (`"price": 499.99`). Validation rejects more than 2 decimal places.
**Proof:** a test posts `price: 0.29` and asserts the database holds exactly `29`.

**Problem 2: the brief says "total price = ticket price *at the time of booking* × tickets".** If the total were calculated on the fly, changing an event's price would rewrite history.
**Solution:** `totalPriceCents` is **stored on the booking** when it's created and never recalculated.
**Proof:** a test books at ₹100 × 2, changes the event price to ₹999, and checks that the booking still says ₹200.

### Challenge 5: Unique event codes, which are trickier than they look

**Problems:**
- On **update**, an event must be allowed to keep its own code. A naive "does this code exist?" check would reject it.
- `"jazz-01"` and `"JAZZ-01 "` would count as different codes if compared as raw strings.
- Two admins could create the same code at the same moment, so a check in the service alone isn't enough.

**Solutions:**
- Normalise codes (`trim()` + `toUpperCase()`) in the zod schema, so all comparisons are like-for-like.
- On update, only check uniqueness if the code actually **changed**.
- Add a database `@unique` constraint as a backstop. If a race gets past the service check, Prisma's `P2002` error is caught and turned into the same clear 409: `Event code 'X' already exists`.

**Proof:** tests cover a duplicate on create, a duplicate on update (the original code is left unchanged), keeping your own code, and case or whitespace variants.

### Challenge 6: Security: who can do what

- **Privilege escalation:** if `register` accepted `{"role": "ADMIN"}`, anyone could become an admin. The zod schema **removes unknown fields** and the service hard-codes `role: 'USER'`. Admins are created only by `npm run seed`, using credentials from `.env`. *Test: "always creates a regular USER even if the client asks to be ADMIN".*
- **Cancelling someone else's booking:** returns 403, even for an admin. The brief says "only the user who made it".
- **Login enumeration:** a wrong password and an unknown email return the **same** message, so attackers can't find out which emails are registered.
- **Passwords** are hashed with bcrypt and never returned. The DTO mapper simply doesn't include `passwordHash`.
- **The UI hides admin features, but the backend still enforces them.** Hiding a button is not security.

### Challenge 7: Time-dependent rules are hard to test

**Problem.** "Can't book past events" and "can't cancel after start" depend on the current time. Tests that depend on the real clock can be flaky.

**Solution:**
- Tests create events **relative to now** (`daysFromNow(-1)`, `daysFromNow(10)`) by inserting them directly with Prisma. The API itself refuses to create past events, so this is the only way to get one.
- Service functions accept an optional `now` parameter (default `new Date()`), so the clock can be injected if needed.
- Edge case: an event starting **exactly now** counts as started (`<=`), in both the backend and the frontend helpers, so they agree.

### Challenge 8: Testing against a real database, safely

**Problem.** The brief rules out in-memory databases, and mocking Prisma would test the mocks rather than the SQL behaviour (transactions, unique constraints, conditional updates).

**Solution:** a **separate SQLite file** (`prisma/test.db`). Jest's `globalSetup` builds it fresh once, and `beforeEach` clears the tables. Tests call the real Express app in-process with Supertest. `app.ts` exports `createApp()` without calling `listen()`, which is what makes this possible.

**Snag along the way:** the first version used `prisma db push --force-reset`. Prisma **refuses that command when an AI agent runs it** and asks for explicit human consent, a safety guard against wiping real databases. Rather than get around the guard, global setup now **deletes only `prisma/test.db`** and runs a plain `db push`. It's the same result, it can't touch `dev.db`, and it's more explicit about what gets deleted.

### Challenge 9: Small API details that would have caused bugs

| Problem | Fix |
|---|---|
| Express matches routes in order, so `GET /events/search` could be swallowed by `/events/:id` | `/search` is registered before any `/:id` route, with a comment explaining why |
| In Express 5, `req.query` is a read-only getter, so validation middleware that overwrites it breaks | A `parseInput(schema, data)` helper in controllers. It's simpler and returns typed data. |
| A blank search box sends `?name=`, which fails "min 1 char" | Empty query values are dropped before validation, so blank means "no filter" |
| Malformed JSON body → Express's default HTML error page | The error handler detects `entity.parse.failed` → `400 {"error": "Request body must be valid JSON"}` |
| Unknown routes → HTML 404 | A JSON 404 handler |
| Unexpected errors leaking stack traces | Logged on the server. The client gets a generic 500 message. |

### Challenge 10: Bugs found by the frontend and end-to-end tests

1. **Prices showed as `₹1,200.00`.** A component test expecting `₹1,200` failed. Fix: whole amounts show no decimals and others always show two (`₹1,200`, `₹499.90`, never `₹499.9`). Zero shows "Free".
2. **Toast notifications blocked clicks.** The headless-Chrome e2e test couldn't open the Delete dialog. A just-shown toast ("Event updated") was sitting exactly over the Delete button at the bottom-right of the screen for 4 seconds. A real user would hit this too. Fix: toasts are `pointer-events-none`, since they're informational and not clickable.
3. **Date-range search off by a day.** A date picker gives `2026-12-20`. Treating that as midnight UTC would drop evening events and shift by the time zone. The frontend now sends **start of the first day to end of the last day in local time** as full ISO timestamps.
4. **Expired tokens.** If the JWT expires, every call would fail with confusing errors. The API client calls a global `onUnauthorized` hook on any 401 that had a token, which logs the user out and sends them to the login page. This is tested.

### Challenge 11: Choosing tool versions

The newest releases at build time were Prisma 8 (release candidate) and TypeScript 7, both with breaking setup changes. I deliberately used **stable, widely used majors**: Prisma 6, TypeScript 5, Jest 29, Vite 6, Vitest 3. I took the latest where it was stable and helped: Express 5 (async error handling), React 19 and Tailwind 4. For a time-boxed assessment, predictable tooling beats new features.

---

## Part 3: Interview prep

### Likely questions and short answers

**Why SQLite? Isn't that a toy?**
It's a real, file-backed database with ACID transactions, which meets "not in-memory". It needs no installation, so reviewers can run the project in two commands. Prisma abstracts it, so switching to PostgreSQL is a one-line `provider` change (plus removing `connection_limit=1`).

**How do you prevent overselling?**
With a conditional atomic update: `UPDATE ... SET seats = seats - n WHERE id = ? AND seats >= n`. Zero rows updated means rejected. It runs in a transaction with the booking insert, so either both happen or neither does. (See challenges 1 and 2, including the honest SQLite nuance.)

**Why 409 for "not enough seats" but 400 for `tickets: 0`?**
`tickets: 0` is invalid in itself, so it's 400. `tickets: 4` is a perfectly valid request that the *current state* can't satisfy, so it's 409 Conflict. Both come with a clear message.

**Why store `totalPriceCents` when you could calculate it?**
The brief says the total uses the price *at the time of booking*. Prices can change later, so the total has to be a snapshot.

**What happens to bookings when an event is deleted?**
They're deleted with it (`onDelete: Cascade`). It's the simplest behaviour and it's documented. In production I'd **block deletion while confirmed bookings exist**, or soft-delete and refund, so booking history isn't lost.

**Why can't an admin cancel other users' bookings?**
The brief says "only the user who made it". I followed it literally and tested it.

**How is TDD visible?**
Each business rule maps to named tests that assert both the response **and the side effects**, e.g. seats unchanged and no booking row. The tests are behaviour-focused (HTTP in, HTTP and database state out), so refactoring the internals doesn't break them.

**What's the test pyramid here?**
- Backend: 98 integration tests on a real database (about 97% line coverage).
- Frontend: 40 component and page tests with mocked `fetch` (about 94% line coverage).
- One end-to-end smoke test in headless Chrome that runs through the real stack with 17 checkpoints.

**SOLID: where?**
- **S**: route, controller, service and DTO each have one job.
- **O**: new error types extend `AppError` without changing the handler.
- **D**: controllers depend on service functions, not on Prisma.

I didn't add interfaces or DI containers where they'd only add ceremony.

**Where did AI help, and where did you have to step in?**
Answer this in your own words. Good examples from this build: the stress test that exposed the SQLite lock timeouts, the mutation check that showed the race test couldn't fail on SQLite, Prisma's AI-consent guard, and the toast-blocking-clicks bug found by the browser test.

### Known limitations and what I'd do next

- **Pagination** on `GET /events` and `/bookings/me`. Fine for the demo, needed at scale.
- **PostgreSQL** in production, with case-insensitive search via `mode: 'insensitive'`. SQLite's `LIKE` is only case-insensitive for ASCII letters.
- **Refresh tokens** or httpOnly cookies instead of a long-lived JWT in `localStorage`.
- **Rate limiting** on login, and **idempotency keys** on booking so a double-clicked or retried request can't book twice.
- **Soft delete for events** (see above) and an admin view of past events.
- A per-user or per-booking ticket limit. The UI caps a single booking at 10, but the API only enforces "≤ seats available", as the brief specifies.
