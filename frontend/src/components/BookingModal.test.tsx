import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BookingModal } from './BookingModal';
import { makeBooking, makeEvent, mockFetch } from '../test/fixtures';

afterEach(() => vi.unstubAllGlobals());

describe('<BookingModal>', () => {
  it('lets the user choose a ticket count and shows the running total', async () => {
    render(<BookingModal event={makeEvent({ price: 500, seatsAvailable: 3 })} onClose={() => {}} onBooked={() => {}} />);
    expect(screen.getByTestId('booking-total')).toHaveTextContent('₹500');

    await userEvent.click(screen.getByRole('button', { name: 'More tickets' }));
    expect(screen.getByLabelText('Number of tickets')).toHaveValue(2);
    expect(screen.getByTestId('booking-total')).toHaveTextContent('₹1,000');
  });

  it('never lets the count go below 1 or above the seats available', async () => {
    render(<BookingModal event={makeEvent({ seatsAvailable: 2 })} onClose={() => {}} onBooked={() => {}} />);
    expect(screen.getByRole('button', { name: 'Fewer tickets' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'More tickets' }));
    expect(screen.getByRole('button', { name: 'More tickets' })).toBeDisabled();
    expect(screen.getByLabelText('Number of tickets')).toHaveValue(2);
  });

  it('sends { tickets } to the API and reports success', async () => {
    const fetchMock = mockFetch({ status: 201, body: makeBooking() });
    const onBooked = vi.fn();
    render(<BookingModal event={makeEvent({ id: 'evt-9' })} onClose={() => {}} onBooked={onBooked} />);

    await userEvent.click(screen.getByRole('button', { name: 'More tickets' }));
    await userEvent.click(screen.getByRole('button', { name: /confirm 2 tickets/i }));

    expect(fetchMock).toHaveBeenCalledWith('/api/events/evt-9/book', expect.objectContaining({ method: 'POST', body: JSON.stringify({ tickets: 2 }) }));
    expect(onBooked).toHaveBeenCalled();
  });

  it('shows the API error message when booking fails', async () => {
    mockFetch({ status: 409, body: { error: 'Not enough seats: requested 2, but only 1 available' } });
    render(<BookingModal event={makeEvent()} onClose={() => {}} onBooked={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: /confirm/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not enough seats');
  });
});
