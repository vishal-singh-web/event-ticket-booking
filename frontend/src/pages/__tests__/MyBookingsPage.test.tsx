import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MyBookingsPage } from '../MyBookingsPage';

interface MockBookingInput {
  id?: string;
  _id?: string;
  eventId?: string;
  event?: {
    id?: string;
    name?: string;
    venue?: string;
    dateTime?: string;
    price?: number;
  };
  eventName?: string;
  venue?: string;
  eventDateTime?: string;
  tickets?: number;
  quantity?: number;
  totalPrice?: number;
  totalAmount?: number;
  bookedAt?: string;
  createdAt?: string;
  status?: string;
}

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function buildBooking(overrides: MockBookingInput = {}) {
  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  return {
    id: 'booking-1',
    eventId: 'event-1',
    event: {
      id: 'event-1',
      name: 'Synthwave Live Mumbai',
      venue: 'NSCI Dome, Worli',
      dateTime: futureDate,
    },
    tickets: 2,
    totalPrice: 150,
    bookedAt: '2026-12-01T10:30:00.000Z',
    status: 'CONFIRMED',
    ...overrides,
  };
}

describe('MyBookingsPage — Full Test Suite & Edge Cases', () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Initial Fetch, Rendering & Payload Variants', () => {
    it('shows loading state initially, sends Authorization header, and renders booking details with status badges', async () => {
      let resolveFetch!: (value: Response) => void;
      fetchSpy.mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        })
      );

      const futureDate = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
      const pastDate = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

      render(<MyBookingsPage token="jwt-user-token" />);

      expect(screen.getByRole('status')).toHaveTextContent(
        /loading your bookings/i
      );

      resolveFetch(
        createJsonResponse([
          buildBooking({
            id: 'b-confirmed',
            event: {
              id: 'e-1',
              name: 'Indie Rock Night',
              venue: 'AntiSocial, Lower Parel',
              dateTime: futureDate,
            },
            tickets: 3,
            totalPrice: 225,
            status: 'CONFIRMED',
          }),
          buildBooking({
            id: 'b-cancelled',
            event: {
              id: 'e-2',
              name: 'Tech Summit 2026',
              venue: 'Jio World Convention Centre',
              dateTime: pastDate,
            },
            tickets: 1,
            totalPrice: 0,
            status: 'CANCELLED',
          }),
        ])
      );

      await waitFor(() => {
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
      });

      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/bookings/me',
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({
            Authorization: 'Bearer jwt-user-token',
          }),
        })
      );

      const list = screen.getByRole('list', { name: /user bookings/i });
      const cards = within(list).getAllByRole('listitem');
      expect(cards).toHaveLength(2);

      expect(within(cards[0]).getByText('Indie Rock Night')).toBeInTheDocument();
      expect(
        within(cards[0]).getByText('AntiSocial, Lower Parel')
      ).toBeInTheDocument();
      expect(within(cards[0]).getByText('CONFIRMED')).toBeInTheDocument();
      expect(within(cards[0]).getByText('3')).toBeInTheDocument();
      expect(within(cards[0]).getByText('$225')).toBeInTheDocument();

      expect(within(cards[1]).getByText('Tech Summit 2026')).toBeInTheDocument();
      expect(within(cards[1]).getByText('CANCELLED')).toBeInTheDocument();
      expect(within(cards[1]).getByText('Free')).toBeInTheDocument();
    });

    it('omits Authorization header when token is not provided', async () => {
      fetchSpy.mockResolvedValueOnce(createJsonResponse([]));

      render(<MyBookingsPage />);

      await waitFor(() => {
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
      });

      const [, init] = fetchSpy.mock.calls[0];
      const headers = (init?.headers ?? {}) as Record<string, string>;
      expect(headers.Authorization).toBeUndefined();
    });

    it('supports wrapped { bookings: [...] } and flat legacy booking payload fields', async () => {
      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      fetchSpy.mockResolvedValueOnce(
        createJsonResponse({
          bookings: [
            {
              _id: 'legacy-99',
              eventName: 'Classical Symphony',
              venue: 'NCPA Tata Theatre',
              eventDateTime: futureDate,
              quantity: 4,
              totalAmount: 320.5,
              createdAt: '2026-12-05T08:00:00.000Z',
              status: 'confirmed',
            },
          ],
        })
      );

      render(<MyBookingsPage token="tok" />);

      expect(await screen.findByText('Classical Symphony')).toBeInTheDocument();
      expect(screen.getByText('NCPA Tata Theatre')).toBeInTheDocument();
      expect(screen.getByText('4')).toBeInTheDocument();
      expect(screen.getByText('$320.50')).toBeInTheDocument();
      expect(screen.getByText('CONFIRMED')).toBeInTheDocument();
    });

    it('filters out malformed entries missing an id or valid event dateTime', async () => {
      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      fetchSpy.mockResolvedValueOnce(
        createJsonResponse([
          null,
          { id: '', event: { name: 'No ID Event', dateTime: futureDate } },
          { id: 'no-date', event: { name: 'No Date Event', dateTime: '' } },
          buildBooking({
            id: 'valid-1',
            event: {
              id: 'e-valid',
              name: 'Valid Concert',
              venue: 'BKC Arena',
              dateTime: futureDate,
            },
          }),
        ])
      );

      render(<MyBookingsPage token="tok" />);

      expect(await screen.findByText('Valid Concert')).toBeInTheDocument();
      expect(screen.queryByText('No ID Event')).not.toBeInTheDocument();
      expect(screen.queryByText('No Date Event')).not.toBeInTheDocument();
    });

    it('renders empty state when user has no bookings', async () => {
      fetchSpy.mockResolvedValueOnce(createJsonResponse({ data: [] }));

      render(<MyBookingsPage token="tok" />);

      expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument();
      expect(
        screen.getByText(/confirmed and past event reservations will appear here/i)
      ).toBeInTheDocument();
    });
  });

  describe('Fetch Error Handling & Non-Leaking Alerts', () => {
    it('renders sanitized API error message without raw stack traces on HTTP failure', async () => {
      fetchSpy.mockResolvedValueOnce(
        createJsonResponse(
          {
            message: 'Session expired. Please sign in again.',
          },
          401
        )
      );

      render(<MyBookingsPage token="expired-tok" />);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Session expired. Please sign in again.');
    });

    it('falls back to generic message when server error contains a stack trace or non-JSON body', async () => {
      fetchSpy.mockResolvedValueOnce(
        createJsonResponse(
          {
            message:
              'Error: DB connection failed\n    at Pool.query (/app/src/db.ts:42:11)',
          },
          500
        )
      );

      render(<MyBookingsPage token="tok" />);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(
        /unable to load your bookings\. please try again\./i
      );
      expect(alert.textContent).not.toContain('Pool.query');
      expect(alert.textContent).not.toContain('/app/src/db.ts');
    });

    it('renders safe network error alert when GET /api/bookings/me throws', async () => {
      fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));

      render(<MyBookingsPage token="tok" />);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(
        /unable to load your bookings due to a network error/i
      );
      expect(alert.textContent).not.toContain('TypeError');
    });
  });

  describe('Conditional Cancel Booking Visibility & Guardrails', () => {
    it('shows Cancel Booking only for CONFIRMED future events and hides it for past, invalid-date, and CANCELLED bookings', async () => {
      const futureDate = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
      const pastDate = new Date(Date.now() - 60 * 1000).toISOString();

      fetchSpy.mockResolvedValueOnce(
        createJsonResponse([
          buildBooking({
            id: 'eligible-future',
            status: 'confirmed',
            event: {
              id: 'e1',
              name: 'Eligible Future Concert',
              venue: 'Venue A',
              dateTime: futureDate,
            },
          }),
          buildBooking({
            id: 'past-confirmed',
            status: 'CONFIRMED',
            event: {
              id: 'e2',
              name: 'Past Confirmed Concert',
              venue: 'Venue B',
              dateTime: pastDate,
            },
          }),
          buildBooking({
            id: 'future-cancelled',
            status: 'CANCELLED',
            event: {
              id: 'e3',
              name: 'Already Cancelled Future Event',
              venue: 'Venue C',
              dateTime: futureDate,
            },
          }),
          buildBooking({
            id: 'invalid-date-confirmed',
            status: 'CONFIRMED',
            event: {
              id: 'e4',
              name: 'Corrupt Date Event',
              venue: 'Venue D',
              dateTime: 'not-a-valid-date',
            },
          }),
        ])
      );

      render(<MyBookingsPage token="tok" />);

      await screen.findByText('Eligible Future Concert');

      const cancelButtons = screen.getAllByRole('button', {
        name: /cancel booking/i,
      });
      expect(cancelButtons).toHaveLength(1);

      const eligibleCard = screen
        .getByText('Eligible Future Concert')
        .closest('li');
      expect(eligibleCard).not.toBeNull();
      expect(
        within(eligibleCard!).getByRole('button', { name: /cancel booking/i })
      ).toBeInTheDocument();

      const pastCard = screen.getByText('Past Confirmed Concert').closest('li');
      expect(
        within(pastCard!).queryByRole('button', { name: /cancel booking/i })
      ).not.toBeInTheDocument();

      const cancelledCard = screen
        .getByText('Already Cancelled Future Event')
        .closest('li');
      expect(
        within(cancelledCard!).queryByRole('button', { name: /cancel booking/i })
      ).not.toBeInTheDocument();

      const corruptDateCard = screen
        .getByText('Corrupt Date Event')
        .closest('li');
      expect(
        within(corruptDateCard!).queryByRole('button', {
          name: /cancel booking/i,
        })
      ).not.toBeInTheDocument();
    });
  });

  describe('Cancellation Confirmation Dialog, Duplicate Prevention & Instant UI Update', () => {
    it('opens confirmation modal, supports dismissing via Keep Booking, Escape key, and backdrop click without calling cancel API', async () => {
      const user = userEvent.setup();
      fetchSpy.mockResolvedValueOnce(
        createJsonResponse([
          buildBooking({
            id: 'b-101',
            tickets: 1,
            event: {
              id: 'e-101',
              name: 'Comedy Night Live',
              venue: 'Habitat, Khar',
              dateTime: new Date(Date.now() + 86400000).toISOString(),
            },
          }),
        ])
      );

      render(<MyBookingsPage token="tok" />);

      const cancelBtn = await screen.findByRole('button', {
        name: /cancel booking/i,
      });

      await user.click(cancelBtn);
      const dialog = screen.getByRole('dialog', { name: /cancel booking\?/i });
      expect(dialog).toHaveTextContent(/Comedy Night Live/);
      expect(dialog).toHaveTextContent(/1 ticket\)/);

      await user.click(
        within(dialog).getByRole('button', { name: /keep booking/i })
      );
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      await user.click(cancelBtn);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      await user.click(cancelBtn);
      const reopenedDialog = screen.getByRole('dialog');
      await user.click(reopenedDialog.parentElement!);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('prevents duplicate submissions while in-flight, sends POST /api/bookings/:id/cancel, and updates status to CANCELLED immediately', async () => {
      const user = userEvent.setup();
      fetchSpy.mockResolvedValueOnce(
        createJsonResponse([
          buildBooking({
            id: 'booking/special#1',
            tickets: 2,
            event: {
              id: 'e-202',
              name: 'Electronic Festival',
              venue: 'Mahalaxmi Racecourse',
              dateTime: new Date(Date.now() + 86400000).toISOString(),
            },
          }),
        ])
      );

      render(<MyBookingsPage token="secret-jwt" />);

      await user.click(
        await screen.findByRole('button', { name: /cancel booking/i })
      );

      let resolveCancel!: (value: Response) => void;
      fetchSpy.mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          resolveCancel = resolve;
        })
      );

      const confirmBtn = screen.getByRole('button', {
        name: /confirm cancellation/i,
      });
      const keepBtn = screen.getByRole('button', { name: /keep booking/i });

      await user.click(confirmBtn);
      await user.click(confirmBtn);

      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(fetchSpy).toHaveBeenLastCalledWith(
        `/api/bookings/${encodeURIComponent('booking/special#1')}/cancel`,
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            Authorization: 'Bearer secret-jwt',
          }),
        })
      );

      expect(confirmBtn).toBeDisabled();
      expect(keepBtn).toBeDisabled();

      await user.keyboard('{Escape}');
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      resolveCancel(createJsonResponse({ status: 'CANCELLED' }, 200));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      expect(screen.getByText('CANCELLED')).toBeInTheDocument();
      expect(screen.queryByText('CONFIRMED')).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /cancel booking/i })
      ).not.toBeInTheDocument();
    });

    it('renders non-leaking error alert and preserves CONFIRMED state when cancellation fails with HTTP error or network error', async () => {
      const user = userEvent.setup();
      fetchSpy.mockResolvedValueOnce(
        createJsonResponse([
          buildBooking({
            id: 'b-fail',
            event: {
              id: 'e-303',
              name: 'Jazz Evening',
              venue: 'Royal Opera House',
              dateTime: new Date(Date.now() + 86400000).toISOString(),
            },
          }),
        ])
      );

      render(<MyBookingsPage token="tok" />);

      await user.click(
        await screen.findByRole('button', { name: /cancel booking/i })
      );

      fetchSpy.mockResolvedValueOnce(
        createJsonResponse(
          {
            message: 'Cancellation window has closed for this event.',
          },
          400
        )
      );

      await user.click(
        screen.getByRole('button', { name: /confirm cancellation/i })
      );

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(
        'Cancellation window has closed for this event.'
      );
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByText('CONFIRMED')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /cancel booking/i })
      ).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /cancel booking/i }));
      fetchSpy.mockRejectedValueOnce(new Error('ECONNRESET'));

      await user.click(
        screen.getByRole('button', { name: /confirm cancellation/i })
      );

      const networkAlert = await screen.findByRole('alert');
      expect(networkAlert).toHaveTextContent(
        /unable to cancel booking due to a network error/i
      );
      expect(networkAlert.textContent).not.toContain('ECONNRESET');
      expect(screen.getByText('CONFIRMED')).toBeInTheDocument();
    });
  });

  describe('Header Navigation Action', () => {
    it('renders Browse Events link by default or invokes onBrowseEvents callback when provided', async () => {
      const user = userEvent.setup();
      fetchSpy.mockResolvedValueOnce(createJsonResponse([]));

      const { unmount } = render(<MyBookingsPage eventsHref="/events" />);
      const link = await screen.findByRole('link', { name: /browse events/i });
      expect(link).toHaveAttribute('href', '/events');
      unmount();

      fetchSpy.mockResolvedValueOnce(createJsonResponse([]));
      const onBrowseEvents = vi.fn();
      render(<MyBookingsPage onBrowseEvents={onBrowseEvents} />);

      const button = await screen.findByRole('button', {
        name: /browse events/i,
      });
      await user.click(button);
      expect(onBrowseEvents).toHaveBeenCalledTimes(1);
    });
  });
});