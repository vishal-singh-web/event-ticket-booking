import { useCallback, useEffect, useRef, useState } from 'react';
import {
    addEventSeats,
    createEvent,
    deleteEventById,
    loadAdminEvents,
    updateEvent,
    type EventMutationInput,
} from '../api/adminEventsApi';
import { EventsApiError } from '../api/eventsApi';
import { AdminEventFormModal } from '../components/AdminEventFormModal';
import {
    AddSeatsModal,
    DeleteEventModal,
} from '../components/AdminActionModals';
import type { EventItem } from '../types/event';

export interface AdminPageProps {
    token?: string;
    onUnauthorized?: () => void;
}

type AdminModalState =
    | { type: 'create' }
    | { type: 'edit'; event: EventItem }
    | { type: 'seats'; event: EventItem }
    | { type: 'delete'; event: EventItem }
    | null;

function formatDateTime(isoString: string): string {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) {
        return isoString;
    }
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(date);
}

function formatPrice(price: unknown): string {
    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice)) {
        return 'Free';
    }
    if (numericPrice === 0) {
        return 'Free';
    }
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: numericPrice % 1 === 0 ? 0 : 2,
    }).format(numericPrice);
}

export function AdminPage({ token, onUnauthorized }: AdminPageProps) {
    const [events, setEvents] = useState<EventItem[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);
    const [activeModal, setActiveModal] = useState<AdminModalState>(null);
    const [isMutating, setIsMutating] = useState<boolean>(false);
    const mutationLockRef = useRef<boolean>(false);

    const refreshEvents = useCallback(
        async (authToken?: string, showSpinner = false) => {
            if (!authToken || !authToken.trim()) {
                setEvents([]);
                if (showSpinner) {
                    setIsLoading(false);
                }
                onUnauthorized?.();
                return;
            }

            if (showSpinner) {
                setIsLoading(true);
            }
            setErrorMessage(null);

            try {
                const list = await loadAdminEvents(authToken);
                setEvents(list);
            } catch (error) {
                if (error instanceof EventsApiError && error.status === 401) {
                    onUnauthorized?.();
                    return;
                }

                setErrorMessage(
                    error instanceof EventsApiError
                        ? error.message
                        : 'Unable to load events. Please try again.'
                );
            } finally {
                if (showSpinner) {
                    setIsLoading(false);
                }
            }
        },
        [onUnauthorized]
    );

    useEffect(() => {
        let active = true;

        Promise.resolve().then(async () => {
            if (!active) {
                return;
            }
            await refreshEvents(token, true);
        });

        return () => {
            active = false;
        };
    }, [token, refreshEvents]);

    async function runGuardedMutation(task: () => Promise<void>) {
        if (mutationLockRef.current) {
            return;
        }

        if (!token || !token.trim()) {
            onUnauthorized?.();
            return;
        }

        mutationLockRef.current = true;
        setIsMutating(true);
        setErrorMessage(null);
        setStatusMessage(null);

        try {
            await task();
        } catch (error) {
            if (error instanceof EventsApiError && error.status === 401) {
                onUnauthorized?.();
                return;
            }

            setErrorMessage(
                error instanceof EventsApiError
                    ? error.message
                    : 'Unable to complete admin action. Please try again.'
            );
        } finally {
            mutationLockRef.current = false;
            setIsMutating(false);
        }
    }

    async function handleCreateEvent(payload: EventMutationInput) {
        await runGuardedMutation(async () => {
            await createEvent(payload, token);
            await refreshEvents(token, false);
            setStatusMessage(`Created event "${payload.name}".`);
            setActiveModal(null);
        });
    }

    async function handleEditEvent(
        eventId: string,
        payload: EventMutationInput
    ) {
        await runGuardedMutation(async () => {
            await updateEvent(eventId, payload, token);
            await refreshEvents(token, false);
            setStatusMessage(`Updated event "${payload.name}".`);
            setActiveModal(null);
        });
    }

    async function handleAddSeats(event: EventItem, seatCount: number) {
        await runGuardedMutation(async () => {
            const response = await addEventSeats(event.id, seatCount, token);
            const nextSeats =
                typeof response.seatsAvailable === 'number'
                    ? response.seatsAvailable
                    : typeof response.remainingSeats === 'number'
                        ? response.remainingSeats
                        : typeof response.event?.seatsAvailable === 'number'
                            ? response.event.seatsAvailable
                            : event.seatsAvailable + seatCount;

            setEvents((prev) =>
                prev.map((item) =>
                    item.id === event.id ? { ...item, seatsAvailable: nextSeats } : item
                )
            );
            setStatusMessage(
                `Added ${seatCount} seats to "${event.name}" (${nextSeats} available).`
            );
            setActiveModal(null);
        });
    }

    async function handleDeleteEvent(event: EventItem) {
        await runGuardedMutation(async () => {
            await deleteEventById(event.id, token);
            setEvents((prev) => prev.filter((item) => item.id !== event.id));
            setStatusMessage(`Deleted event "${event.name}".`);
            setActiveModal(null);
        });
    }

    return (
        <div className="space-y-6">
            <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                        Admin Panel
                    </h1>
                    <p className="mt-1 text-sm text-slate-600">
                        Create, update, and remove events, and add seats safely.
                    </p>
                </div>

                <div className="flex items-center gap-2.5">
                    <button
                        type="button"
                        disabled={isLoading || isMutating}
                        onClick={() => void refreshEvents(token, true)}
                        className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        Refresh
                    </button>
                    <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => {
                            setErrorMessage(null);
                            setActiveModal({ type: 'create' });
                        }}
                        className="cursor-pointer rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        Create Event
                    </button>
                </div>
            </header>

            {errorMessage && (
                <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
                >
                    {errorMessage}
                </div>
            )}

            {statusMessage && (
                <div
                    role="status"
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
                >
                    {statusMessage}
                </div>
            )}

            {isLoading ? (
                <div
                    role="status"
                    className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm font-medium text-slate-600 shadow-2xs"
                >
                    Loading events...
                </div>
            ) : events.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
                    <p className="text-sm font-medium text-slate-700">
                        No events available
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                        Click Create Event to publish your first event.
                    </p>
                </div>
            ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                        <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                            <tr>
                                <th scope="col" className="px-4 py-3">
                                    Event
                                </th>
                                <th scope="col" className="px-4 py-3">
                                    Code
                                </th>
                                <th scope="col" className="px-4 py-3">
                                    Category &amp; Venue
                                </th>
                                <th scope="col" className="px-4 py-3">
                                    Date &amp; Time
                                </th>
                                <th scope="col" className="px-4 py-3">
                                    Price
                                </th>
                                <th scope="col" className="px-4 py-3">
                                    Seats Available
                                </th>
                                <th scope="col" className="px-4 py-3 text-right">
                                    Actions
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {events.map((eventItem) => {
                                const record = eventItem as EventItem & {
                                    eventCode?: string;
                                    ticketPrice?: number;
                                };
                                const displayCode = record.eventCode ?? record.code ?? '';
                                const displayPrice = record.ticketPrice ?? record.price ?? 0;

                                return (
                                    <tr key={eventItem.id} className="hover:bg-slate-50/60">
                                        <td className="px-4 py-3.5 font-semibold text-slate-900">
                                            {eventItem.name}
                                        </td>
                                        <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                                            {displayCode}
                                        </td>
                                        <td className="px-4 py-3.5 text-slate-600">
                                            <div className="font-medium text-slate-800">
                                                {eventItem.category}
                                            </div>
                                            <div className="text-xs text-slate-500">
                                                {eventItem.venue}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3.5 text-slate-700">
                                            {formatDateTime(eventItem.dateTime)}
                                        </td>
                                        <td className="px-4 py-3.5 font-medium text-slate-900">
                                            {formatPrice(displayPrice)}
                                        </td>
                                        <td className="px-4 py-3.5 font-semibold text-slate-900">
                                            {eventItem.seatsAvailable}
                                        </td>
                                        <td className="px-4 py-3.5 text-right">
                                            <div className="inline-flex flex-wrap justify-end gap-2">
                                                <button
                                                    type="button"
                                                    disabled={isMutating}
                                                    onClick={() => {
                                                        setErrorMessage(null);
                                                        setActiveModal({ type: 'seats', event: eventItem });
                                                    }}
                                                    className="cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    +50 Seats
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={isMutating}
                                                    onClick={() => {
                                                        setErrorMessage(null);
                                                        setActiveModal({ type: 'edit', event: eventItem });
                                                    }}
                                                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={isMutating}
                                                    onClick={() => {
                                                        setErrorMessage(null);
                                                        setActiveModal({ type: 'delete', event: eventItem });
                                                    }}
                                                    className="cursor-pointer rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    Delete
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {activeModal?.type === 'create' && (
                <AdminEventFormModal
                    key="create-event"
                    mode="create"
                    isSubmitting={isMutating}
                    onDismiss={() => setActiveModal(null)}
                    onSubmit={handleCreateEvent}
                />
            )}

            {activeModal?.type === 'edit' && (
                <AdminEventFormModal
                    key={`edit-event-${activeModal.event.id}`}
                    mode="edit"
                    initialEvent={activeModal.event}
                    isSubmitting={isMutating}
                    onDismiss={() => setActiveModal(null)}
                    onSubmit={(payload) => handleEditEvent(activeModal.event.id, payload)}
                />
            )}

            {activeModal?.type === 'seats' && (
                <AddSeatsModal
                    key={`add-seats-${activeModal.event.id}`}
                    event={activeModal.event}
                    isSubmitting={isMutating}
                    onDismiss={() => setActiveModal(null)}
                    onConfirmAddSeats={handleAddSeats}
                />
            )}

            {activeModal?.type === 'delete' && (
                <DeleteEventModal
                    event={activeModal.event}
                    isSubmitting={isMutating}
                    onDismiss={() => setActiveModal(null)}
                    onConfirmDelete={handleDeleteEvent}
                />
            )}
        </div>
    );
}
