import type { AuthResponse, Booking, Event, EventInput, SearchFilters } from '../types';

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api';
const TOKEN_KEY = 'token';

/** Error carrying the HTTP status and the API's { error } message. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

let unauthorizedHandler: (() => void) | null = null;

/** Lets the auth layer react to an expired or invalid session (any 401 on an authenticated call). */
export function onUnauthorized(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

async function request<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = localStorage.getItem(TOKEN_KEY);
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is the backend running?');
  }

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) unauthorizedHandler?.();
    throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

const toQuery = (filters: SearchFilters) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, value);
  }
  return params.toString();
};

export const api = {
  tokenKey: TOKEN_KEY,

  register: (body: { name: string; email: string; password: string }) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body }),
  login: (body: { email: string; password: string }) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body }),

  listEvents: () => request<Event[]>('/events'),
  searchEvents: (filters: SearchFilters) => request<Event[]>(`/events/search?${toQuery(filters)}`),
  createEvent: (body: EventInput) => request<Event>('/events', { method: 'POST', body }),
  updateEvent: (id: string, body: Partial<EventInput>) => request<Event>(`/events/${id}`, { method: 'PUT', body }),
  deleteEvent: (id: string) => request<void>(`/events/${id}`, { method: 'DELETE' }),
  addSeats: (id: string, seats: number) => request<Event>(`/events/${id}/add-seats`, { method: 'POST', body: { seats } }),

  bookEvent: (id: string, tickets: number) => request<Booking>(`/events/${id}/book`, { method: 'POST', body: { tickets } }),
  myBookings: () => request<Booking[]>('/bookings/me'),
  cancelBooking: (id: string) => request<Booking>(`/bookings/${id}/cancel`, { method: 'POST' }),
};
