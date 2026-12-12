import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EventCard } from './EventCard';
import { daysFromNow, makeEvent } from '../test/fixtures';

describe('<EventCard>', () => {
  it('shows the event details', () => {
    render(<EventCard event={makeEvent()} onBook={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Jazz by the Bay' })).toBeInTheDocument();
    expect(screen.getByText('CON-JAZZ')).toBeInTheDocument();
    expect(screen.getByText('NCPA, Mumbai')).toBeInTheDocument();
    expect(screen.getByText('80 seats left')).toBeInTheDocument();
    expect(screen.getByText('₹1,200')).toBeInTheDocument();
  });

  it('calls onBook with the event when Book is clicked', async () => {
    const onBook = vi.fn();
    const event = makeEvent();
    render(<EventCard event={event} onBook={onBook} />);
    await userEvent.click(screen.getByRole('button', { name: /book jazz/i }));
    expect(onBook).toHaveBeenCalledWith(event);
  });

  it('disables the Book button when the event is sold out', () => {
    render(<EventCard event={makeEvent({ seatsAvailable: 0 })} onBook={() => {}} />);
    const button = screen.getByRole('button', { name: /book jazz/i });
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('Sold out');
  });

  it('disables the Book button when the event has already started', () => {
    render(<EventCard event={makeEvent({ dateTime: daysFromNow(-0.01) })} onBook={() => {}} />);
    const button = screen.getByRole('button', { name: /book jazz/i });
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('Started');
  });

  it('shows "Free" for zero-priced events', () => {
    render(<EventCard event={makeEvent({ price: 0 })} onBook={() => {}} />);
    expect(screen.getByText('Free')).toBeInTheDocument();
  });
});
