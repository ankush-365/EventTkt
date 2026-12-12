import type { Event } from '../types';
import { bookingBlockReason } from '../utils/eventStatus';
import { formatDateTime, formatDay, formatMonth, formatPrice } from '../utils/format';
import { CategoryBadge, categoryStyles } from './CategoryBadge';
import { Button } from './ui';

/** An event drawn as a ticket stub. The Book button is disabled when the event is sold out or has started. */
export function EventCard({ event, onBook }: { event: Event; onBook: (event: Event) => void }) {
  const blocked = bookingBlockReason(event);
  const lowStock = !blocked && event.seatsAvailable <= 20;

  return (
    <article className="group flex flex-col overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-xl">
      <div className={`flex items-start justify-between gap-3 bg-gradient-to-br p-5 text-white ${categoryStyles[event.category].band}`}>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/80">{event.code}</p>
          <h3 className="mt-1 font-display text-2xl leading-tight font-bold">{event.name}</h3>
        </div>
        <div className="shrink-0 rounded-2xl bg-white/20 px-3 py-2 text-center backdrop-blur" aria-hidden>
          <div className="font-display text-2xl leading-none font-extrabold">{formatDay(event.dateTime)}</div>
          <div className="text-[11px] font-bold tracking-wider">{formatMonth(event.dateTime)}</div>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-5 pb-4 text-sm">
        <div>
          <CategoryBadge category={event.category} />
        </div>
        <p className="text-stone-700">
          <span aria-hidden>📍 </span>
          {event.venue}
        </p>
        <p className="text-stone-500">
          <span aria-hidden>🕒 </span>
          <time dateTime={event.dateTime}>{formatDateTime(event.dateTime)}</time>
        </p>
      </div>

      <div className="perforation mx-0 flex items-center justify-between gap-3 px-5 py-4">
        <div>
          <p className="font-display text-xl font-bold">{formatPrice(event.price)}</p>
          <p className={`text-xs font-medium ${blocked === 'Sold out' ? 'text-red-600' : lowStock ? 'text-accent-dark' : 'text-stone-500'}`}>
            {event.seatsAvailable === 0 ? 'No seats left' : `${event.seatsAvailable} seats left`}
          </p>
        </div>
        <Button onClick={() => onBook(event)} disabled={blocked !== null} aria-label={`Book ${event.name}`}>
          {blocked ?? 'Book'}
        </Button>
      </div>
    </article>
  );
}
