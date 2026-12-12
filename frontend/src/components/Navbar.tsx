import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-2 text-sm font-semibold transition ${isActive ? 'bg-ink text-white' : 'text-stone-600 hover:bg-black/5'}`;

export function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-30 border-b border-black/5 bg-paper/85 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
        <NavLink to="/" className="mr-auto flex items-center gap-2 font-display text-xl font-extrabold tracking-tight">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          EventTkt
        </NavLink>
        {user && (
          <>
            <NavLink to="/" end className={linkClass}>
              Events
            </NavLink>
            <NavLink to="/bookings" className={linkClass}>
              My Bookings
            </NavLink>
            {isAdmin && (
              <NavLink to="/admin" className={linkClass}>
                Admin
              </NavLink>
            )}
            <span className="hidden px-2 text-sm text-stone-500 sm:inline">Hi, {user.name.split(' ')[0]}</span>
            <button
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-stone-600 hover:bg-black/5"
            >
              Log out
            </button>
          </>
        )}
      </nav>
    </header>
  );
}
