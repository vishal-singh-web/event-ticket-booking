export type EventCategoryOption =
  | ''
  | 'Concert'
  | 'Conference'
  | 'Sports'
  | 'Theatre';

export interface EventFilters {
  search: string;
  category: EventCategoryOption;
  fromDate: string;
  toDate: string;
  minPrice: string;
  maxPrice: string;
}

export const DEFAULT_EVENT_FILTERS: EventFilters = {
  search: '',
  category: '',
  fromDate: '',
  toDate: '',
  minPrice: '',
  maxPrice: '',
};