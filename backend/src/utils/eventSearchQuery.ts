export interface SearchEventsQuery {
  query?: unknown;
  name?: unknown;
  venue?: unknown;
  category?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  minPrice?: unknown;
  maxPrice?: unknown;
}

export interface ParsedSearchFilters {
  name: string | null;
  venue: string | null;
  category: string | null;
  startDateMs: number | null;
  endDateMs: number | null;
  minPrice: number | null;
  maxPrice: number | null;
}

const ISO_8601_WITH_OFFSET_OR_Z =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export function parseTextFilter(
  value: unknown,
  onInvalid: (message: string) => never
): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    onInvalid('Text filter must be a string');
  }
  const normalized = (value as string).trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}

export function parseIsoDateFilter(
  value: unknown,
  label: string,
  onInvalid: (message: string) => never
): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    onInvalid(`${label} must be a valid ISO-8601 timestamp`);
  }
  const trimmed = (value as string).trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (!ISO_8601_WITH_OFFSET_OR_Z.test(trimmed)) {
    onInvalid(`${label} must be a valid ISO-8601 timestamp`);
  }
  const parsedMs = Date.parse(trimmed);
  if (Number.isNaN(parsedMs)) {
    onInvalid(`${label} must be a valid ISO-8601 timestamp`);
  }
  return parsedMs;
}

export function parsePriceFilter(
  value: unknown,
  label: string,
  onInvalid: (message: string) => never
): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === 'boolean' || typeof value === 'object') {
    onInvalid(`${label} must be a valid non-negative number`);
  }
  const rawStr = typeof value === 'number' ? String(value) : String(value).trim();
  if (rawStr.length === 0) {
    return null;
  }
  const parsed = Number(rawStr);
  if (!Number.isFinite(parsed) || parsed < 0) {
    onInvalid(`${label} must be a finite non-negative number`);
  }
  return parsed;
}

export function parseSearchFilters(
  query: SearchEventsQuery,
  onInvalid: (message: string) => never
): ParsedSearchFilters {
  const sharedSearchText = parseTextFilter(query.query, onInvalid);
  const explicitName = parseTextFilter(query.name, onInvalid);
  const explicitVenue = parseTextFilter(query.venue, onInvalid);

  return {
    name: explicitName ?? sharedSearchText,
    venue: explicitVenue ?? sharedSearchText,
    category: parseTextFilter(query.category, onInvalid),
    startDateMs: parseIsoDateFilter(query.startDate, 'startDate', onInvalid),
    endDateMs: parseIsoDateFilter(query.endDate, 'endDate', onInvalid),
    minPrice: parsePriceFilter(query.minPrice, 'minPrice', onInvalid),
    maxPrice: parsePriceFilter(query.maxPrice, 'maxPrice', onInvalid),
  };
}