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

function renderAppsMenu(user) {
  const host = document.getElementById('apps-root');
  if (!host) return;
  const name = user?.username || user?.email || '';
  host.innerHTML = `
    <div class="apps-menu">
      <button type="button" id="apps-toggle" aria-label="Menu" title="Menu" aria-haspopup="menu" aria-expanded="false">&#9776;</button>
      <div class="apps-dropdown" id="apps-dropdown" hidden role="menu"></div>
    </div>
    <span class="apps-user" title="${name}">${name}</span>
  `;
  const dropdown = host.querySelector('#apps-dropdown');
  const appLinksHtml = APPS.filter((app) => !app.hidden).map((app) => {
    const active = app.id === 'flightstudio' ? ' class="active"' : '';
    return `<a href="${app.href}" role="menuitem"${active}>${app.label}</a>`;
  }).join('');
  dropdown.innerHTML = `${appLinksHtml}<hr style="margin:4px 0;border:0;border-top:1px solid #e5e7eb;" /><a href="/app/people/profile" role="menuitem">Edit Profile</a><a href="#" id="apps-menu-logout" role="menuitem" style="color:#dc2626;">Log out</a>`;
  const menuLogout = dropdown.querySelector('#apps-menu-logout');
  if (menuLogout) {
    menuLogout.onclick = async (event) => {
      event.preventDefault();
      const token = localStorage.getItem('access_token');
      try {
        await fetch('/api/auth/logout/', {
          method: 'POST',
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
      } catch (_) { /* ignore */ }
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('current_user');
      location.href = '/login/';
    };
  }
  const toggle = host.querySelector('#apps-toggle');
  toggle.onclick = (event) => {
    event.stopPropagation();
    const open = dropdown.hidden;
    dropdown.hidden = !open;
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  document.addEventListener('click', () => {
    dropdown.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const logout = document.getElementById('btn-logout');
  if (!logout) return;
  logout.onclick = async () => {
    const token = localStorage.getItem('access_token');
    try {
      await fetch('/api/auth/logout/', {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
    } catch (_) { /* ignore */ }
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('current_user');
    location.href = `/login/?next=${encodeURIComponent('/app/flightstudio/')}`;
  };
});
