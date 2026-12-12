import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { BookingModal } from '../components/BookingModal';
import { EventCard } from '../components/EventCard';
import { SearchFilters } from '../components/SearchFilters';
import { EmptyState, ErrorAlert, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Event, SearchFilters as Filters } from '../types';

const hasFilters = (f: Filters) => Object.values(f).some((v) => v !== undefined && v !== '');

/** Dashboard: all upcoming events, with search and filters, and booking. */
export function EventsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [events, setEvents] = useState<Event[]>([]);
  const [filters, setFilters] = useState<Filters>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Event | null>(null);

  const load = useCallback(async (f: Filters) => {
    setLoading(true);
    setError(null);
    try {
      setEvents(hasFilters(f) ? await api.searchEvents(f) : await api.listEvents());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load events');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(filters);
  }, [filters, load]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6">
        <p className="text-sm font-semibold text-accent-dark">Hello {user?.name.split(' ')[0]} 👋</p>
        <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Upcoming events</h1>
      </header>

      <SearchFilters onSearch={setFilters} />

      <section className="mt-8" aria-live="polite">
        {loading ? (
          <Spinner label="Loading events…" />
        ) : error ? (
          <ErrorAlert message={error} />
        ) : events.length === 0 ? (
          <EmptyState title={hasFilters(filters) ? 'No events match your search' : 'No upcoming events yet'}>
            {hasFilters(filters) ? 'Try widening the filters.' : 'Check back soon.'}
          </EmptyState>
        ) : (
          <>
            <p className="mb-4 text-sm text-stone-500">
              {events.length} event{events.length === 1 ? '' : 's'}
            </p>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {events.map((event) => (
                <EventCard key={event.id} event={event} onBook={setBooking} />
              ))}
            </div>
          </>
        )}
      </section>

      {booking && (
        <BookingModal
          event={booking}
          onClose={() => setBooking(null)}
          onBooked={() => {
            toast('success', `Booked! See it under My Bookings.`);
            setBooking(null);
            load(filters);
          }}
        />
      )}
    </div>
  );
}
