import type { Booking } from '../types';
import { canCancel, hasStarted } from '../utils/eventStatus';
import { formatDateTime, formatPrice } from '../utils/format';
import { CategoryBadge } from './CategoryBadge';
import { Button } from './ui';

/** One booking on the My Bookings page. "Cancel" appears only while the booking can still be cancelled. */
export function BookingRow({ booking, onCancel }: { booking: Booking; onCancel: (booking: Booking) => void }) {
  const { event } = booking;
  const cancelled = booking.status === 'CANCELLED';
  const statusLabel = cancelled ? 'Cancelled' : hasStarted(event) ? 'Attended' : 'Confirmed';
  const statusClass = cancelled ? 'bg-stone-200 text-stone-600' : hasStarted(event) ? 'bg-sky-100 text-sky-800' : 'bg-emerald-100 text-emerald-800';

  return (
    <article className={`flex flex-col gap-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5 sm:flex-row sm:items-center ${cancelled ? 'opacity-70' : ''}`}>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <CategoryBadge category={event.category} />
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusClass}`}>{statusLabel}</span>
        </div>
        <h3 className={`font-display text-xl font-bold ${cancelled ? 'line-through decoration-2' : ''}`}>{event.name}</h3>
        <p className="text-sm text-stone-500">
          {event.venue} · {formatDateTime(event.dateTime)}
        </p>
        <p className="mt-1 text-xs text-stone-400">
          Booked {formatDateTime(booking.bookedAt)}
          {booking.cancelledAt && ` · Cancelled ${formatDateTime(booking.cancelledAt)}`}
        </p>
      </div>
      <div className="flex items-center justify-between gap-6 border-t border-dashed border-black/10 pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
        <div className="text-right">
          <p className="font-display text-2xl font-extrabold">{formatPrice(booking.totalPrice)}</p>
          <p className="text-xs text-stone-500">
            {booking.tickets} ticket{booking.tickets > 1 ? 's' : ''}
          </p>
        </div>
        {canCancel(booking) && (
          <Button variant="secondary" onClick={() => onCancel(booking)} aria-label={`Cancel booking for ${event.name}`}>
            Cancel
          </Button>
        )}
      </div>
    </article>
  );
}
