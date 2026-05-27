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
    if (manager) reveal(); // on 401, requireLogin redirects and we stay hidden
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
