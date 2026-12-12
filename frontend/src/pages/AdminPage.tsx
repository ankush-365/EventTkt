import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { CategoryBadge } from '../components/CategoryBadge';
import { EventForm } from '../components/EventForm';
import { Button, EmptyState, ErrorAlert, Field, Input, Modal, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import type { Event } from '../types';
import { formatDateTime, formatPrice } from '../utils/format';

type Dialog = { kind: 'create' } | { kind: 'edit'; event: Event } | { kind: 'seats'; event: Event } | { kind: 'delete'; event: Event } | null;

/** Admin console: add, update and delete events, and add seats. */
export function AdminPage() {
  const toast = useToast();
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);

  const load = useCallback(async () => {
    try {
      setEvents(await api.listEvents());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load events');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const done = async (message: string) => {
    toast('success', message);
    setDialog(null);
    await load();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-accent-dark">Admin</p>
          <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">Manage events</h1>
        </div>
        <Button onClick={() => setDialog({ kind: 'create' })}>+ New event</Button>
      </div>

      {loading ? (
        <Spinner />
      ) : error ? (
        <ErrorAlert message={error} />
      ) : events.length === 0 ? (
        <EmptyState title="No upcoming events">Create the first one with “New event”.</EmptyState>
      ) : (
        <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5">
          <ul className="divide-y divide-black/5">
            {events.map((event) => (
              <li key={event.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:gap-6 md:px-6">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-stone-100 px-2 py-0.5 font-mono text-xs font-semibold">{event.code}</span>
                    <CategoryBadge category={event.category} />
                  </div>
                  <p className="mt-1 font-display text-lg font-bold">{event.name}</p>
                  <p className="text-sm text-stone-500">
                    {event.venue} · {formatDateTime(event.dateTime)}
                  </p>
                </div>
                <div className="flex gap-6 text-sm">
                  <div>
                    <p className="text-xs text-stone-500">Price</p>
                    <p className="font-semibold">{formatPrice(event.price)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-stone-500">Seats</p>
                    <p className={`font-semibold ${event.seatsAvailable === 0 ? 'text-red-600' : ''}`}>{event.seatsAvailable}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => setDialog({ kind: 'seats', event })}>
                    + Seats
                  </Button>
                  <Button variant="secondary" onClick={() => setDialog({ kind: 'edit', event })}>
                    Edit
                  </Button>
                  <Button variant="ghost" className="text-red-600" onClick={() => setDialog({ kind: 'delete', event })} aria-label={`Delete ${event.name}`}>
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {dialog?.kind === 'create' && (
        <Modal title="New event" onClose={() => setDialog(null)}>
          <EventForm
            submitLabel="Create event"
            onSubmit={async (input) => {
              await api.createEvent(input);
              await done('Event created');
            }}
          />
        </Modal>
      )}

      {dialog?.kind === 'edit' && (
        <Modal title="Edit event" onClose={() => setDialog(null)}>
          <EventForm
            event={dialog.event}
            submitLabel="Save changes"
            onSubmit={async (input) => {
              await api.updateEvent(dialog.event.id, input);
              await done('Event updated');
            }}
          />
        </Modal>
      )}

      {dialog?.kind === 'seats' && (
        <AddSeatsDialog event={dialog.event} onClose={() => setDialog(null)} onDone={(n) => done(`Added ${n} seats`)} />
      )}

      {dialog?.kind === 'delete' && (
        <Modal title="Delete event?" onClose={() => setDialog(null)}>
          <p className="text-sm text-stone-600">
            <strong>{dialog.event.name}</strong> and all of its bookings will be permanently deleted.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                try {
                  await api.deleteEvent(dialog.event.id);
                  await done('Event deleted');
                } catch (err) {
                  toast('error', err instanceof Error ? err.message : 'Delete failed');
                }
              }}
            >
              Delete event
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function AddSeatsDialog({ event, onClose, onDone }: { event: Event; onClose: () => void; onDone: (seats: number) => void }) {
  const [seats, setSeats] = useState('50');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.addSeats(event.id, Number(seats));
      onDone(Number(seats));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add seats');
    }
  };

  return (
    <Modal title="Add seats" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-stone-600">
          <strong>{event.name}</strong> currently has {event.seatsAvailable} seats available.
        </p>
        <Field label="Seats to add">
          <Input type="number" min={1} step={1} required value={seats} onChange={(e) => setSeats(e.target.value)} />
        </Field>
        <ErrorAlert message={error} />
        <Button type="submit" className="w-full">
          Add seats
        </Button>
      </form>
    </Modal>
  );
}
