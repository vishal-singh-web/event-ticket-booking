export interface EventItem {
  id: string;
  eventCode: string;
  code?:string
  name: string;
  category: string;
  venue: string;
  dateTime: string;
  ticketPrice: number;
  price?: number;
  seatsAvailable: number;
}
