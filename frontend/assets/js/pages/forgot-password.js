document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('resetForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type="submit"]');
    const original = btn.innerHTML;

    btn.innerHTML = '<span class="material-symbols-outlined text-[18px] animate-spin">sync</span> Sending...';
    btn.disabled = true;

    try {
      await api.post('/auth/forgot-password', { email: form.email.value.trim() });
      btn.innerHTML = '<span class="material-symbols-outlined text-[18px]">check_circle</span> Check your email';
      btn.classList.remove('bg-primary', 'hover:bg-primary-container');
      btn.classList.add('bg-tertiary');
      form.reset();
    } catch (err) {
      btn.innerHTML = original;
      btn.disabled = false;
      alert(err.message || 'Failed to send reset email');
    }
  });
});
