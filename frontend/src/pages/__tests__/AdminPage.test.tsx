import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminPage } from '../AdminPage';

interface MockAdminEventInput {
    id?: string;
    name?: string;
    code?: string;
    eventCode?: string;
    category?: string;
    venue?: string;
    dateTime?: string;
    price?: number;
    ticketPrice?: number;
    seatsAvailable?: number;
}

function createJsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

function buildEvent(overrides: MockAdminEventInput = {}) {
    return {
        id: 'evt-1',
        name: 'Mumbai Jazz Fest',
        code: 'MJF-2026',
        category: 'Concert',
        venue: 'NCPA, Nariman Point',
        dateTime: '2026-12-25T19:00:00.000Z',
        price: 75,
        seatsAvailable: 120,
        ...overrides,
    };
}

describe('AdminPage — Full Test Suite & Edge Cases', () => {
    let fetchSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        fetchSpy = vi.spyOn(globalThis, 'fetch');
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('Initial Fetch, Table Rendering & Empty / Error States', () => {
        it('shows loading indicator initially, sends Authorization header, and renders events with code, price, and seats', async () => {
            let resolveFetch!: (value: Response) => void;
            fetchSpy.mockReturnValueOnce(
                new Promise<Response>((resolve) => {
                    resolveFetch = resolve;
                })
            );

            render(<AdminPage token="admin-jwt-token" />);

            expect(screen.getByRole('status')).toHaveTextContent(/loading events/i);

            resolveFetch(
                createJsonResponse([
                    buildEvent({
                        id: 'evt-10',
                        name: 'Indie Night',
                        code: 'IND-10',
                        category: 'Concert',
                        venue: 'AntiSocial, Lower Parel',
                        price: 50,
                        seatsAvailable: 80,
                    }),
                    buildEvent({
                        id: 'evt-11',
                        name: 'Community Meetup',
                        eventCode: 'COM-11',
                        category: 'Conference',
                        venue: 'BKC Hub',
                        price: 0,
                        seatsAvailable: 200,
                    }),
                ])
            );

            await waitFor(() => {
                expect(screen.queryByRole('status')).not.toBeInTheDocument();
            });

            expect(fetchSpy).toHaveBeenCalledWith(
                '/api/events/search',
                expect.objectContaining({
                    headers: expect.objectContaining({
                        Authorization: 'Bearer admin-jwt-token',
                    }),
                })
            );

            const rows = screen.getAllByRole('row');
            expect(rows).toHaveLength(3);

            expect(within(rows[1]).getByText('Indie Night')).toBeInTheDocument();
            expect(within(rows[1]).getByText('IND-10')).toBeInTheDocument();
            expect(within(rows[1]).getByText('$50')).toBeInTheDocument();
            expect(within(rows[1]).getByText('80')).toBeInTheDocument();

            expect(within(rows[2]).getByText('Community Meetup')).toBeInTheDocument();
            expect(within(rows[2]).getByText('COM-11')).toBeInTheDocument();
            expect(within(rows[2]).getByText('Free')).toBeInTheDocument();
            expect(within(rows[2]).getByText('200')).toBeInTheDocument();
        });

        it('renders empty state when no events exist and supports Refresh button', async () => {
            const user = userEvent.setup();
            fetchSpy.mockResolvedValueOnce(createJsonResponse([]));

            render(<AdminPage token="admin-token" />);

            expect(await screen.findByText(/no events available/i)).toBeInTheDocument();

            fetchSpy.mockResolvedValueOnce(
                createJsonResponse([
                    buildEvent({ id: 'evt-new', name: 'Refreshed Event', code: 'REF-1' }),
                ])
            );

            await user.click(screen.getByRole('button', { name: /^refresh$/i }));

            expect(await screen.findByText('Refreshed Event')).toBeInTheDocument();
            expect(fetchSpy).toHaveBeenCalledTimes(2);
        });

        it('renders non-leaking error alert when initial load fails or throws network error', async () => {
            fetchSpy.mockRejectedValueOnce(new TypeError('Network unreachable'));

            render(<AdminPage token="admin-token" />);

            const alert = await screen.findByRole('alert');
            expect(alert.textContent).not.toContain('TypeError');
            expect(alert.textContent).not.toContain('at ');
        });
    });

    describe('Create Event Flow (POST /api/events)', () => {
        it('validates required fields and numeric bounds before sending POST /api/events', async () => {
            const user = userEvent.setup();
            fetchSpy.mockResolvedValueOnce(createJsonResponse([]));

            render(<AdminPage token="admin-token" />);

            await screen.findByText(/no events available/i);
            await user.click(screen.getByRole('button', { name: /create event/i }));

            const dialog = screen.getByRole('dialog', { name: /create event/i });
            const submitBtn = within(dialog).getByRole('button', {
                name: /create event/i,
            });

            await user.click(submitBtn);
            expect(within(dialog).getByRole('alert')).toHaveTextContent(
                /event name is required/i
            );
            expect(fetchSpy).toHaveBeenCalledTimes(1);

            await user.type(within(dialog).getByLabelText(/event name/i), 'Hackathon');
            await user.click(submitBtn);
            expect(within(dialog).getByRole('alert')).toHaveTextContent(
                /event code is required/i
            );

            await user.type(within(dialog).getByLabelText(/event code/i), 'HACK-01');
            await user.clear(within(dialog).getByLabelText(/category/i));
            await user.click(submitBtn);
            expect(within(dialog).getByRole('alert')).toHaveTextContent(
                /category is required/i
            );

            await user.type(within(dialog).getByLabelText(/category/i), 'Tech');
            await user.click(submitBtn);
            expect(within(dialog).getByRole('alert')).toHaveTextContent(
                /venue is required/i
            );

            await user.type(within(dialog).getByLabelText(/venue/i), 'IIT Bombay');
            await user.click(submitBtn);
            expect(within(dialog).getByRole('alert')).toHaveTextContent(
                /valid event date and time is required/i
            );

            const dateInput = within(dialog).getByLabelText(/date & time/i);
            fireEvent.change(dateInput, { target: { value: '2026-12-30T18:00' } });

            const modalForm = dialog.querySelector('form')!;
            const priceInput = within(dialog).getByLabelText(/ticket price/i);
            fireEvent.change(priceInput, { target: { value: '-10' } });
            fireEvent.submit(modalForm);
            expect(within(dialog).getByRole('alert')).toHaveTextContent(
                /ticket price must be 0 or greater/i
            );

            fireEvent.change(priceInput, { target: { value: '25' } });
            const seatsInput = within(dialog).getByLabelText(/^seats$/i);
            fireEvent.change(seatsInput, { target: { value: '0' } });
            fireEvent.submit(modalForm);
            expect(within(dialog).getByRole('alert')).toHaveTextContent(
                /seats must be a positive whole number/i
            );
        });

        it('submits valid event payload to POST /api/events, refreshes event list, and closes modal', async () => {
            const user = userEvent.setup();
            fetchSpy.mockResolvedValueOnce(createJsonResponse([]));

            render(<AdminPage token="admin-jwt" />);
            await screen.findByText(/no events available/i);

            await user.click(screen.getByRole('button', { name: /create event/i }));
            const dialog = screen.getByRole('dialog', { name: /create event/i });

            await user.type(
                within(dialog).getByLabelText(/event name/i),
                '  Winter Gala  '
            );
            await user.type(
                within(dialog).getByLabelText(/event code/i),
                '  GALA-26  '
            );
            await user.clear(within(dialog).getByLabelText(/category/i));
            await user.type(within(dialog).getByLabelText(/category/i), 'Theatre');
            await user.type(
                within(dialog).getByLabelText(/venue/i),
                'Royal Opera House'
            );
            await user.type(
                within(dialog).getByLabelText(/date & time/i),
                '2026-12-28T20:00'
            );

            const priceInput = within(dialog).getByLabelText(/ticket price/i);
            await user.clear(priceInput);
            await user.type(priceInput, '120');

            const seatsInput = within(dialog).getByLabelText(/^seats$/i);
            await user.clear(seatsInput);
            await user.type(seatsInput, '150');

            const createdEvent = buildEvent({
                id: 'evt-created',
                name: 'Winter Gala',
                code: 'GALA-26',
                category: 'Theatre',
                venue: 'Royal Opera House',
                price: 120,
                seatsAvailable: 150,
            });

            fetchSpy
                .mockResolvedValueOnce(createJsonResponse(createdEvent, 201))
                .mockResolvedValueOnce(createJsonResponse([createdEvent], 200));

            await user.click(
                within(dialog).getByRole('button', { name: /create event/i })
            );

            await waitFor(() => {
                expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            });

            const postCall = fetchSpy.mock.calls[1];
            expect(postCall[0]).toBe('/api/events');
            expect(postCall[1]?.method).toBe('POST');
            expect(postCall[1]?.headers).toEqual(
                expect.objectContaining({
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer admin-jwt',
                })
            );

            const parsedBody = JSON.parse(String(postCall[1]?.body));
            expect(parsedBody).toMatchObject({
                name: 'Winter Gala',
                eventCode: 'GALA-26',
                category: 'Theatre',
                venue: 'Royal Opera House',
                ticketPrice: 120,
                price: 120,
                seats: 150,
                seatsAvailable: 150,
            });

            expect(await screen.findByText('Winter Gala')).toBeInTheDocument();
            expect(screen.getByText('GALA-26')).toBeInTheDocument();
            expect(screen.getByRole('status')).toHaveTextContent(
                /created event "Winter Gala"/i
            );
        });

        it('surfaces HTTP 409 duplicate eventCode conflict without leaking stack traces', async () => {
            const user = userEvent.setup();
            fetchSpy.mockResolvedValueOnce(createJsonResponse([]));

            render(<AdminPage token="admin-jwt" />);
            await screen.findByText(/no events available/i);

            await user.click(screen.getByRole('button', { name: /create event/i }));
            const dialog = screen.getByRole('dialog', { name: /create event/i });

            await user.type(within(dialog).getByLabelText(/event name/i), 'Dup Fest');
            await user.type(within(dialog).getByLabelText(/event code/i), 'DUP-01');
            await user.type(within(dialog).getByLabelText(/venue/i), 'Arena');
            await user.type(
                within(dialog).getByLabelText(/date & time/i),
                '2026-12-29T18:00'
            );

            fetchSpy.mockResolvedValueOnce(
                createJsonResponse(
                    {
                        message: 'Event code DUP-01 is already in use.',
                    },
                    409
                )
            );

            await user.click(
                within(dialog).getByRole('button', { name: /create event/i })
            );

            const alert = await screen.findByRole('alert');
            expect(alert).toHaveTextContent('Event code DUP-01 is already in use.');

            fetchSpy.mockResolvedValueOnce(
                createJsonResponse(
                    {
                        message:
                            'PrismaClientKnownRequestError\n    at createEvent (/app/src/events.ts:91:15)',
                    },
                    409
                )
            );

            await user.click(
                within(dialog).getByRole('button', { name: /create event/i })
            );

            const sanitizedAlert = await screen.findByRole('alert');
            expect(sanitizedAlert).toHaveTextContent(
                /event with this event code already exists/i
            );
            expect(sanitizedAlert.textContent).not.toContain('PrismaClient');
            expect(sanitizedAlert.textContent).not.toContain('/app/src/events.ts');
        });
    });

    describe('Edit Event Flow (PUT /api/events/:id)', () => {
        it('prefills existing event fields, sends PUT /api/events/:id, and refreshes updated row', async () => {
            const user = userEvent.setup();
            const existingEvent = buildEvent({
                id: 'evt/edit-1',
                name: 'Original Concert',
                eventCode: 'ORIG-01',
                category: 'Concert',
                venue: 'Old Venue',
                dateTime: '2026-12-20T18:30:00.000Z',
                ticketPrice: 60,
                seatsAvailable: 90,
            });

            fetchSpy.mockResolvedValueOnce(createJsonResponse([existingEvent]));

            render(<AdminPage token="admin-jwt" />);
            await screen.findByText('Original Concert');

            await user.click(screen.getByRole('button', { name: /^edit$/i }));

            const dialog = screen.getByRole('dialog', { name: /edit event/i });
            const nameInput = within(dialog).getByLabelText(/event name/i);
            const codeInput = within(dialog).getByLabelText(/event code/i);
            const venueInput = within(dialog).getByLabelText(/venue/i);
            const priceInput = within(dialog).getByLabelText(/ticket price/i);

            expect(nameInput).toHaveValue('Original Concert');
            expect(codeInput).toHaveValue('ORIG-01');
            expect(venueInput).toHaveValue('Old Venue');
            expect(priceInput).toHaveValue(60);

            await user.clear(nameInput);
            await user.type(nameInput, 'Updated Concert');
            await user.clear(venueInput);
            await user.type(venueInput, 'New Stadium');

            const updatedEvent = {
                ...existingEvent,
                name: 'Updated Concert',
                venue: 'New Stadium',
            };

            fetchSpy
                .mockResolvedValueOnce(createJsonResponse(updatedEvent, 200))
                .mockResolvedValueOnce(createJsonResponse([updatedEvent], 200));

            await user.click(
                within(dialog).getByRole('button', { name: /save changes/i })
            );

            await waitFor(() => {
                expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            });

            const updateCall = fetchSpy.mock.calls[1];
            expect(updateCall[0]).toBe(
                `/api/events/${encodeURIComponent('evt/edit-1')}`
            );
            expect(updateCall[1]?.method).toBe('PUT');
            expect(updateCall[1]?.headers).toEqual(
                expect.objectContaining({
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer admin-jwt',
                })
            );

            expect(await screen.findByText('Updated Concert')).toBeInTheDocument();
            expect(screen.getByText('New Stadium')).toBeInTheDocument();
            expect(screen.getByRole('status')).toHaveTextContent(
                /updated event "Updated Concert"/i
            );
        });
    });

    describe('Delete Event Flow with Confirmation (DELETE /api/events/:id)', () => {
        it('opens confirmation dialog, allows dismissing via Cancel or Escape, and deletes event on confirmation', async () => {
            const user = userEvent.setup();
            const targetEvent = buildEvent({
                id: 'evt-del-1',
                name: 'Expo 2026',
                code: 'EXP-26',
            });

            fetchSpy.mockResolvedValueOnce(createJsonResponse([targetEvent]));

            render(<AdminPage token="admin-jwt" />);
            await screen.findByText('Expo 2026');

            await user.click(screen.getByRole('button', { name: /^delete$/i }));
            const dialog = screen.getByRole('dialog', { name: /delete event\?/i });
            expect(dialog).toHaveTextContent(/Expo 2026/);
            expect(dialog).toHaveTextContent(/EXP-26/);

            await user.click(within(dialog).getByRole('button', { name: /^cancel$/i }));
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            expect(fetchSpy).toHaveBeenCalledTimes(1);

            await user.click(screen.getByRole('button', { name: /^delete$/i }));
            expect(screen.getByRole('dialog')).toBeInTheDocument();
            await user.keyboard('{Escape}');
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

            await user.click(screen.getByRole('button', { name: /^delete$/i }));

            let resolveDelete!: (value: Response) => void;
            fetchSpy.mockReturnValueOnce(
                new Promise<Response>((resolve) => {
                    resolveDelete = resolve;
                })
            );

            const confirmDeleteBtn = screen.getByRole('button', {
                name: /confirm delete/i,
            });
            await user.click(confirmDeleteBtn);

            expect(confirmDeleteBtn).toBeDisabled();
            expect(fetchSpy).toHaveBeenCalledTimes(2);
            expect(fetchSpy).toHaveBeenLastCalledWith('/api/events/evt-del-1', {
                method: 'DELETE',
                headers: {
                    Authorization: 'Bearer admin-jwt',
                },
            });

            resolveDelete(new Response(null, { status: 204 }));

            await waitFor(() => {
                expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            });

            expect(screen.queryByText('Expo 2026')).not.toBeInTheDocument();
            expect(screen.getByText(/no events available/i)).toBeInTheDocument();
        });

        it('displays safe error alert and keeps event in list when DELETE fails', async () => {
            const user = userEvent.setup();
            const targetEvent = buildEvent({
                id: 'evt-del-fail',
                name: 'Protected Event',
                code: 'PROT-1',
            });

            fetchSpy.mockResolvedValueOnce(createJsonResponse([targetEvent]));

            render(<AdminPage token="admin-jwt" />);
            await screen.findByText('Protected Event');

            await user.click(screen.getByRole('button', { name: /^delete$/i }));

            fetchSpy.mockResolvedValueOnce(
                createJsonResponse(
                    {
                        message: 'Cannot delete an event with active confirmed bookings.',
                    },
                    400
                )
            );

            await user.click(
                screen.getByRole('button', { name: /confirm delete/i })
            );

            const alert = await screen.findByRole('alert');
            expect(alert).toHaveTextContent(
                'Cannot delete an event with active confirmed bookings.'
            );
            expect(
                within(screen.getByRole('table')).getByText('Protected Event')
            ).toBeInTheDocument();
        });
    });

    describe('Add Seats Flow (+50 Preset & Custom Positive Count)', () => {
        it('adds +50 seats via preset, supports custom seat count, validates non-positive inputs, and updates seats immediately', async () => {
            const user = userEvent.setup();
            const eventItem = buildEvent({
                id: 'evt-seats-1',
                name: 'Stadium Finals',
                code: 'FIN-01',
                seatsAvailable: 40,
            });

            fetchSpy.mockResolvedValueOnce(createJsonResponse([eventItem]));

            render(<AdminPage token="admin-jwt" />);
            await screen.findByText('Stadium Finals');

            await user.click(screen.getByRole('button', { name: /\+50 seats/i }));

            const dialog = screen.getByRole('dialog', {
                name: /add seats — stadium finals/i,
            });
            const seatsInput = within(dialog).getByLabelText(/seats to add/i);
            expect(seatsInput).toHaveValue(50);

            await user.clear(seatsInput);
            await user.type(seatsInput, '0');
            const modalForm = dialog.querySelector('form')!;
            fireEvent.submit(modalForm);
            expect(await within(dialog).findByRole('alert')).toHaveTextContent(
                /positive whole number of seats/i
            );
            expect(fetchSpy).toHaveBeenCalledTimes(1);

            await user.click(
                within(dialog).getByRole('button', { name: /\+50 seats preset/i })
            );
            expect(seatsInput).toHaveValue(50);

            fetchSpy.mockResolvedValueOnce(
                createJsonResponse({ seatsAvailable: 90 }, 200)
            );

            await user.click(
                within(dialog).getByRole('button', { name: /^add seats$/i })
            );

            await waitFor(() => {
                expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            });

            expect(fetchSpy).toHaveBeenLastCalledWith(
                '/api/events/evt-seats-1/add-seats',
                expect.objectContaining({
                    method: 'POST',
                    headers: expect.objectContaining({
                        'Content-Type': 'application/json',
                        Authorization: 'Bearer admin-jwt',
                    }),
                    body: JSON.stringify({
                        seats: 50,
                        additionalSeats: 50,
                    }),
                })
            );

            expect(screen.getByText('90')).toBeInTheDocument();
            expect(screen.getByRole('status')).toHaveTextContent(
                /added 50 seats to "Stadium Finals" \(90 available\)/i
            );
        });

        it('renders non-leaking error alert when adding seats fails due to network error', async () => {
            const user = userEvent.setup();
            const eventItem = buildEvent({
                id: 'evt-seats-err',
                name: 'Arena Show',
                seatsAvailable: 10,
            });

            fetchSpy.mockResolvedValueOnce(createJsonResponse([eventItem]));

            render(<AdminPage token="admin-jwt" />);
            await screen.findByText('Arena Show');

            await user.click(screen.getByRole('button', { name: /\+50 seats/i }));

            fetchSpy.mockRejectedValueOnce(new Error('Socket hang up'));

            await user.click(
                within(screen.getByRole('dialog')).getByRole('button', {
                    name: /^add seats$/i,
                })
            );

            const alert = await screen.findByRole('alert');
            expect(alert).toHaveTextContent(
                /unable to add seats due to a network error/i
            );
            expect(alert.textContent).not.toContain('Socket hang up');
        });
    });
});
