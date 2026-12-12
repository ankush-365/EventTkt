# EventTkt – Event Ticket Booking System

A full-stack event ticket booking platform where users can discover events, book and manage tickets, while administrators manage events and seating availability.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4
- **Backend:** Node.js, Express 5, TypeScript
- **Database:** SQLite, Prisma ORM
- **Authentication:** JWT
- **Validation:** Zod
- **Testing:** Jest, Supertest, Vitest, React Testing Library

## Features

### User
- User registration and JWT-based authentication.
- Browse upcoming events with search and filters.
- Filter events by name, venue, category, date, and price.
- Book multiple tickets with automatic price calculation.
- View booking history and cancel eligible bookings.
- Real-time availability checks for sold-out and started events.

### Admin
- Create, update, and delete events.
- Manage event details and seating availability.
- Role-based access control for administrative operations.

## Engineering Highlights

- **Concurrency Handling:** Atomic conditional database updates to prevent ticket overselling.
- **Data Consistency:** Booking-time price preservation and automatic seat restoration on cancellation.
- **Business Logic:** Validation of ticket quantities, event codes, booking eligibility, and cancellation rules.
- **Security:** JWT authentication, role-based authorization, and server-side input validation.
- **Error Handling:** Structured API responses and appropriate HTTP status codes.
- **Testing:** Automated validation of business rules, edge cases, and complete application workflows.

## Testing Results

| Test Suite | Tests Passed | Line Coverage |
|---|---:|---:|
| Backend | 98 | 97.5% |
| Frontend | 40 | 94.5% |
| End-to-End | 17 checkpoints | - |

Additional concurrency testing included 30 simultaneous booking requests against a 10-seat event to verify that overselling was prevented.

## Development Process & Contributions

Worked through the assessment as an end-to-end engineering task, covering:

- Requirement analysis and architectural planning.
- Database schema design and API structure.
- Backend business logic and frontend integration.
- Handling edge cases and debugging implementation issues.
- Investigating SQLite concurrency and transaction behaviour.
- Automated testing and end-to-end application verification.
- Technical documentation and implementation review.

### AI-Assisted Development

Used **Claude Code (Claude Opus 5.5)** as a development assistant for exploring implementation approaches, code generation, debugging, test development, and documentation.

AI-generated code and suggestions were reviewed and validated against the assessment requirements, with particular attention to business logic, edge cases, data consistency, and application behaviour.

## Running Locally

**Prerequisites:** Node.js 20+ and npm.

### Backend

\`\`\`bash
cd backend
npm install
cp .env.example .env
npx prisma db push
npm run seed
npm run dev
\`\`\`

Backend: `http://localhost:4000`

### Frontend

\`\`\`bash
cd frontend
npm install
npm run dev
\`\`\`

Frontend: `http://localhost:5173`

### Demo Account

| Role | Email | Password |
|---|---|---|
| Admin | admin@example.com | Admin@123 |

Regular users can register through the application.

## Project Documentation

- `ARCHITECTURE.md` – System architecture, database design, and API decisions.
- `SOLUTION_NOTES.md` – Implementation challenges, debugging, and solutions.
- `docs/` – Test reports and application screenshots.
- `prompts/` – AI-assisted development history.
