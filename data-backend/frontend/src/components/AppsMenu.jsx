import React, { useState } from 'react';

function appLinks() {
  const localDev = typeof window !== 'undefined'
    && window.location.hostname === 'localhost'
    && window.location.port === '5173';
  return [
    { id: 'trips', label: 'Trips', href: localDev ? 'http://localhost:5180/app/trips/' : '/app/trips/' },
    { id: 'vacation', label: 'Vacations', href: localDev ? 'http://localhost:5179/app/vacation/' : '/app/vacation/' },
    { id: 'people', label: 'People', href: '/', hidden: true },
    { id: 'cad', label: 'CAD', href: '/cad', hidden: true },
    { id: 'food', label: 'Food', href: '/food-app/', hidden: true },
    { id: 'email', label: 'Email', href: localDev ? 'http://localhost:5176' : '/email-app/', hidden: true },
    { id: 'gmail', label: 'Gmail', href: localDev ? 'http://localhost:5177/gmail-app/' : '/gmail-app/', hidden: true },
    { id: 'gallery', label: 'Gallery', href: localDev ? 'http://localhost:5178/app/gallery/' : '/app/gallery/', hidden: true },
    { id: 'productions', label: 'Productions', href: localDev ? 'http://localhost:5181/app/productions/' : '/app/productions/', hidden: true },
    { id: 'timeline', label: 'Timeline', href: localDev ? 'http://localhost:5182/app/timeline/' : '/app/timeline/', hidden: true },
    { id: 'flightstudio', label: 'FlightStudio', href: localDev ? 'http://localhost:5183/app/flightstudio/' : '/app/flightstudio/', hidden: true },
    { id: 'worldinfo', label: 'WorldInfo', href: localDev ? 'http://localhost:5184/app/worldinfo/' : '/app/worldinfo/', hidden: true },
  ];
}

export default function AppsMenu({ current }) {
  const [open, setOpen] = useState(false);
  const apps = appLinks();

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
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100"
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
            className="absolute left-0 z-20 mt-1 min-w-[11rem] rounded-lg border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-600 dark:bg-gray-800"
          >
            {apps.filter((app) => !app.hidden).map((app) => {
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
                      ? 'bg-gray-100 font-medium text-blue-600 dark:bg-gray-700 dark:text-blue-400'
                      : 'text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700'
                  }`}
                >
                  {app.label}
                </a>
              );
            })}
            <div className="my-1 border-t border-gray-200 dark:border-gray-700" />
            <a
              href="/app/people/profile"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="block px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              Edit Profile
            </a>
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              className="block w-full px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-gray-700"
            >
              Log out
            </button>
          </div>
        </>
      )}
    </div>
  );
}
