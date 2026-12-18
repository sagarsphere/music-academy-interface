// Injects the single canonical admin sidebar into <div id="app-sidebar"></div>
// and highlights the active link. The auth guard lives in auth.js (loaded first).

(function () {
  // Sidebar is grouped: academy pages, then the separate studio-billing area,
  // then account-level pages (no heading).
  const SECTIONS = [
    { title: 'Academy', links: [
      { href: 'dashboard.html',     icon: 'group',         label: 'Students' },
      { href: 'invoices.html',      icon: 'receipt_long',  label: 'Invoices' },
      { href: 'courses.html',       icon: 'queue_music',   label: 'Courses' },
    ] },
    { title: 'Studio', links: [
      { href: 'studio.html',        icon: 'mic',           label: 'Studio Clients' },
    ] },
    { title: null, links: [
      { href: 'notifications.html', icon: 'notifications', label: 'Notifications' },
      { href: 'settings.html',      icon: 'settings',      label: 'Settings' },
    ] },
  ];

  const baseLink =
    'flex items-center gap-md px-md py-sm rounded-lg text-on-surface-variant font-medium ' +
    'hover:bg-surface-container-high transition-colors active:scale-95 transition-transform duration-150';

  function linkHtml(l) {
    return `
      <a data-nav-link class="${baseLink}" href="${l.href}">
        <span class="material-symbols-outlined">${l.icon}</span>
        <span class="font-body-md text-body-md">${l.label}</span>
      </a>`;
  }

  function navItems() {
    return SECTIONS.map((sec, i) => {
      const heading = sec.title
        ? `<p class="px-md ${i ? 'pt-sm' : ''} font-label-md text-label-md uppercase tracking-wider text-on-surface-variant/70">${sec.title}</p>`
        : `<div class="mx-md my-xs border-t border-outline-variant/60"></div>`;
      return heading + sec.links.map(linkHtml).join('');
    }).join('');
  }

  function markup() {
    return `
      <!-- Desktop sidebar (md and above) -->
      <nav class="hidden md:flex flex-col h-screen w-64 fixed left-0 top-0 bg-surface-container/80 backdrop-blur-md shadow-sm py-lg px-md gap-md z-40">
        <div class="flex flex-col items-center mb-xl">
          <h1 class="text-headline-md font-bold">
            <span style="font-family:'Playfair Display',serif;font-weight:400;" class="text-primary">SEVEN STONES</span><span style="font-family:'Lato',sans-serif;font-weight:400;" class="text-primary"> Studio</span>
          </h1>
          <p class="font-label-md text-label-md text-on-surface-variant mt-xs">Academy &amp; Studio</p>
        </div>
        <div class="flex flex-col gap-sm flex-grow overflow-y-auto min-h-0">
          ${navItems()}
          <a data-logout href="#" class="${baseLink} mt-4">
            <span class="material-symbols-outlined">logout</span>
            <span class="font-body-md text-body-md">Log out</span>
          </a>
        </div>
      </nav>

      <!-- Mobile top bar (below md) -->
      <header id="mob-topbar" class="md:hidden fixed top-0 left-0 right-0 z-40 h-14 bg-surface-container/95 backdrop-blur-md border-b border-outline-variant/40 flex items-center justify-between px-4">
        <h1 class="leading-none">
          <span style="font-family:'Playfair Display',serif;font-weight:400;font-size:1.05rem;" class="text-primary">SEVEN STONES</span><span style="font-family:'Lato',sans-serif;font-weight:400;font-size:1.05rem;" class="text-primary"> Studio</span>
        </h1>
        <button id="mob-menu-btn" aria-label="Open navigation" class="p-2 -mr-1 rounded-lg hover:bg-surface-container-high transition-colors">
          <span class="material-symbols-outlined text-on-surface-variant" style="font-size:24px;line-height:1;">menu</span>
        </button>
      </header>

      <!-- Drawer backdrop -->
      <div id="mob-overlay" class="md:hidden fixed inset-0 bg-black/50 z-40 opacity-0 pointer-events-none transition-opacity duration-200"></div>

      <!-- Slide-over drawer -->
      <div id="mob-drawer" class="md:hidden fixed top-0 left-0 h-full w-72 bg-surface-container z-50 flex flex-col shadow-2xl transition-transform duration-300 -translate-x-full">
        <!-- Drawer header -->
        <div class="flex items-center justify-between px-4 h-14 border-b border-outline-variant/40 shrink-0">
          <h1 class="leading-none">
            <span style="font-family:'Playfair Display',serif;font-weight:400;font-size:1.05rem;" class="text-primary">SEVEN STONES</span><span style="font-family:'Lato',sans-serif;font-weight:400;font-size:1.05rem;" class="text-primary"> Studio</span>
          </h1>
          <button id="mob-close-btn" aria-label="Close navigation" class="p-2 -mr-1 rounded-lg hover:bg-surface-container-high transition-colors">
            <span class="material-symbols-outlined text-on-surface-variant" style="font-size:24px;line-height:1;">close</span>
          </button>
        </div>
        <p class="px-4 pt-3 pb-1 font-label-md text-label-md text-on-surface-variant">Academy &amp; Studio</p>
        <!-- Drawer nav links -->
        <nav class="flex flex-col gap-sm flex-grow overflow-y-auto px-3 py-2">
          ${navItems()}
          <a data-logout href="#" class="${baseLink} mt-auto">
            <span class="material-symbols-outlined">logout</span>
            <span class="font-body-md text-body-md">Log out</span>
          </a>
        </nav>
      </div>`;
  }

  function highlightActive() {
    const here = window.location.pathname.split('/').pop();
    document.querySelectorAll('[data-nav-link]').forEach((a) => {
      const target = (a.getAttribute('href') || '').split('/').pop();
      if (target === here) {
        a.classList.remove('text-on-surface-variant', 'font-medium');
        a.classList.add('text-primary', 'font-bold', 'bg-primary-container/20', 'border-r-4', 'border-primary');
      }
    });
  }

  function initMobileNav() {
    const btn     = document.getElementById('mob-menu-btn');
    const closeBtn = document.getElementById('mob-close-btn');
    const overlay  = document.getElementById('mob-overlay');
    const drawer   = document.getElementById('mob-drawer');

    function openDrawer() {
      drawer.classList.remove('-translate-x-full');
      overlay.classList.remove('opacity-0', 'pointer-events-none');
      overlay.classList.add('opacity-100');
      document.body.style.overflow = 'hidden';
    }

    function closeDrawer() {
      drawer.classList.add('-translate-x-full');
      overlay.classList.remove('opacity-100');
      overlay.classList.add('opacity-0', 'pointer-events-none');
      document.body.style.overflow = '';
    }

    if (btn)      btn.addEventListener('click', openDrawer);
    if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
    if (overlay)  overlay.addEventListener('click', closeDrawer);

    // Close drawer when any nav link inside it is clicked
    drawer.querySelectorAll('[data-nav-link]').forEach(a => a.addEventListener('click', closeDrawer));
  }

  function addMobilePadding() {
    // Push <main> below the 56px mobile top bar on small screens.
    // !important is required because Tailwind class selectors (0,1,0) beat element selectors (0,0,1).
    const s = document.createElement('style');
    s.textContent = '@media (max-width:767px){main{padding-top:3.5rem!important;margin-top:0!important}}';
    document.head.appendChild(s);
  }

  // Shared, lightweight animation layer applied to every dashboard page so the
  // experience feels cohesive: the sidebar eases in, page content reveals with a
  // gentle staggered rise, and cards/rows get smooth hover transitions.
  // Honors prefers-reduced-motion (all motion collapses to ~instant).
  function injectAnimations() {
    const s = document.createElement('style');
    s.textContent = `
      @keyframes ssRise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
      @keyframes ssSlideIn { from { opacity: 0; transform: translateX(-16px); } to { opacity: 1; transform: none; } }
      .ss-rise { animation: ssRise .5s cubic-bezier(.22,.61,.36,1) both; }
      #app-sidebar > nav { animation: ssSlideIn .45s cubic-bezier(.22,.61,.36,1) both; }
      /* Smooth, seamless hover feedback on the card idiom used across pages. */
      main .shadow-sm { transition: box-shadow .25s ease, transform .25s ease; }
      main .shadow-sm:hover { box-shadow: 0 8px 24px -10px rgba(33,26,22,.28); transform: translateY(-2px); }
      main table tbody tr { transition: background-color .2s ease; }
      @media (prefers-reduced-motion: reduce) {
        .ss-rise, #app-sidebar > nav { animation-duration: .001ms !important; }
        main .shadow-sm, main .shadow-sm:hover { transition: none; transform: none; }
      }`;
    document.head.appendChild(s);
  }

  // Reveal the major content blocks of <main> with a staggered rise.
  function revealMainContent() {
    const main = document.querySelector('main');
    if (!main) return;
    // Pages wrap their content in a single centering <div>; stagger that wrapper's
    // children. Otherwise stagger <main>'s direct children.
    const onlyChild = main.children.length === 1 && main.firstElementChild.tagName === 'DIV';
    const blocks = onlyChild ? main.firstElementChild.children : main.children;
    Array.from(blocks).forEach((el, i) => {
      el.classList.add('ss-rise');
      el.style.animationDelay = Math.min(i * 70, 350) + 'ms';
    });
  }

  const mount = document.getElementById('app-sidebar');
  if (mount) {
    mount.innerHTML = markup();
    highlightActive();
    initMobileNav();
    addMobilePadding();
    injectAnimations();
    revealMainContent();
  }
})();
