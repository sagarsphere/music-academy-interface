// Settings: load + save academy and manager profile.

async function load() {
  try {
    const data = await api.get('/settings');
    const form = document.getElementById('settings-form');
    if (data.manager) {
      form.manager_full_name.value = data.manager.full_name || '';
      form.manager_phone.value = data.manager.phone || '';
      form.manager_email.value = data.manager.email || '';
    }
    if (data.academy) {
      form.academy_name.value = data.academy.name || '';
      form.academy_support_email.value = data.academy.support_email || '';
      form.academy_support_phone.value = data.academy.support_phone || '';
      if (form.academy_primary_color) form.academy_primary_color.value = data.academy.primary_color || '';
    }
  } catch (err) {
    showStatus(err.message, true);
  }
}

function showStatus(message, isError) {
  const el = document.getElementById('settings-status');
  el.textContent = message;
  el.className = isError
    ? 'text-sm px-3 py-2 rounded-lg bg-error-container text-on-error-container'
    : 'text-sm px-3 py-2 rounded-lg bg-tertiary-container/20 text-tertiary';
}

function showManagerStatus(message, isError) {
  const el = document.getElementById('add-manager-status');
  if (!el) return;
  el.textContent = message;
  el.className = isError
    ? 'md:col-span-2 text-sm px-3 py-2 rounded-lg bg-error-container text-on-error-container'
    : 'md:col-span-2 text-sm px-3 py-2 rounded-lg bg-tertiary-container/20 text-tertiary';
}

async function loadManagers() {
  const list = document.getElementById('managers-list');
  if (!list) return;
  try {
    const data = await api.get('/auth/managers');
    list.innerHTML = data.managers.length
      ? data.managers.map(m => `
          <li class="flex items-center justify-between bg-surface-container-low rounded-lg px-md py-sm">
            <div>
              <p class="font-body-md text-body-md text-on-surface font-medium">${escapeHtml(m.full_name)}</p>
              <p class="font-label-md text-label-md text-on-surface-variant">${escapeHtml(m.email)}</p>
            </div>
            <span class="material-symbols-outlined text-on-surface-variant">badge</span>
          </li>`).join('')
      : '<li class="text-on-surface-variant text-sm">No managers found.</li>';
  } catch (err) {
    list.innerHTML = `<li class="text-error text-sm">${escapeHtml(err.message)}</li>`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  load();
  loadManagers();

  const addManagerForm = document.getElementById('add-manager-form');
  if (addManagerForm) {
    addManagerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(addManagerForm);
      try {
        await api.post('/auth/managers', {
          full_name: fd.get('full_name'),
          email: fd.get('email'),
          password: fd.get('password'),
        });
        addManagerForm.reset();
        showManagerStatus('Manager created.', false);
        await loadManagers();
      } catch (err) {
        showManagerStatus(err.message, true);
      }
    });
  }

  const form = document.getElementById('settings-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const body = {
      manager: {
        full_name: fd.get('manager_full_name'),
        phone: fd.get('manager_phone'),
      },
      academy: {
        name: fd.get('academy_name'),
        support_email: fd.get('academy_support_email'),
        support_phone: fd.get('academy_support_phone'),
        primary_color: fd.get('academy_primary_color'),
      },
    };
    try {
      await api.patch('/settings', body);
      showStatus('Settings saved.', false);
    } catch (err) {
      showStatus(err.message, true);
    }
  });
});
