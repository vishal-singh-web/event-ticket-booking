import type { ChangeEvent } from 'react';
import {
  DEFAULT_EVENT_FILTERS,
  type EventCategoryOption,
  type EventFilters,
} from '../types/eventFilter';

export interface EventFilterBarProps {
  filters: EventFilters;
  onChange: (nextFilters: EventFilters) => void;
  onApply?: () => void;
  onReset?: () => void;
  disabled?: boolean;
}

const CATEGORIES: Array<{ label: string; value: EventCategoryOption }> = [
  { label: 'All Categories', value: '' },
  { label: 'Concert', value: 'Concert' },
  { label: 'Conference', value: 'Conference' },
  { label: 'Sports', value: 'Sports' },
  { label: 'Theatre', value: 'Theatre' },
];

const FIELD_CLASSES =
  'block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 shadow-xs transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500';

function sanitizeNonNegativePriceInput(rawValue: string): string {
  if (rawValue === '') {
    return '';
  }

  const parsed = Number(rawValue);
  if (Number.isNaN(parsed) || parsed < 0) {
    return '';
  }

  return rawValue;
}

export function EventFilterBar({
  filters,
  onChange,
  onApply,
  onReset,
  disabled = false,
}: EventFilterBarProps) {
  function handleSearchChange(event: ChangeEvent<HTMLInputElement>) {
    onChange({
      ...filters,
      search: event.target.value,
    });
  }

  function handleCategoryChange(event: ChangeEvent<HTMLSelectElement>) {
    onChange({
      ...filters,
      category: event.target.value as EventCategoryOption,
    });
  }

  function handleFromDateChange(event: ChangeEvent<HTMLInputElement>) {
    onChange({
      ...filters,
      fromDate: event.target.value,
    });
  }

  function handleToDateChange(event: ChangeEvent<HTMLInputElement>) {
    onChange({
      ...filters,
      toDate: event.target.value,
    });
  }

  function handleMinPriceChange(event: ChangeEvent<HTMLInputElement>) {
    onChange({
      ...filters,
      minPrice: sanitizeNonNegativePriceInput(event.target.value),
    });
  }

  function handleMaxPriceChange(event: ChangeEvent<HTMLInputElement>) {
    onChange({
      ...filters,
      maxPrice: sanitizeNonNegativePriceInput(event.target.value),
    });
  }

  function handleApplyClick() {
    onApply?.();
  }

  function handleResetClick() {
    const resetState: EventFilters = { ...DEFAULT_EVENT_FILTERS };
    onChange(resetState);
    onReset?.();
  }

  return (
    <section
      aria-label="Event Filters"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
        <div className="sm:col-span-2 lg:col-span-4">
          <label
            htmlFor="filter-search"
            className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
          >
            Search
          </label>
          <input
            id="filter-search"
            name="search"
            type="search"
            placeholder="Search by event name or venue"
            value={filters.search}
            onChange={handleSearchChange}
            disabled={disabled}
            className={FIELD_CLASSES}
          />
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="filter-category"
            className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
          >
            Category
          </label>
          <select
            id="filter-category"
            name="category"
            value={filters.category}
            onChange={handleCategoryChange}
            disabled={disabled}
            className={FIELD_CLASSES}
          >
            {CATEGORIES.map((item) => (
              <option key={item.label} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="filter-from-date"
            className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
          >
            From
          </label>
          <input
            id="filter-from-date"
            name="fromDate"
            type="date"
            value={filters.fromDate}
            onChange={handleFromDateChange}
            disabled={disabled}
            className={FIELD_CLASSES}
          />
        </div>

        <div className="lg:col-span-2">
          <label
            htmlFor="filter-to-date"
            className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
          >
            To
          </label>
          <input
            id="filter-to-date"
            name="toDate"
            type="date"
            value={filters.toDate}
            onChange={handleToDateChange}
            disabled={disabled}
            className={FIELD_CLASSES}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-2">
          <div>
            <label
              htmlFor="filter-min-price"
              className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
            >
              Min
            </label>
            <input
              id="filter-min-price"
              name="minPrice"
              type="number"
              min={0}
              step="any"
              placeholder="0"
              value={filters.minPrice}
              onChange={handleMinPriceChange}
              disabled={disabled}
              className={FIELD_CLASSES}
            />
          </div>

          <div>
            <label
              htmlFor="filter-max-price"
              className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-700 uppercase"
            >
              Max
            </label>
            <input
              id="filter-max-price"
              name="maxPrice"
              type="number"
              min={0}
              step="any"
              placeholder="Any"
              value={filters.maxPrice}
              onChange={handleMaxPriceChange}
              disabled={disabled}
              className={FIELD_CLASSES}
            />
          </div>
        </div>
      </div>

      <div className="mt-4 flex justify-end gap-2.5 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={handleResetClick}
          disabled={disabled}
          className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        >
          Reset Filters
        </button>

        <button
          type="button"
          onClick={handleApplyClick}
          disabled={disabled}
          className="cursor-pointer rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        >
          Apply Filters
        </button>
      </div>
    </section>
  );
}