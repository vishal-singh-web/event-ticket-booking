# TicketFlow

TicketFlow is a React and TypeScript single-page app with an Express API for event discovery and ticket booking. The backend supports JWT authentication, event search and administration, transactional bookings and cancellations, and PostgreSQL persistence. When `DATABASE_URL` is unset, the backend uses in-memory stores for development and tests.

## Repository layout

- `frontend/` — React, Vite, Tailwind CSS, React Router, and Vitest/Testing Library.
- `backend/` — Express, TypeScript, PostgreSQL (`pg`), and Vitest/Supertest.
- `docs/screenshots/` — application screenshots.
- `reports/` — checked-in test reports.

```mermaid
flowchart LR
  UI[React SPA] --> API[Express routes and middleware]
  API --> Controllers
  Controllers --> Services[Event, booking, and auth services]
  Services --> DB[(PostgreSQL)]
  Services -. DATABASE_URL unset .-> Memory[In-memory stores]
```

## Tech stack and design

- **Backend:** Node.js, Express, TypeScript, Vitest, and Supertest.
- **Database:** PostgreSQL, including Supabase-compatible connection strings.
- **Frontend:** React, React Router, Vite, TypeScript, Tailwind CSS, Vitest, jsdom, and React Testing Library.
- **Hosting:** Vercel for the frontend and Render for the backend.

### Design decisions

- **Transaction-safe seat booking and cancellation:** In PostgreSQL mode, booking and cancellation run in database transactions. Booking decrements seats with a conditional update (`seats_available >= requested seats`), preventing concurrent requests from overselling.
- **Price snapshotting (`totalPrice`):** A booking stores the total price at reservation time, so later event price changes do not alter its historical amount.
- **Case-insensitive event codes and repeatable seeding:** The database is expected to have a case-insensitive unique index on `event_code`; the repository does not include a schema migration that creates it. The seed script upserts events using `lower(trim(event_code))` and can be rerun.
- **TDD and auditability:** Development used a Red-Green-Refactor workflow and focused commits with `Co-authored-by` trailers. Gemini session references are recorded in `prompts/gemini.txt`.

## Backend API

All API endpoints are under `/api`, except the health endpoint.

| Method | Path | Access |
| --- | --- | --- |
| `GET` | `/health` | Public; returns `{ "status": "ok" }` (does not check database connectivity) |
| `POST` | `/api/auth/register` | Public |
| `POST` | `/api/auth/login` | Public |
| `GET` | `/api/events` | Authenticated |
| `GET` | `/api/events/search` | Authenticated |
| `POST` | `/api/events` | Admin |
| `PUT` | `/api/events/:id` | Admin |
| `DELETE` | `/api/events/:id` | Admin |
| `POST` | `/api/events/:id/add-seats` | Admin |
| `POST` | `/api/events/:id/book` | Authenticated |
| `GET` | `/api/bookings/me` | Authenticated |
| `POST` | `/api/bookings/:id/cancel` | Authenticated booking owner |

Protected endpoints expect a bearer JWT in the `Authorization` header. Tokens expire after one hour by default; set `JWT_EXPIRES_IN` to change the lifetime.

## Local development

Use Node.js 22 (the version used by the GitHub Actions workflow) and npm.

### Backend

```powershell
cd backend
npm ci
Copy-Item .env.example .env
```

Edit `backend/.env`:

- Set `JWT_SECRET` to a private value.
- Set `CORS_ORIGINS=http://localhost:5173` for the local Vite app.
- For persistent data, set `DATABASE_URL` to a PostgreSQL connection string. The database schema must already exist; this repository does not include a migration or schema-creation script.
- `PORT` defaults to `3000`.

Then run:

```powershell
npm run seed
npm run dev
```

In another terminal, backend checks are:

```powershell
npm test
npm run typecheck
npm run lint
npm run build
```

Vitest uses in-memory stores by default, even if the deployment `DATABASE_URL` is present. To run database-backed tests, set `TEST_DATABASE_URL` to a separate, isolated test database. Do not point it at production data; the test helpers truncate tables.

### Frontend

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Leave `VITE_API_BASE_URL` blank for local development; Vite proxies `/api` to `http://localhost:3000`. For checks, run:

```powershell
npm test
npm run typecheck
npm run lint
npm run build
```

The frontend build runs tests, TypeScript compilation, and the Vite production build.

### Test reports

The checked-in reports are snapshots of test runs; rerun the commands above for the current result:

- [Backend test report](reports/backend-test-report.md)
- [Frontend test report](reports/frontend-test-report.md)

## Deployment configuration

- **Vercel frontend:** Set the project root directory to `frontend`. Set `VITE_API_BASE_URL` to the backend origin, such as `https://your-api.onrender.com` (without a trailing slash or `/api`). `frontend/vercel.json` rewrites client-side routes to `index.html` so direct visits and reloads such as `/login` work.
- **Render backend:** Use `backend` as the root directory, `npm run build` as the build command, and `npm start` as the start command. Set `DATABASE_URL`, `JWT_SECRET`, and `CORS_ORIGINS` in the service environment. `CORS_ORIGINS` must contain the exact frontend origin, for example `https://ticketflow-portal.vercel.app`; multiple origins can be comma-separated.
- The backend health check URL is `/health`.

## Screenshots

**Login and demo credentials**

![Login and demo credentials](docs/screenshots/login_page.png)

**Events catalog**

![Events catalog](docs/screenshots/events_page.png)

**Booking modal**

![Booking modal](docs/screenshots/BookingModal.png)

**My bookings and cancellation**

![My bookings](docs/screenshots/mybookings_page.png)

**Admin panel**

![Admin panel](docs/screenshots/admin_page.png)

## AI usage and reflection

### AI tools used

Gemini was used during development for test-driven development, edge-case design, debugging, and drafting prompts and commits.

### How AI was used

- Architecture and design: exploring route, controller, and service boundaries and modular frontend pages and hooks.
- Boilerplate and configuration: setting up Vite, TypeScript, Tailwind CSS, Vitest/Testing Library, API base URL handling, CORS, and Vercel SPA rewrites.
- Test cases: drafting tests for validation, safe error messages, filter flows, booking quantity limits, and cancellation confirmations.
- Debugging: addressing testing-library declarations, React hook lint rules, and local API proxy configuration.

### Example of something AI got wrong and was caught

During the `AdminPage.test.tsx` work, test sequencing and queries needed correction:

1. The Add Seats modal needed a `role="alert"` for invalid counts. The current test submits `0`; the validation also rejects negative values.
2. Event form validation checks date and time before ticket price. In an early test draft, a negative price was submitted before entering a valid date, so the date error appeared first. The test now enters a valid date before checking the negative-price error.
3. When deleting `Protected Event` fails, that name appears in both the table row and the still-open confirmation dialog. The test now scopes its assertion with `within(screen.getByRole('table'))`.

### Speed versus review and verification

AI sped up initial scaffolding, Tailwind layouts, hook extraction, and test drafting. Review focused on booking rules such as atomic seat decrements, `totalPrice` snapshotting, and safe error messages. Vitest, TypeScript, and ESLint were used to check the implementation.
