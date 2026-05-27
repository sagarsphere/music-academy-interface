// Injects the single canonical admin sidebar into <div id="app-sidebar"></div>
// and highlights the active link. The auth guard lives in auth.js (loaded first).

(function () {
  const LINKS = [
    { href: 'dashboard.html',     icon: 'group',         label: 'Students' },
    { href: 'invoices.html',      icon: 'receipt_long',  label: 'Invoices' },
    { href: 'courses.html',       icon: 'queue_music',   label: 'Courses' },
    { href: 'notifications.html', icon: 'notifications', label: 'Notifications' },
    { href: 'settings.html',      icon: 'settings',      label: 'Settings' },
  ];

  const baseLink =
    'flex items-center gap-md px-md py-sm rounded-lg text-on-surface-variant font-medium ' +
    'hover:bg-surface-container-high transition-colors active:scale-95 transition-transform duration-150';

  function sidebarMarkup() {
    const items = LINKS.map((l) => `
      <a data-nav-link class="${baseLink}" href="${l.href}">
        <span class="material-symbols-outlined">${l.icon}</span>
        <span class="font-body-md text-body-md">${l.label}</span>
      </a>`).join('');

    return `
      <nav class="hidden md:flex flex-col h-screen w-64 fixed left-0 top-0 bg-surface-container/80 backdrop-blur-md shadow-sm py-lg px-md gap-md z-40">
        <div class="flex flex-col items-center mb-xl">
          <h1 class="text-headline-md font-headline-md font-bold text-primary">Earth &amp; Timber</h1>
          <p class="font-label-md text-label-md text-on-surface-variant mt-xs">Academy Management</p>
        </div>
        <div class="flex flex-col gap-sm flex-grow">
          ${items}
          <a data-logout href="#" class="${baseLink} mt-4">
            <span class="material-symbols-outlined">logout</span>
            <span class="font-body-md text-body-md">Log out</span>
          </a>
        </div>
      </nav>`;
  }

  function highlightActive() {
    const here = window.location.pathname.split('/').pop();
    document.querySelectorAll('[data-nav-link]').forEach((a) => {
      const target = (a.getAttribute('href') || '').split('/').pop();
      if (target === here) {
        a.classList.remove('text-on-surface-variant', 'font-medium');
        a.classList.add('text-primary', 'font-bold', 'border-r-4', 'border-primary', 'bg-primary-container/20');
      }
    });
  }

  const mount = document.getElementById('app-sidebar');
  if (mount) mount.innerHTML = sidebarMarkup();
  highlightActive();
})();
