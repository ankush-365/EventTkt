import { useState, type FormEvent } from 'react';
import { CATEGORIES, type Category, type SearchFilters as Filters } from '../types';
import { categoryLabel } from '../utils/format';
import { Button, Field, Input, Select } from './ui';

const EMPTY: Filters = { name: '', venue: '', category: '', dateFrom: '', dateTo: '', minPrice: '', maxPrice: '' };

/** Search by name, venue, category, date range and price range. Calls onSearch with only the filled-in fields. */
export function SearchFilters({ onSearch }: { onSearch: (filters: Filters) => void }) {
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [expanded, setExpanded] = useState(false);
  const set = (key: keyof Filters) => (e: { target: { value: string } }) => setFilters((f) => ({ ...f, [key]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSearch({
      ...filters,
      // Date inputs give "YYYY-MM-DD"; search from the start of the first day to the end of the last day.
      dateFrom: filters.dateFrom ? new Date(`${filters.dateFrom}T00:00:00`).toISOString() : '',
      dateTo: filters.dateTo ? new Date(`${filters.dateTo}T23:59:59.999`).toISOString() : '',
    });
  };

  const reset = () => {
    setFilters(EMPTY);
    onSearch({});
  };

  return (
    <form onSubmit={submit} className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-5" role="search">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <Input placeholder="Search events by name…" aria-label="Event name" value={filters.name} onChange={set('name')} />
        </div>
        <div className="sm:w-48">
          <Select aria-label="Category" value={filters.category} onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value as Category | '' }))}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex gap-2">
          <Button type="submit" className="flex-1 sm:flex-none">
            Search
          </Button>
          <Button type="button" variant="secondary" onClick={() => setExpanded((x) => !x)} aria-expanded={expanded}>
            Filters {expanded ? '▴' : '▾'}
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-black/5 pt-4 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Venue">
            <Input placeholder="e.g. Stadium" value={filters.venue} onChange={set('venue')} />
          </Field>
          <Field label="From date">
            <Input type="date" value={filters.dateFrom} onChange={set('dateFrom')} />
          </Field>
          <Field label="To date">
            <Input type="date" value={filters.dateTo} onChange={set('dateTo')} />
          </Field>
          <Field label="Min price (₹)">
            <Input type="number" min={0} placeholder="0" value={filters.minPrice} onChange={set('minPrice')} />
          </Field>
          <Field label="Max price (₹)">
            <Input type="number" min={0} placeholder="Any" value={filters.maxPrice} onChange={set('maxPrice')} />
          </Field>
          <div className="sm:col-span-2 lg:col-span-5">
            <Button type="button" variant="ghost" onClick={reset}>
              Clear all filters
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
