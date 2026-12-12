import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { makeBooking, makeEvent, mockFetch } from '../test/fixtures';

afterEach(() => vi.unstubAllGlobals());

const renderAt = (path: string, role: 'USER' | 'ADMIN' | null = 'USER') => {
  if (role) {
    localStorage.setItem('token', 'fake-jwt');
    localStorage.setItem('user', JSON.stringify({ id: 'u1', name: 'Asha Rao', email: 'a@x.com', role }));
  }
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
};

describe('Register page', () => {
  it('creates an account and signs the user in', async () => {
    const fetchMock = mockFetch(
      { status: 201, body: { token: 'jwt-new', user: { id: 'u2', name: 'Dev Patel', email: 'dev@x.com', role: 'USER' } } },
      { body: [] },
    );
    renderAt('/register', null);

    await userEvent.type(screen.getByLabelText('Full name'), 'Dev Patel');
    await userEvent.type(screen.getByLabelText('Email'), 'dev@x.com');
    await userEvent.type(screen.getByLabelText(/^Password/), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('No upcoming events yet')).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/register');
    expect(localStorage.getItem('token')).toBe('jwt-new');
  });

  it('shows "email already exists" errors from the API', async () => {
    mockFetch({ status: 409, body: { error: 'An account with this email already exists' } });
    renderAt('/register', null);
    await userEvent.type(screen.getByLabelText('Full name'), 'Dev');
    await userEvent.type(screen.getByLabelText('Email'), 'dev@x.com');
    await userEvent.type(screen.getByLabelText(/^Password/), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already exists');
  });
});

describe('My Bookings page', () => {
  it('shows an empty state with a link to browse events', async () => {
    mockFetch({ body: [] });
    renderAt('/bookings');
    expect(await screen.findByText('No bookings yet')).toBeInTheDocument();
  });

  it('cancels a booking after confirmation and refreshes the list', async () => {
    const booking = makeBooking();
    const fetchMock = mockFetch(
      { body: [booking] },
      { body: { ...booking, status: 'CANCELLED' } },
      { body: [{ ...booking, status: 'CANCELLED', cancelledAt: new Date().toISOString() }] },
    );
    renderAt('/bookings');

    await userEvent.click(await screen.findByRole('button', { name: /cancel booking for jazz/i }));
    const dialog = screen.getByRole('dialog', { name: 'Cancel this booking?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Yes, cancel' }));

    expect(await screen.findByText('Booking cancelled. Your seats were released.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/bookings/bk-1/cancel', expect.objectContaining({ method: 'POST' }));
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument();
  });
});

describe('Admin page', () => {
  it('creates an event and shows server validation errors such as a duplicate code', async () => {
    const fetchMock = mockFetch(
      { body: [] },
      { status: 409, body: { error: "Event code 'JAZZ-1' already exists" } },
      { status: 201, body: makeEvent({ code: 'JAZZ-2' }) },
      { body: [makeEvent({ code: 'JAZZ-2' })] },
    );
    renderAt('/admin', 'ADMIN');

    await userEvent.click(await screen.findByRole('button', { name: '+ New event' }));
    const dialog = screen.getByRole('dialog', { name: 'New event' });
    const q = within(dialog);
    await userEvent.type(q.getByLabelText(/Event code/), 'jazz-1');
    await userEvent.type(q.getByLabelText('Name'), 'Jazz Night');
    await userEvent.type(q.getByLabelText('Venue'), 'Blue Note');
    await userEvent.selectOptions(q.getByLabelText('Category'), 'CONCERT');
    await userEvent.type(q.getByLabelText('Date & time'), '2030-05-01T19:30');
    await userEvent.type(q.getByLabelText(/Ticket price/), '499.5');
    await userEvent.type(q.getByLabelText('Seats available'), '100');
    await userEvent.click(q.getByRole('button', { name: 'Create event' }));

    expect(await q.findByRole('alert')).toHaveTextContent("Event code 'JAZZ-1' already exists");

    await userEvent.clear(q.getByLabelText(/Event code/));
    await userEvent.type(q.getByLabelText(/Event code/), 'jazz-2');
    await userEvent.click(q.getByRole('button', { name: 'Create event' }));

    expect(await screen.findByText('Event created')).toBeInTheDocument();
    const body = JSON.parse(fetchMock.mock.calls[2][1].body);
    expect(body).toMatchObject({ code: 'jazz-2', name: 'Jazz Night', category: 'CONCERT', price: 499.5, seatsAvailable: 100 });
    expect(new Date(body.dateTime).toISOString()).toBe(body.dateTime);
  });

  it('adds seats to an event', async () => {
    const event = makeEvent({ seatsAvailable: 10 });
    const fetchMock = mockFetch({ body: [event] }, { body: { ...event, seatsAvailable: 60 } }, { body: [{ ...event, seatsAvailable: 60 }] });
    renderAt('/admin', 'ADMIN');

    await userEvent.click(await screen.findByRole('button', { name: '+ Seats' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Add seats' }));

    expect(await screen.findByText('Added 50 seats')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/events/evt-1/add-seats', expect.objectContaining({ body: JSON.stringify({ seats: 50 }) }));
  });

  it('edits an event with the form pre-filled', async () => {
    const event = makeEvent();
    const fetchMock = mockFetch({ body: [event] }, { body: { ...event, name: 'Jazz Night II' } }, { body: [{ ...event, name: 'Jazz Night II' }] });
    renderAt('/admin', 'ADMIN');

    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const q = within(screen.getByRole('dialog', { name: 'Edit event' }));
    expect(q.getByLabelText(/Event code/)).toHaveValue('CON-JAZZ');
    await userEvent.clear(q.getByLabelText('Name'));
    await userEvent.type(q.getByLabelText('Name'), 'Jazz Night II');
    await userEvent.click(q.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Event updated')).toBeInTheDocument();
    expect(fetchMock.mock.calls[1][0]).toBe('/api/events/evt-1');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).name).toBe('Jazz Night II');
  });

  it('deletes an event after confirmation', async () => {
    const fetchMock = mockFetch({ body: [makeEvent()] }, { status: 204 }, { body: [] });
    renderAt('/admin', 'ADMIN');

    await userEvent.click(await screen.findByRole('button', { name: 'Delete Jazz by the Bay' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete event' }));

    expect(await screen.findByText('Event deleted')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/events/evt-1', expect.objectContaining({ method: 'DELETE' }));
    expect(await screen.findByText('No upcoming events')).toBeInTheDocument();
  });
});

describe('Events page booking flow', () => {
  it('books from a card and refreshes seats', async () => {
    const event = makeEvent({ seatsAvailable: 5 });
    mockFetch({ body: [event] }, { status: 201, body: makeBooking() }, { body: [{ ...event, seatsAvailable: 4 }] });
    renderAt('/');

    await userEvent.click(await screen.findByRole('button', { name: 'Book Jazz by the Bay' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm 1 ticket' }));

    expect(await screen.findByText('4 seats left')).toBeInTheDocument();
    expect(screen.getByText(/Booked!/)).toBeInTheDocument();
  });

  it('shows a friendly message when the backend is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    renderAt('/');
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
  });
});
