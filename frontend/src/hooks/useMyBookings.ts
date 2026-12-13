import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookingsApiError,
  cancelBooking,
  fetchMyBookings,
} from '../api/bookingsApi';
import type { UserBooking } from '../types/booking';

export function useMyBookings(
  token?: string,
  onUnauthorized?: () => void
) {
  const [bookings, setBookings] = useState<UserBooking[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingCancelId, setPendingCancelId] = useState<string | null>(null);
  const inFlightCancelRef = useRef<string | null>(null);

  const loadBookings = useCallback(
    async (authToken?: string) => {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const items = await fetchMyBookings(authToken);
        setBookings(items);
      } catch (error) {
        if (error instanceof BookingsApiError && error.status === 401) {
          onUnauthorized?.();
        }

        setErrorMessage(
          error instanceof BookingsApiError
            ? error.message
            : 'Unable to load your bookings. Please try again.'
        );
      } finally {
        setIsLoading(false);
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
      await loadBookings(token);
    });

    return () => {
      active = false;
    };
  }, [token, loadBookings]);

  function clearError() {
    setErrorMessage(null);
  }

  async function cancelBookingById(booking: UserBooking): Promise<boolean> {
    if (inFlightCancelRef.current) {
      return false;
    }

    inFlightCancelRef.current = booking.id;
    setPendingCancelId(booking.id);
    setErrorMessage(null);

    try {
      const result = await cancelBooking(booking.id, token);
      const nextStatus =
        String(result.status ?? result.booking?.status ?? 'CANCELLED')
          .toUpperCase() === 'CONFIRMED'
          ? 'CONFIRMED'
          : 'CANCELLED';

      setBookings((prev) =>
        prev.map((item) =>
          item.id === booking.id ? { ...item, status: nextStatus } : item
        )
      );
      return true;
    } catch (error) {
      if (error instanceof BookingsApiError && error.status === 401) {
        onUnauthorized?.();
      }

      setErrorMessage(
        error instanceof BookingsApiError
          ? error.message
          : 'Unable to cancel this booking. Please try again.'
      );
      return false;
    } finally {
      inFlightCancelRef.current = null;
      setPendingCancelId(null);
    }
  }

  return {
    bookings,
    isLoading,
    errorMessage,
    pendingCancelId,
    clearError,
    cancelBookingById,
  };
}