import React, { useState } from 'react';

const APPS = [
  { id: 'trips', label: 'Trips', href: '/app/trips/' },
  { id: 'vacation', label: 'Vacations', href: '/app/vacation/' },
  { id: 'people', label: 'People', href: '/app/people/', hidden: true },
  { id: 'cad', label: 'CAD', href: '/app/cad/', hidden: true },
  { id: 'food', label: 'Food', href: '/app/food/', hidden: true },
  { id: 'email', label: 'Email', href: '/app/email/', hidden: true },
  { id: 'gmail', label: 'Gmail', href: '/app/gmail/', hidden: true },
  { id: 'gallery', label: 'Gallery', href: '/app/gallery/', hidden: true },
  { id: 'productions', label: 'Productions', href: '/app/productions/', hidden: true },
  { id: 'timeline', label: 'Timeline', href: '/app/timeline/', hidden: true },
  { id: 'flightstudio', label: 'FlightStudio', href: '/app/flightstudio/', hidden: true },
  { id: 'worldinfo', label: 'WorldInfo', href: '/app/worldinfo/', hidden: true },
];

export default function AppsMenu({ current }) {
  const [open, setOpen] = useState(false);

  const handleLogout = async () => {
    setOpen(false);
    try {
      const token = typeof window !== 'undefined' ? window.localStorage.getItem('access_token') : null;
      await fetch('/api/auth/logout/', {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
    } catch (_) {
      /* ignore */
    }
    try {
      window.localStorage.removeItem('access_token');
      window.localStorage.removeItem('refresh_token');
      window.localStorage.removeItem('current_user');
    } catch (_) {
      /* ignore */
    }
    window.location.href = '/login/';
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-600 hover:bg-stone-100 hover:text-stone-900"
        aria-label="Menu"
        title="Menu"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div
            role="menu"
            className="absolute left-0 z-20 mt-1 min-w-[11rem] rounded-lg border border-stone-200 bg-white py-1 shadow-lg"
          >
            {APPS.filter((app) => !app.hidden).map((app) => {
              const active = app.id === current;
              return (
                <a
                  key={app.id}
                  href={app.href}
                  role="menuitem"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                  className={`block px-3 py-2 text-sm ${
                    active
                      ? 'bg-emerald-50 font-medium text-emerald-800'
                      : 'text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  {app.label}
                </a>
              );
            })}
            <div className="my-1 border-t border-stone-200" />
            <a
              href="/app/people/profile"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="block px-3 py-2 text-sm text-stone-700 hover:bg-stone-50"
            >
              Edit Profile
            </a>
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              className="block w-full px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
            >
              Log out
            </button>
          </div>
        </>
      )}
    </div>
  );
}
