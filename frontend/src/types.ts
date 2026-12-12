/** Shapes returned by the backend API. */

export type Role = 'USER' | 'ADMIN';
export type Category = 'CONCERT' | 'CONFERENCE' | 'SPORTS' | 'THEATRE';
export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

export const CATEGORIES: Category[] = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE'];

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface Event {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: Category;
  dateTime: string;
  price: number;
  seatsAvailable: number;
}

export interface Booking {
  id: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
  event: Event;
}

export interface EventInput {
  code: string;
  name: string;
  venue: string;
  category: Category;
  dateTime: string;
  price: number;
  seatsAvailable: number;
}

export interface SearchFilters {
  name?: string;
  venue?: string;
  category?: Category | '';
  dateFrom?: string;
  dateTo?: string;
  minPrice?: string;
  maxPrice?: string;
}
