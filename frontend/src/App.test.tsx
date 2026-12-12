import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { makeEvent, mockFetch } from './test/fixtures';

afterEach(() => vi.unstubAllGlobals());

const renderApp = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>,
  );

const signIn = (role: 'USER' | 'ADMIN') => {
  localStorage.setItem('token', 'fake-jwt');
  localStorage.setItem('user', JSON.stringify({ id: 'u1', name: 'Asha Rao', email: 'a@x.com', role }));
};

describe('App routing & auth', () => {
  it('redirects signed-out visitors to the login page', () => {
    renderApp('/bookings');
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('logs in, stores the token and shows upcoming events', async () => {
    mockFetch(
      { body: { token: 'jwt-123', user: { id: 'u1', name: 'Asha Rao', email: 'asha@x.com', role: 'USER' } } },
      { body: [makeEvent()] },
    );
    renderApp('/login');

    await userEvent.type(screen.getByLabelText('Email'), 'asha@x.com');
    await userEvent.type(screen.getByLabelText('Password'), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Jazz by the Bay' })).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBe('jwt-123');
  });

  it('shows the error message from a failed login', async () => {
    mockFetch({ status: 401, body: { error: 'Invalid email or password' } });
    renderApp('/login');
    await userEvent.type(screen.getByLabelText('Email'), 'asha@x.com');
    await userEvent.type(screen.getByLabelText('Password'), 'nope');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('hides the Admin link and page from regular users', async () => {
    signIn('USER');
    mockFetch({ body: [] });
    renderApp('/admin');
    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('shows the Admin console to admins', async () => {
    signIn('ADMIN');
    mockFetch({ body: [makeEvent()] });
    renderApp('/admin');
    expect(await screen.findByRole('heading', { name: 'Manage events' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    expect(await screen.findByText('CON-JAZZ')).toBeInTheDocument();
  });

  it('signs the user out when the API says the token is no longer valid', async () => {
    signIn('USER');
    mockFetch({ status: 401, body: { error: 'Invalid or expired token' } });
    renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
  });
});

describe('Events page search', () => {
  it('sends only the filled-in filters to /api/events/search', async () => {
    signIn('USER');
    const fetchMock = mockFetch({ body: [makeEvent()] }, { body: [] });
    renderApp('/');
    await screen.findByRole('heading', { name: 'Jazz by the Bay' });

    await userEvent.type(screen.getByLabelText('Event name'), 'rock');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'SPORTS');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByText('No events match your search')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith('/api/events/search?name=rock&category=SPORTS', expect.anything());
  });
});
