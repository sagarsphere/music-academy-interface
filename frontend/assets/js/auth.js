// Auth guard + helpers used by all admin pages.
// Include <script src="../assets/js/auth.js" defer data-guard></script> on a page
// to redirect to login.html (with no flash of content) when not signed in.

window.auth = (function () {
  let cachedManager = null;

  async function me() {
    if (cachedManager) return cachedManager;
    const data = await api.get('/auth/me');
    cachedManager = data.manager;
    return cachedManager;
  }

  async function logout() {
    try { await api.post('/auth/logout'); } catch (e) { /* ignore */ }
    cachedManager = null;
    window.location.href = '/pages/login.html';
  }

  async function requireLogin() {
    try {
      return await me();
    } catch (err) {
      if (err.status === 401) {
        window.location.href = '/pages/login.html';
        return null;
      }
      throw err;
    }
  }

  return { me, logout, requireLogin };
})();

// ----- Per-user dashboard theme -----------------------------------------
// Each manager can choose their own accent color. It only affects their own
// session because it's read from their account (auth/me) and applied client-side
// by overriding the Tailwind "primary" utility classes for this page only.
(function () {
  function clampHex(c) {
    if (!c) return null;
    const m = String(c).trim().match(/^#?([0-9a-fA-F]{6})$/);
    return m ? '#' + m[1].toLowerCase() : null;
  }
  function toRgb(hex) {
    return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  }
  function mix(hex, target, amt) {
    const a = toRgb(hex), b = toRgb(target);
    const r = a.map((v, i) => Math.round(v + (b[i] - v) * amt));
    return '#' + r.map(v => v.toString(16).padStart(2, '0')).join('');
  }
  function readableOn(hex) {
    const [r, g, b] = toRgb(hex).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return L > 0.5 ? '#211a16' : '#ffffff';
  }

  // Build/refresh a <style> that re-points every primary utility class used in
  // the dashboards at the chosen color. Pass null/'' to clear (use page default).
  window.applyDashboardTheme = function (color) {
    const id = 'user-theme-style';
    document.getElementById(id)?.remove();
    const base = clampHex(color);
    if (!base) return;

    const container = mix(base, '#ffffff', 0.16); // slightly lighter for hover/containers
    const onPrimary = readableOn(base);
    const style = document.createElement('style');
    style.id = id;
    style.textContent = `
      :root { --up:${base}; --upc:${container}; --uop:${onPrimary}; }
      .text-primary{color:var(--up)!important}
      .hover\\:text-primary:hover{color:var(--up)!important}
      .hover\\:text-primary-container:hover{color:var(--upc)!important}
      .bg-primary{background-color:var(--up)!important}
      .bg-primary\\/5{background-color:color-mix(in srgb,var(--up) 5%,transparent)!important}
      .bg-primary-container{background-color:var(--upc)!important}
      .bg-primary-container\\/10{background-color:color-mix(in srgb,var(--upc) 10%,transparent)!important}
      .bg-primary-container\\/20{background-color:color-mix(in srgb,var(--upc) 20%,transparent)!important}
      .hover\\:bg-primary-container:hover{background-color:var(--upc)!important}
      .hover\\:bg-primary-container\\/10:hover{background-color:color-mix(in srgb,var(--upc) 10%,transparent)!important}
      .hover\\:bg-primary-container\\/20:hover{background-color:color-mix(in srgb,var(--upc) 20%,transparent)!important}
      .hover\\:bg-primary:hover{background-color:var(--up)!important}
      .border-primary{border-color:var(--up)!important}
      .border-primary\\/30{border-color:color-mix(in srgb,var(--up) 30%,transparent)!important}
      .border-primary\\/40{border-color:color-mix(in srgb,var(--up) 40%,transparent)!important}
      .hover\\:border-primary:hover{border-color:var(--up)!important}
      .hover\\:border-primary\\/40:hover{border-color:color-mix(in srgb,var(--up) 40%,transparent)!important}
      .focus\\:border-primary:focus{border-color:var(--up)!important}
      .focus\\:ring-primary:focus{--tw-ring-color:var(--up)!important}
      .focus-within\\:ring-primary:focus-within{--tw-ring-color:var(--up)!important}
      .hover\\:ring-primary:hover{--tw-ring-color:var(--up)!important}
      .text-on-primary{color:var(--uop)!important}
      /* Solid "secondary" accents (e.g. the Generate Invoice button) follow the
         chosen color too, so every call-to-action matches. Light tints such as
         secondary-container and status badges are intentionally left untouched. */
      .bg-secondary{background-color:var(--up)!important}
      .hover\\:bg-secondary:hover{background-color:var(--upc)!important}
      .hover\\:bg-secondary\\/90:hover{background-color:color-mix(in srgb,var(--up) 90%,transparent)!important}
      .text-secondary{color:var(--up)!important}
      .border-secondary{border-color:var(--up)!important}
      .text-on-secondary{color:var(--uop)!important}`;
    document.head.appendChild(style);
  };
})();

// Guard: hide the page synchronously, then reveal only after auth succeeds.
// On 401 the redirect fires while the page is still hidden, so no protected
// content ever flashes.
(function () {
  if (!document.querySelector('script[data-guard]')) return;

  const style = document.createElement('style');
  style.id = 'auth-guard-style';
  style.textContent = 'html.auth-pending body { visibility: hidden !important; }';
  document.head.appendChild(style);
  document.documentElement.classList.add('auth-pending');

  function reveal() { document.documentElement.classList.remove('auth-pending'); }

  auth.requireLogin().then((manager) => {
    if (manager) {
      // Apply the user's theme before revealing so there's no color flash.
      if (window.applyDashboardTheme) window.applyDashboardTheme(manager.theme_color);
      reveal();
    } // on 401, requireLogin redirects and we stay hidden
  }).catch(() => reveal()); // unexpected error: don't trap the user on a blank page
})();

document.addEventListener('DOMContentLoaded', () => {
  // Wire any [data-logout] elements (sidebar is injected by nav.js before this fires).
  document.querySelectorAll('[data-logout]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      auth.logout();
    });
  });
});

// Defense-in-depth against bfcache restoration after logout.
// The server sets Cache-Control: no-store on admin HTML pages (primary fix),
// but if the browser still restores from bfcache (event.persisted === true),
// re-run the auth check. cachedManager was nulled by logout(), so me() makes
// a fresh API call; the cleared cookie returns 401, and requireLogin redirects.
window.addEventListener('pageshow', function (event) {
  if (!event.persisted) return;
  if (!document.querySelector('script[data-guard]')) return;
  document.documentElement.classList.add('auth-pending');
  auth.requireLogin()
    .then(function (manager) {
      if (manager) {
        if (window.applyDashboardTheme) window.applyDashboardTheme(manager.theme_color);
        document.documentElement.classList.remove('auth-pending');
      }
    })
    .catch(function () { document.documentElement.classList.remove('auth-pending'); });
});
