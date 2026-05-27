document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('login-form');
  const errEl = document.getElementById('login-error');

  // Already signed in? Skip the form and go straight to the dashboard.
  api.get('/auth/me').then(() => { window.location.href = 'dashboard.html'; }).catch(() => {});

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.classList.add('hidden');

    const email = form.email.value.trim();
    const password = form.password.value;

    try {
      await api.post('/auth/login', { email, password });
      window.location.href = 'dashboard.html';
    } catch (err) {
      errEl.textContent = err.message || 'Login failed';
      errEl.classList.remove('hidden');
    }
  });
});
