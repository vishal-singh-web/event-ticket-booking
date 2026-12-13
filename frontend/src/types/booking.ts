export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

export interface BookingEventSummary {
  id?: string;
  name: string;
  venue: string;
  dateTime: string;
  price?: number;
}

export interface UserBooking {
  id: string;
  eventId?: string;
  event: BookingEventSummary;
  tickets: number;
  totalPrice: number;
  bookedAt: string;
  status: BookingStatus | string;
}

export interface CancelBookingResponse {
  booking?: Partial<UserBooking>;
  remainingSeats?: number;
  status?: BookingStatus | string;
}