import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { BookingRow } from '../components/BookingRow';
import { Button, EmptyState, ErrorAlert, Modal, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import type { Booking } from '../types';
import { formatPrice } from '../utils/format';

export function MyBookingsPage() {
  const toast = useToast();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toCancel, setToCancel] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    try {
      setBookings(await api.myBookings());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load bookings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const confirmCancel = async () => {
    if (!toCancel) return;
    setCancelling(true);
    try {
      await api.cancelBooking(toCancel.id);
      toast('success', 'Booking cancelled. Your seats were released.');
      await load();
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not cancel');
    } finally {
      setCancelling(false);
      setToCancel(null);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-6 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">My bookings</h1>

      {loading ? (
        <Spinner label="Loading bookings…" />
      ) : error ? (
        <ErrorAlert message={error} />
      ) : bookings.length === 0 ? (
        <EmptyState title="No bookings yet">
          <Link to="/" className="font-semibold text-accent-dark hover:underline">
            Browse upcoming events →
          </Link>
        </EmptyState>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => (
            <BookingRow key={b.id} booking={b} onCancel={setToCancel} />
          ))}
        </div>
      )}

      {toCancel && (
        <Modal title="Cancel this booking?" onClose={() => setToCancel(null)}>
          <p className="text-sm text-stone-600">
            {toCancel.tickets} ticket{toCancel.tickets > 1 ? 's' : ''} for <strong>{toCancel.event.name}</strong> ({formatPrice(toCancel.totalPrice)}). This
            can't be undone.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setToCancel(null)}>
              Keep booking
            </Button>
            <Button variant="danger" onClick={confirmCancel} disabled={cancelling}>
              {cancelling ? 'Cancelling…' : 'Yes, cancel'}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
