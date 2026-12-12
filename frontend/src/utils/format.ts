import type { Category } from '../types';

const wholeRupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const withPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });

/** ₹1,200 for whole amounts, ₹499.90 otherwise, "Free" for zero. */
export const formatPrice = (amount: number) => {
  if (amount === 0) return 'Free';
  return Number.isInteger(amount) ? wholeRupees.format(amount) : withPaise.format(amount);
};

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export const formatDay = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: '2-digit' });
export const formatMonth = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { month: 'short' }).toUpperCase();

export const categoryLabel = (category: Category) => category.charAt(0) + category.slice(1).toLowerCase();

/** ISO string → value for <input type="datetime-local"> (local time, "YYYY-MM-DDTHH:mm"). */
export function toDateTimeLocal(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
