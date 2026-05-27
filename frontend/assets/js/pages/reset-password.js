document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('reset-form');
  const errEl = document.getElementById('reset-error');
  const okEl = document.getElementById('reset-success');

  const params = new URLSearchParams(window.location.search);
  const token = params.get('token');
  if (!token) {
    errEl.textContent = 'Missing reset token. Open the link from your email.';
    errEl.classList.remove('hidden');
    form.querySelector('button').disabled = true;
    return;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.classList.add('hidden');
    okEl.classList.add('hidden');

    const password = form.password.value;
    const confirm = form.confirm.value;
    if (password !== confirm) {
      errEl.textContent = 'Passwords do not match.';
      errEl.classList.remove('hidden');
      return;
    }

    try {
      await api.post('/auth/reset-password', { token, password });
      okEl.classList.remove('hidden');
      form.reset();
    } catch (err) {
      errEl.textContent = err.message || 'Failed to reset password';
      errEl.classList.remove('hidden');
    }
  });
});
