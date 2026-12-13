# Backend Test Report

- **Runner:** Vitest
- **Start Time:** `19:00:54`
- **Duration:** `2.43s` (import 47%, tests 38%, transform 15%, worker 1%)
- **Summary:** **9 / 9 test files passed** | **97 / 97 tests passed**

## Results by Test File

| Test File | Tests Passed | Duration |
| :--- | :---: | :---: |
| `tests/routes/get-events.test.ts` | 11 / 11 | 198ms |
| `tests/routes/add-seats.test.ts` | 7 / 7 | 256ms |
| `tests/routes/my-bookings.test.ts` | 6 / 6 | 259ms |
| `tests/routes/cancel-booking.test.ts` | 6 / 6 | 283ms |
| `tests/routes/book.test.ts` | 8 / 8 | 287ms |
| `tests/routes/update-delete-events.test.ts` | 12 / 12 | 299ms |
| `tests/routes/search-events.test.ts` | 14 / 14 | 308ms |
| `tests/routes/create-event.test.ts` | 21 / 21 | 382ms |
| `tests/routes/auth.test.ts` | 12 / 12 | 1409ms |

## Highlighted Test Cases

### `auth.test.ts` (12 passed)
- `POST /api/auth/register`: creates a new user with a hashed password and returns `201` (319ms).