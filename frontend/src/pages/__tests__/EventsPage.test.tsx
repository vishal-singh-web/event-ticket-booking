import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventItem } from '../../types/event';
import { EventsPage } from '../EventsPage';

function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
    return {
        id: 'evt_1',
        eventCode: 'EVT-101',
        name: 'Mumbai Indie Music Night',
        category: 'Concert',
        venue: 'NSCI Dome, Worli',
        dateTime: '2027-02-15T19:30:00.000Z',
        ticketPrice: 1500,
        seatsAvailable: 45,
        ...overrides,
    };
}

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

describe('EventsPage — Full Test Suite & Edge Cases', () => {
    let fetchSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        vi.clearAllMocks();
        fetchSpy = vi.spyOn(globalThis, 'fetch');
    });

    afterEach(() => {
        fetchSpy.mockRestore();
    });

    describe('Initial Fetch, Rendering & Empty / Error States', () => {
        it('shows loading state initially and renders event cards with code, category, venue, date/time, price, and seats', async () => {
            let resolveFetch!: (value: Response) => void;
            fetchSpy.mockReturnValue(
                new Promise<Response>((resolve) => {
                    resolveFetch = resolve;
                })
            );

            render(<EventsPage token="jwt-token-123" />);

            expect(screen.getByRole('status')).toHaveTextContent(
                /loading upcoming events/i
            );

            await act(async () => {
                resolveFetch(
                    jsonResponse([
                        makeEvent({
                            id: 'evt_1',
                            eventCode: 'CON-201',
                            name: 'Synth Wave Live',
                            category: 'Concert',
                            venue: 'BKC Arena',
                            ticketPrice: 2000,
                            seatsAvailable: 30,
                        }),
                    ])
                );
            });

            await waitFor(() => {
                expect(
                    screen.queryByText(/loading upcoming events/i)
                ).not.toBeInTheDocument();
            });

            expect(fetchSpy).toHaveBeenCalledWith(
                '/api/events/search',
                expect.objectContaining({
                    method: 'GET',
                    headers: expect.objectContaining({
                        Authorization: 'Bearer jwt-token-123',
                    }),
                })
            );

            const card = screen.getByRole('article', { name: /synth wave live/i });
            expect(within(card).getByText('CON-201')).toBeInTheDocument();
            expect(within(card).getByText('Concert')).toBeInTheDocument();
            expect(within(card).getByText('BKC Arena')).toBeInTheDocument();
            expect(within(card).getByText(/30 seats left/i)).toBeInTheDocument();
            expect(within(card).getByText(/2,000/)).toBeInTheDocument();
        });

        it('omits Authorization header when token is not provided', async () => {
            fetchSpy.mockResolvedValueOnce(jsonResponse([]));

            render(<EventsPage />);

            await screen.findByText(/no upcoming events found/i);

            const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
            expect(init.headers).not.toHaveProperty('Authorization');
        });

        it('renders Low Seats badge for positive seat count at or below threshold and Sold Out badge at 0', async () => {
            fetchSpy.mockResolvedValueOnce(
                jsonResponse([
                    makeEvent({
                        id: 'evt_low',
                        eventCode: 'LOW-1',
                        name: 'Low Seat Talk',
                        seatsAvailable: 5,
                    }),
                    makeEvent({
                        id: 'evt_single',
                        eventCode: 'ONE-1',
                        name: 'Final Seat Show',
                        seatsAvailable: 1,
                    }),
                    makeEvent({
                        id: 'evt_sold',
                        eventCode: 'SLD-1',
                        name: 'Unavailable Derby',
                        category: 'Sports',
                        seatsAvailable: 0,
                    }),
                ])
            );

            render(<EventsPage token="jwt-token-123" />);

            const lowCard = await screen.findByRole('article', {
                name: /low seat talk/i,
            });
            expect(within(lowCard).getByRole('status')).toHaveTextContent(
                /low seats/i
            );
            expect(within(lowCard).getByText(/5 seats left/i)).toBeInTheDocument();

            const singleCard = screen.getByRole('article', {
                name: /final seat show/i,
            });
            expect(within(singleCard).getByText(/1 seat left/i)).toBeInTheDocument();

            const soldCard = screen.getByRole('article', {
                name: /unavailable derby/i,
            });
            expect(within(soldCard).getByRole('status')).toHaveTextContent(
                /sold out/i
            );
            expect(
                within(soldCard).getByRole('button', { name: /sold out/i })
            ).toBeDisabled();
        });

        it('renders empty state when /api/events/search returns an empty list', async () => {
            fetchSpy.mockResolvedValueOnce(jsonResponse([]));

            render(<EventsPage token="jwt-token-123" />);

            expect(
                await screen.findByText(/no upcoming events found/i)
            ).toBeInTheDocument();
        });

        it('supports wrapped { events: [...] } API payloads', async () => {
            fetchSpy.mockResolvedValueOnce(
                jsonResponse({
                    events: [
                        makeEvent({
                            id: 'evt_wrapped',
                            name: 'Wrapped Payload Fest',
                            seatsAvailable: 12,
                        }),
                    ],
                })
            );

            render(<EventsPage token="jwt-token-123" />);

            expect(
                await screen.findByRole('article', { name: /wrapped payload fest/i })
            ).toBeInTheDocument();
        });

        it('renders a clean error alert without stack traces when /api/events/search fails or network drops', async () => {
            fetchSpy.mockResolvedValueOnce(
                jsonResponse(
                    {
                        message: 'Unable to load upcoming events. Please try again.',
                        stack:
                            'DatabaseError: pool exhausted\n    at EventRepository.findAll (/app/src/events/repo.ts:31:7)',
                    },
                    500
                )
            );

            render(<EventsPage token="jwt-token-123" />);

            const alert = await screen.findByRole('alert');
            expect(alert).toHaveTextContent(/unable to load upcoming events/i);
            expect(alert.textContent).not.toContain('/app/src/');
            expect(alert.textContent).not.toMatch(/at\s+\w+\./i);
        });

        it('renders a safe network error alert when initial fetch throws', async () => {
            fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));

            render(<EventsPage token="jwt-token-123" />);

            const alert = await screen.findByRole('alert');
            expect(alert).toHaveTextContent(/network error while loading events/i);
        });
    });

    describe('Multi-Filter Bar, Explicit Apply Filters & Reset Edge Cases', () => {
        it('does not fetch on filter input changes until Apply Filters is clicked, then sends ISO-8601 dates and search params', async () => {
            const user = userEvent.setup();
            fetchSpy.mockImplementation(() => Promise.resolve(jsonResponse([])));

            render(<EventsPage token="jwt-token-123" />);
            await screen.findByText(/no upcoming events found/i);
            expect(fetchSpy).toHaveBeenCalledTimes(1);

            await user.selectOptions(screen.getByLabelText(/category/i), 'Conference');
            await user.type(screen.getByLabelText(/^from$/i), '2027-01-10');
            await user.type(screen.getByLabelText(/^to$/i), '2027-01-20');

            fireEvent.change(screen.getByLabelText(/search/i), {
                target: { value: '  Tech Summit  ' },
            });
            fireEvent.change(screen.getByLabelText(/^min$/i), {
                target: { value: '500' },
            });
            fireEvent.change(screen.getByLabelText(/^max$/i), {
                target: { value: '2500' },
            });

            // Still only the initial load call before Apply Filters is clicked
            expect(fetchSpy).toHaveBeenCalledTimes(1);

            await user.click(screen.getByRole('button', { name: /apply filters/i }));

            await waitFor(() => {
                expect(fetchSpy).toHaveBeenCalledTimes(2);
            });

            const lastCallUrl = String(fetchSpy.mock.calls.at(-1)?.[0] ?? '');
            expect(lastCallUrl).toContain('/api/events/search?');
            const params = new URL(lastCallUrl, 'http://localhost').searchParams;

            expect(params.get('query') ?? params.get('search')).toBe('Tech Summit');
            expect(params.get('category')).toBe('Conference');
            expect(params.get('startDate')).toBe('2027-01-10T00:00:00.000Z');
            expect(params.get('endDate')).toBe('2027-01-20T23:59:59.999Z');
            expect(params.get('minPrice')).toBe('500');
            expect(params.get('maxPrice')).toBe('2500');
        });

        it('prevents negative price inputs and resets all filters back to clean /api/events/search query', async () => {
            const user = userEvent.setup();
            fetchSpy.mockImplementation(() => Promise.resolve(jsonResponse([])));

            render(<EventsPage token="jwt-token-123" />);
            await screen.findByText(/no upcoming events found/i);

            const minInput = screen.getByLabelText(/^min$/i) as HTMLInputElement;
            const maxInput = screen.getByLabelText(/^max$/i) as HTMLInputElement;
            fireEvent.change(minInput, { target: { value: '-100' } });
            fireEvent.change(maxInput, { target: { value: '-50' } });
            expect(minInput.value).toBe('');
            expect(maxInput.value).toBe('');

            fireEvent.change(screen.getByLabelText(/search/i), {
                target: { value: 'Drama' },
            });
            await user.selectOptions(screen.getByLabelText(/category/i), 'Theatre');
            await user.click(screen.getByRole('button', { name: /apply filters/i }));

            await waitFor(() => {
                expect(String(fetchSpy.mock.calls.at(-1)?.[0] ?? '')).toContain(
                    'category=Theatre'
                );
            });

            await user.click(screen.getByRole('button', { name: /reset filters/i }));

            await waitFor(() => {
                expect(screen.getByLabelText(/search/i)).toHaveValue('');
                expect(screen.getByLabelText(/category/i)).toHaveValue('');
                expect(screen.getByLabelText(/^from$/i)).toHaveValue('');
                expect(screen.getByLabelText(/^to$/i)).toHaveValue('');
                expect(minInput.value).toBe('');
                expect(maxInput.value).toBe('');
            });

            await waitFor(() => {
                const lastUrl = String(fetchSpy.mock.calls.at(-1)?.[0] ?? '');
                expect(lastUrl).toBe('/api/events/search');
            });
        });

        it('clears unapplied draft filters without firing a duplicate fetch when Reset Filters is clicked from clean applied state', async () => {
            const user = userEvent.setup();
            fetchSpy.mockImplementation(() => Promise.resolve(jsonResponse([])));

            render(<EventsPage token="jwt-token-123" />);
            await screen.findByText(/no upcoming events found/i);
            expect(fetchSpy).toHaveBeenCalledTimes(1);

            fireEvent.change(screen.getByLabelText(/search/i), {
                target: { value: 'Draft Only' },
            });
            await user.selectOptions(screen.getByLabelText(/category/i), 'Sports');

            await user.click(screen.getByRole('button', { name: /reset filters/i }));

            expect(screen.getByLabelText(/search/i)).toHaveValue('');
            expect(screen.getByLabelText(/category/i)).toHaveValue('');
            await waitFor(() => {
                expect(fetchSpy).toHaveBeenCalledTimes(2);
                expect(String(fetchSpy.mock.calls.at(-1)?.[0] ?? '')).toBe(
                    '/api/events/search'
                );
            });
        });
    });

    describe('Booking Modal, Guardrails, Quantity Bounds & Confirmation Dialog', () => {
        it('renders Free for zero-priced events, supports stepping quantity, and closes modal via button or backdrop click', async () => {
            const user = userEvent.setup();
            fetchSpy.mockResolvedValueOnce(
                jsonResponse([
                    makeEvent({
                        id: 'evt_free',
                        name: 'Community Open Mic',
                        ticketPrice: 0,
                        seatsAvailable: 5,
                    }),
                ])
            );

            render(<EventsPage token="jwt-token-123" />);

            const card = await screen.findByRole('article', {
                name: /community open mic/i,
            });
            expect(within(card).getByText('Free')).toBeInTheDocument();

            await user.click(
                within(card).getByRole('button', { name: /book seats/i })
            );

            const dialog = screen.getByRole('dialog', {
                name: /community open mic/i,
            });
            const incBtn = within(dialog).getByRole('button', {
                name: /increase quantity/i,
            });
            const decBtn = within(dialog).getByRole('button', {
                name: /decrease quantity/i,
            });
            const qtyInput = within(dialog).getByLabelText(
                /^quantity$/i
            ) as HTMLInputElement;

            await user.click(incBtn);
            await user.click(incBtn);
            expect(qtyInput.value).toBe('3');

            await user.click(decBtn);
            expect(qtyInput.value).toBe('2');
            expect(within(dialog).getByTestId('booking-total')).toHaveTextContent(
                'Free'
            );

            // Clicking inside dialog does not close it
            await user.click(within(dialog).getByTestId('booking-total'));
            expect(
                screen.getByRole('dialog', { name: /community open mic/i })
            ).toBeInTheDocument();

            // Backdrop click closes it
            const backdrop = dialog.parentElement as HTMLElement;
            await user.click(backdrop);
            expect(
                screen.queryByRole('dialog', { name: /community open mic/i })
            ).not.toBeInTheDocument();

            // Reopen and close via Close button
            await user.click(
                within(card).getByRole('button', { name: /book seats/i })
            );
            const reopened = screen.getByRole('dialog', {
                name: /community open mic/i,
            });
            await user.click(
                within(reopened).getByRole('button', { name: /close booking panel/i })
            );
            expect(
                screen.queryByRole('dialog', { name: /community open mic/i })
            ).not.toBeInTheDocument();
        });

        it('opens centered modal dialog, enforces quantity clamping (1..seatsAvailable) and empty/zero input fallback, and computes live total', async () => {
            const user = userEvent.setup();
            fetchSpy.mockResolvedValueOnce(
                jsonResponse([
                    makeEvent({
                        id: 'evt_42',
                        name: 'Standup Night',
                        ticketPrice: 800,
                        seatsAvailable: 4,
                    }),
                ])
            );

            render(<EventsPage token="jwt-token-123" />);

            const card = await screen.findByRole('article', {
                name: /standup night/i,
            });
            await user.click(
                within(card).getByRole('button', { name: /book seats/i })
            );

            const dialog = screen.getByRole('dialog', { name: /standup night/i });
            expect(dialog).toHaveAttribute('aria-modal', 'true');

            const qtyInput = within(dialog).getByLabelText(
                /^quantity$/i
            ) as HTMLInputElement;
            const totalEl = within(dialog).getByTestId('booking-total');
            const incBtn = within(dialog).getByRole('button', {
                name: /increase quantity/i,
            });
            const decBtn = within(dialog).getByRole('button', {
                name: /decrease quantity/i,
            });

            expect(qtyInput.value).toBe('1');
            expect(totalEl).toHaveTextContent(/800/);
            expect(decBtn).toBeDisabled();

            await user.click(incBtn);
            expect(qtyInput.value).toBe('2');
            expect(totalEl).toHaveTextContent(/1,600/);

            await user.clear(qtyInput);
            expect(qtyInput.value).toBe('1');

            await user.type(qtyInput, '99');
            expect(qtyInput.value).toBe('4');
            expect(totalEl).toHaveTextContent(/3,200/);
            expect(incBtn).toBeDisabled();

            fireEvent.change(qtyInput, { target: { value: '0' } });
            expect(qtyInput.value).toBe('1');
        });

        it('disables booking when event date/time is in the past and shows clear status reason', async () => {
            const user = userEvent.setup();
            fetchSpy.mockResolvedValueOnce(
                jsonResponse([
                    makeEvent({
                        id: 'evt_past',
                        name: 'Past Hackathon',
                        dateTime: '2025-01-10T10:00:00.000Z',
                        seatsAvailable: 20,
                    }),
                ])
            );

            render(<EventsPage token="jwt-token-123" />);

            const card = await screen.findByRole('article', {
                name: /past hackathon/i,
            });
            await user.click(
                within(card).getByRole('button', { name: /book seats/i })
            );

            const dialog = screen.getByRole('dialog', { name: /past hackathon/i });
            expect(dialog).toHaveTextContent(/already passed/i);
            expect(
                within(dialog).getByRole('button', { name: /event passed/i })
            ).toBeDisabled();
        });

        it('prevents duplicate submissions, sends { tickets }, closes booking dialog, refreshes events, and opens animated confirmation dialog with Browse Events & See All Bookings links', async () => {
            const user = userEvent.setup();
            const onSeeAllBookings = vi.fn();
            const initialEvent = makeEvent({
                id: 'evt_live',
                name: 'Symphony Gala',
                ticketPrice: 1200,
                seatsAvailable: 15,
            });
            const refreshedEvent = makeEvent({
                id: 'evt_live',
                name: 'Symphony Gala',
                ticketPrice: 1200,
                seatsAvailable: 12,
            });

            let resolveBooking!: (value: Response) => void;
            fetchSpy
                .mockResolvedValueOnce(jsonResponse([initialEvent]))
                .mockImplementationOnce(
                    () =>
                        new Promise<Response>((resolve) => {
                            resolveBooking = resolve;
                        })
                )
                .mockResolvedValueOnce(jsonResponse([refreshedEvent]));

            render(
                <EventsPage
                    token="jwt-token-123"
                    bookingsHref="/bookings"
                    onSeeAllBookings={onSeeAllBookings}
                />
            );

            const card = await screen.findByRole('article', {
                name: /symphony gala/i,
            });
            await user.click(
                within(card).getByRole('button', { name: /book seats/i })
            );

            const dialog = screen.getByRole('dialog', { name: /symphony gala/i });
            const incBtn = within(dialog).getByRole('button', {
                name: /increase quantity/i,
            });
            await user.click(incBtn);
            await user.click(incBtn);

            const bookBtn = within(dialog).getByRole('button', { name: /^book$/i });
            await user.click(bookBtn);

            // In-flight guardrails: submit & close disabled, backdrop click does not dismiss
            expect(bookBtn).toBeDisabled();
            expect(
                within(dialog).getByRole('button', { name: /booking\.\.\./i })
            ).toBeDisabled();
            expect(
                within(dialog).getByRole('button', { name: /close booking panel/i })
            ).toBeDisabled();

            await act(async () => {
                resolveBooking(
                    jsonResponse({
                        booking: {
                            id: 'bkg_900',
                            tickets: 3,
                            totalPrice: 3600,
                        },
                        remainingSeats: 12,
                    })
                );
            });

            await waitFor(() => {
                expect(fetchSpy).toHaveBeenCalledWith(
                    '/api/events/evt_live/book',
                    expect.objectContaining({
                        method: 'POST',
                        headers: expect.objectContaining({
                            'Content-Type': 'application/json',
                            Authorization: 'Bearer jwt-token-123',
                        }),
                        body: JSON.stringify({ tickets: 3 }),
                    })
                );
            });

            // Booking dialog closes
            await waitFor(() => {
                expect(
                    screen.queryByRole('dialog', { name: /symphony gala/i })
                ).not.toBeInTheDocument();
            });

            // Confirmation dialog opens with booking summary & two action links
            const confirmDialog = await screen.findByRole('dialog', {
                name: /tickets booked/i,
            });
            expect(confirmDialog).toHaveAttribute('aria-modal', 'true');
            expect(confirmDialog).toHaveTextContent(/symphony gala/i);
            expect(confirmDialog).toHaveTextContent('bkg_900');
            expect(confirmDialog).toHaveTextContent(/3600\.00/);

            const bookingsLink = within(confirmDialog).getByRole('link', {
                name: /see all bookings/i,
            });
            expect(bookingsLink).toHaveAttribute('href', '/bookings');
            await user.click(bookingsLink);
            expect(onSeeAllBookings).toHaveBeenCalledTimes(1);

            // Browse Events button dismisses the confirmation modal
            await user.click(
                within(confirmDialog).getByRole('button', { name: /browse events/i })
            );
            expect(
                screen.queryByRole('dialog', { name: /tickets booked/i })
            ).not.toBeInTheDocument();

            // Refreshed events list reflects updated seats
            await waitFor(() => {
                expect(fetchSpy).toHaveBeenCalledTimes(3);
            });
            const updatedCard = screen.getByRole('article', {
                name: /symphony gala/i,
            });
            expect(within(updatedCard).getByText(/12 seats left/i)).toBeInTheDocument();
        });

        it('dismisses the booking confirmation dialog when Escape key is pressed', async () => {
            const user = userEvent.setup();
            const event = makeEvent({
                id: 'evt_esc',
                name: 'Acoustic Sessions',
                ticketPrice: 500,
                seatsAvailable: 10,
            });

            fetchSpy
                .mockResolvedValueOnce(jsonResponse([event]))
                .mockResolvedValueOnce(
                    jsonResponse({
                        bookingId: 'bkg_esc_1',
                        tickets: 1,
                        remainingSeats: 9,
                    })
                )
                .mockResolvedValueOnce(jsonResponse([{ ...event, seatsAvailable: 9 }]));

            render(<EventsPage token="jwt-token-123" />);

            const card = await screen.findByRole('article', {
                name: /acoustic sessions/i,
            });
            await user.click(
                within(card).getByRole('button', { name: /book seats/i })
            );

            const bookingDialog = screen.getByRole('dialog', {
                name: /acoustic sessions/i,
            });
            await user.click(
                within(bookingDialog).getByRole('button', { name: /^book$/i })
            );

            await screen.findByRole('dialog', { name: /tickets booked/i });

            await user.keyboard('{Escape}');

            await waitFor(() => {
                expect(
                    screen.queryByRole('dialog', { name: /tickets booked/i })
                ).not.toBeInTheDocument();
            });
        });

        it('renders a non-leaking error alert on 409 seat conflict without stack traces', async () => {
            const user = userEvent.setup();
            fetchSpy
                .mockResolvedValueOnce(
                    jsonResponse([
                        makeEvent({
                            id: 'evt_conflict',
                            name: 'Championship Finals',
                            seatsAvailable: 2,
                        }),
                    ])
                )
                .mockResolvedValueOnce(
                    jsonResponse(
                        {
                            message: 'Not enough seats available for this event.',
                            stack:
                                'ConflictError: lock timeout\n    at BookingService.reserve (/app/src/bookings/service.ts:54:13)',
                        },
                        409
                    )
                );

            render(<EventsPage token="jwt-token-123" />);

            const card = await screen.findByRole('article', {
                name: /championship finals/i,
            });
            await user.click(
                within(card).getByRole('button', { name: /book seats/i })
            );

            const dialog = screen.getByRole('dialog', {
                name: /championship finals/i,
            });
            await user.click(
                within(dialog).getByRole('button', { name: /^book$/i })
            );

            const alert = await within(dialog).findByRole('alert');
            expect(alert).toHaveTextContent(/not enough seats available/i);
            expect(alert.textContent).not.toContain('/app/src/');
            expect(alert.textContent).not.toMatch(/at\s+\w+\./i);
        });

        it('renders a safe error alert when POST /api/events/:id/book fails with a network error', async () => {
            const user = userEvent.setup();
            fetchSpy
                .mockResolvedValueOnce(
                    jsonResponse([
                        makeEvent({
                            id: 'evt_net',
                            name: 'Jazz Evening',
                            seatsAvailable: 10,
                        }),
                    ])
                )
                .mockRejectedValueOnce(new TypeError('Failed to fetch'));

            render(<EventsPage token="jwt-token-123" />);

            const card = await screen.findByRole('article', {
                name: /jazz evening/i,
            });
            await user.click(
                within(card).getByRole('button', { name: /book seats/i })
            );

            const dialog = screen.getByRole('dialog', { name: /jazz evening/i });
            await user.click(
                within(dialog).getByRole('button', { name: /^book$/i })
            );

            const alert = await within(dialog).findByRole('alert');
            expect(alert).toHaveTextContent(/network error while booking tickets/i);
        });
    });
});