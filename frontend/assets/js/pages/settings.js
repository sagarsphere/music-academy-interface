// Settings: personal profile + per-user dashboard theme for everyone;
// academy preferences + team management for admins only.

const DEFAULT_THEME = '#8b4f1b'; // academy default accent
const SWATCHES = [
  { name: 'Default',   hex: '' },         // clears to academy default
  { name: 'Amber',     hex: '#8b4f1b' },
  { name: 'Crimson',   hex: '#b3261e' },
  { name: 'Emerald',   hex: '#1b6b4f' },
  { name: 'Teal',      hex: '#206489' },
  { name: 'Indigo',    hex: '#3f51b5' },
  { name: 'Violet',    hex: '#6d3bb5' },
  { name: 'Magenta',   hex: '#a4286a' },
  { name: 'Slate',     hex: '#3f4b5b' },
];

let currentManager = null;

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

// --- Theme picker -----------------------------------------------------------

function setThemeValue(hex, { preview = true } = {}) {
  const clean = (hex || '').trim();
  document.getElementById('manager-theme-color').value = clean;
  const hexInput = document.getElementById('theme-color-hex');
  const colorInput = document.getElementById('theme-color-input');
  hexInput.value = clean;
  colorInput.value = /^#[0-9a-fA-F]{6}$/.test(clean) ? clean : DEFAULT_THEME;
  highlightSwatch(clean);
  if (preview && window.applyDashboardTheme) {
    // Empty string = revert to the page's built-in default theme.
    window.applyDashboardTheme(clean || null);
  }
}

function highlightSwatch(hex) {
  document.querySelectorAll('#theme-swatches [data-swatch]').forEach(b => {
    const on = (b.dataset.swatch || '') === (hex || '');
    b.classList.toggle('ring-2', on);
    b.classList.toggle('ring-offset-2', on);
    b.classList.toggle('ring-primary', on);
  });
}

function renderSwatches() {
  const wrap = document.getElementById('theme-swatches');
  if (!wrap) return;
  wrap.innerHTML = SWATCHES.map(s => `
    <button type="button" data-swatch="${s.hex}" title="${s.name}"
      class="w-9 h-9 rounded-full border border-outline-variant transition-transform hover:scale-110 flex items-center justify-center"
      style="background:${s.hex || '#fff8f5'}">
      ${s.hex ? '' : '<span class="material-symbols-outlined text-on-surface-variant" style="font-size:18px;">format_color_reset</span>'}
    </button>`).join('');
  wrap.querySelectorAll('[data-swatch]').forEach(b => {
    b.addEventListener('click', () => setThemeValue(b.dataset.swatch));
  });
}

function wireThemeControls() {
  renderSwatches();
  const colorInput = document.getElementById('theme-color-input');
  const hexInput = document.getElementById('theme-color-hex');
  const reset = document.getElementById('theme-reset');
  if (colorInput) colorInput.addEventListener('input', () => setThemeValue(colorInput.value));
  if (hexInput) hexInput.addEventListener('input', () => {
    const v = hexInput.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) setThemeValue(v);
  });
  if (reset) reset.addEventListener('click', () => setThemeValue(''));
}

// --- Load / role gating -----------------------------------------------------

function applyRoleVisibility(isAdmin) {
  document.querySelectorAll('[data-admin-only]').forEach(el => {
    el.classList.toggle('hidden', !isAdmin);
  });
}

async function load() {
  try {
    const data = await api.get('/settings');
    currentManager = data.manager || {};
    const form = document.getElementById('settings-form');

    applyRoleVisibility(!!currentManager.is_admin);

    form.manager_full_name.value = currentManager.full_name || '';
    form.manager_phone.value = currentManager.phone || '';
    form.manager_email.value = currentManager.email || '';
    setThemeValue(currentManager.theme_color || '', { preview: false });

    if (currentManager.is_admin && data.academy) {
      form.academy_name.value = data.academy.name || '';
      form.academy_support_email.value = data.academy.support_email || '';
      form.academy_support_phone.value = data.academy.support_phone || '';
      if (form.academy_primary_color) form.academy_primary_color.value = data.academy.primary_color || '';
    }

    if (currentManager.is_admin) loadManagers();
  } catch (err) {
    showStatus(err.message, true);
  }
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
  wireThemeControls();
  load();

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
        theme_color: (fd.get('manager_theme_color') || '') || null,
      },
    };
    // Academy fields are only present/sent for admins.
    if (currentManager && currentManager.is_admin) {
      body.academy = {
        name: fd.get('academy_name'),
        support_email: fd.get('academy_support_email'),
        support_phone: fd.get('academy_support_phone'),
        primary_color: fd.get('academy_primary_color'),
      };
    }
    try {
      const res = await api.patch('/settings', body);
      if (res.manager) setThemeValue(res.manager.theme_color || '', { preview: true });
      showStatus('Settings saved.', false);
    } catch (err) {
      showStatus(err.message, true);
    }
  });

  // Cancel/reset should restore the saved theme, not leave a live preview applied.
  form.addEventListener('reset', () => {
    setTimeout(() => setThemeValue(currentManager ? (currentManager.theme_color || '') : '', { preview: true }), 0);
  });
});
