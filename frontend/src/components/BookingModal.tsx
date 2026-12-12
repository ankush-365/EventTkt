import { useState } from 'react';
import { ApiError, api } from '../api/client';
import type { Event } from '../types';
import { formatDateTime, formatPrice } from '../utils/format';
import { Button, ErrorAlert, Modal } from './ui';

const MAX_PER_BOOKING = 10;

/** Lets the user choose how many tickets to book (1 to the seats available, max 10) and confirms the booking. */
export function BookingModal({ event, onClose, onBooked }: { event: Event; onClose: () => void; onBooked: () => void }) {
  const max = Math.max(1, Math.min(event.seatsAvailable, MAX_PER_BOOKING));
  const [tickets, setTickets] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const confirm = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await api.bookEvent(event.id, tickets);
      onBooked();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Booking failed');
      setSubmitting(false);
    }
  };

  const step = (delta: number) => setTickets((t) => Math.min(max, Math.max(1, t + delta)));

  return (
    <Modal title="Book tickets" onClose={onClose}>
      <div className="mb-5 rounded-2xl bg-white p-4 ring-1 ring-black/5">
        <p className="font-display text-lg font-bold">{event.name}</p>
        <p className="text-sm text-stone-500">
          {event.venue} · {formatDateTime(event.dateTime)}
        </p>
      </div>

      <div className="mb-5 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold">Tickets</p>
          <p className="text-xs text-stone-500">
            {event.seatsAvailable} available · {formatPrice(event.price)} each
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-2xl bg-white p-1 ring-1 ring-black/10">
          <button className="h-9 w-9 rounded-xl text-lg font-bold hover:bg-black/5 disabled:opacity-30" onClick={() => step(-1)} disabled={tickets <= 1} aria-label="Fewer tickets">
            −
          </button>
          <input
            type="number"
            aria-label="Number of tickets"
            className="w-12 border-0 bg-transparent text-center font-display text-lg font-bold focus:outline-none"
            min={1}
            max={max}
            value={tickets}
            onChange={(e) => {
              const n = Math.floor(Number(e.target.value));
              if (Number.isFinite(n)) setTickets(Math.min(max, Math.max(1, n)));
            }}
          />
          <button className="h-9 w-9 rounded-xl text-lg font-bold hover:bg-black/5 disabled:opacity-30" onClick={() => step(1)} disabled={tickets >= max} aria-label="More tickets">
            +
          </button>
        </div>
      </div>

      <div className="perforation -mx-6 mb-5 flex items-center justify-between px-6 pt-5">
        <span className="text-sm text-stone-500">Total</span>
        <span className="font-display text-2xl font-extrabold" data-testid="booking-total">
          {formatPrice(event.price * tickets)}
        </span>
      </div>

      <div className="space-y-3">
        <ErrorAlert message={error} />
        <Button className="w-full" onClick={confirm} disabled={submitting}>
          {submitting ? 'Booking…' : `Confirm ${tickets} ticket${tickets > 1 ? 's' : ''}`}
        </Button>
      </div>
    </Modal>
  );
}
