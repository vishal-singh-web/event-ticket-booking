# Frontend Test Report

- **Runner:** Vitest `v5.1.2`
- **Workspace:** `E:/event-ticket-booking/frontend`
- **Start Time:** `18:58:58`
- **Duration:** `7.64s` (tests 74%, environment 19%, setup 4%, import 3%)
- **Summary:** **5 / 5 test files passed** | **63 / 63 tests passed**

## Results by Test File

| Test File | Tests Passed | Duration |
| :--- | :---: | :---: |
| `src/pages/__tests__/MyBookingsPage.test.tsx` | 13 / 13 | 1138ms |
| `src/pages/__tests__/EventsPage.test.tsx` | 17 / 17 | 2792ms |
| `src/pages/__tests__/LoginPage.test.tsx` | 11 / 11 | 4491ms |
| `src/pages/__tests__/AdminPage.test.tsx` | 11 / 11 | 4890ms |
| `src/pages/__tests__/RegisterPage.test.tsx` | 11 / 11 | 6030ms |

## Highlighted Test Cases

### `MyBookingsPage.test.tsx` (13 passed)
- Opens cancellation confirmation modal, supports dismissing via **Keep Booking**, `Escape` key, and backdrop click without calling the cancel API (325ms).

### `EventsPage.test.tsx` (17 passed)
- Does not fetch on filter input changes until **Apply Filters** is clicked, then sends ISO-8601 dates and search params (493ms).
- Renders `Free` for zero-priced events, supports stepping quantity, and closes modal via button or backdrop click (455ms).
- Prevents duplicate submissions, sends `{ tickets }`, closes booking dialog, refreshes events, and opens animated confirmation dialog with **Browse Events** and **See All Bookings** links (412ms).

### `LoginPage.test.tsx` (11 passed)
- Trims leading/trailing whitespace from email before submitting `POST /api/auth/login` (692ms).
- Renders a safe error alert when login fails due to a network error (494ms).
- Falls back cleanly when a `500` login error response is not valid JSON (456ms).
- Shows validation error banner for malformed email without sending network request (506ms).
- Disables submit button while login request is in-flight (564ms).
- Submits valid credentials to `POST /api/auth/login` and invokes `onSuccess` cleanly (551ms).
- Renders clear error banner for HTTP `400` without raw stack traces (594ms).
- Renders clear error banner for HTTP `401` without raw stack traces (514ms).

### `AdminPage.test.tsx` (11 passed)
- Validates required fields and numeric bounds before sending `POST /api/events` (891ms).
- Submits valid event payload to `POST /api/events`, refreshes event list, and closes modal (1464ms).
- Surfaces HTTP `409` duplicate `eventCode` conflict without leaking stack traces (830ms).
- Prefills existing event fields, sends `PATCH /api/events/:id`, and refreshes updated row (624ms).
- Opens confirmation dialog, allows dismissing via **Cancel** or `Escape`, and deletes event on confirmation (325ms).

### `RegisterPage.test.tsx` (11 passed)
- Rejects whitespace-only name without sending `POST /api/auth/register` (801ms).
- Renders a safe error alert when registration fails due to a network error (717ms).
- Falls back cleanly when a `500` registration error response is non-JSON (712ms).
- Shows validation error banner for invalid email format without sending network request (629ms).
- Disables submit button while registration request is in-flight (782ms).
- Submits valid credentials to `POST /api/auth/register` and invokes `onSuccess` cleanly (765ms).
- Renders clean error banner for HTTP `400` without leaking raw stack traces (700ms).
- Renders clean error banner for HTTP `409` without leaking raw stack traces (760ms).