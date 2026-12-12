import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BookingRow } from './BookingRow';
import { daysFromNow, makeBooking, makeEvent } from '../test/fixtures';

describe('<BookingRow>', () => {
  it('shows tickets, total and a Cancel button for a confirmed upcoming booking', async () => {
    const onCancel = vi.fn();
    const booking = makeBooking();
    render(<BookingRow booking={booking} onCancel={onCancel} />);

    expect(screen.getByText('2 tickets')).toBeInTheDocument();
    expect(screen.getByText('₹2,400')).toBeInTheDocument();
    expect(screen.getByText('Confirmed')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /cancel booking/i }));
    expect(onCancel).toHaveBeenCalledWith(booking);
  });

  it('hides Cancel for a cancelled booking', () => {
    render(<BookingRow booking={makeBooking({ status: 'CANCELLED', cancelledAt: new Date().toISOString() })} onCancel={() => {}} />);
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
  });

  it('hides Cancel once the event has started', () => {
    render(<BookingRow booking={makeBooking({ event: makeEvent({ dateTime: daysFromNow(-1) }) })} onCancel={() => {}} />);
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
  });
});
