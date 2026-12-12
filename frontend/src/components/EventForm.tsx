import { useState, type FormEvent } from 'react';
import { CATEGORIES, type Category, type Event, type EventInput } from '../types';
import { categoryLabel, toDateTimeLocal } from '../utils/format';
import { Button, ErrorAlert, Field, Input, Select } from './ui';

interface FormState {
  code: string;
  name: string;
  venue: string;
  category: Category;
  dateTime: string;
  price: string;
  seatsAvailable: string;
}

const fromEvent = (e?: Event): FormState => ({
  code: e?.code ?? '',
  name: e?.name ?? '',
  venue: e?.venue ?? '',
  category: e?.category ?? 'CONCERT',
  dateTime: e ? toDateTimeLocal(e.dateTime) : '',
  price: e ? String(e.price) : '',
  seatsAvailable: e ? String(e.seatsAvailable) : '',
});

/** Create / edit form for admins. Server-side validation errors (e.g. duplicate code) are shown inline. */
export function EventForm({ event, onSubmit, submitLabel }: { event?: Event; onSubmit: (input: EventInput) => Promise<void>; submitLabel: string }) {
  const [form, setForm] = useState<FormState>(() => fromEvent(event));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const set = (key: keyof FormState) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({
        code: form.code,
        name: form.name,
        venue: form.venue,
        category: form.category,
        dateTime: new Date(form.dateTime).toISOString(),
        price: Number(form.price),
        seatsAvailable: Number(form.seatsAvailable),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the event');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Event code" hint="Unique, e.g. CON-JAZZ-24">
          <Input required value={form.code} onChange={set('code')} />
        </Field>
        <Field label="Category">
          <Select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as Category }))}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Name">
        <Input required value={form.name} onChange={set('name')} />
      </Field>
      <Field label="Venue">
        <Input required value={form.venue} onChange={set('venue')} />
      </Field>
      <Field label="Date & time">
        <Input required type="datetime-local" value={form.dateTime} onChange={set('dateTime')} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Ticket price (₹)">
          <Input required type="number" min={0} step="0.01" value={form.price} onChange={set('price')} />
        </Field>
        <Field label="Seats available">
          <Input required type="number" min={0} step={1} value={form.seatsAvailable} onChange={set('seatsAvailable')} />
        </Field>
      </div>
      <ErrorAlert message={error} />
      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? 'Saving…' : submitLabel}
      </Button>
    </form>
  );
}
