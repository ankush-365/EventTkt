import { formatPrice, toDateTimeLocal } from './format';

describe('formatPrice', () => {
  it.each([
    [0, 'Free'],
    [1200, '₹1,200'],
    [499.9, '₹499.90'],
    [1499.97, '₹1,499.97'],
    [150000, '₹1,50,000'],
  ])('formats %p as %p', (amount, expected) => {
    expect(formatPrice(amount)).toBe(expected);
  });
});

describe('toDateTimeLocal', () => {
  it('round-trips with the datetime-local input format', () => {
    const local = toDateTimeLocal(new Date(2030, 0, 5, 9, 7).toISOString());
    expect(local).toBe('2030-01-05T09:07');
  });
});
