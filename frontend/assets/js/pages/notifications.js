// Notifications feed with filter chips + mark-read.

const ICON = { payment: 'payments', enrollment: 'person_add', system: 'update' };

function notifCard(n) {
  const unread = !n.read_at;
  return `
    <div class="group relative flex gap-md p-md ${unread ? 'bg-surface' : 'bg-surface-container-lowest opacity-90'} border border-outline-variant rounded-xl shadow-sm overflow-hidden">
      ${unread ? '<div class="absolute left-0 top-0 bottom-0 w-1 bg-primary"></div>' : ''}
      <div class="flex-shrink-0 w-12 h-12 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center">
        <span class="material-symbols-outlined">${ICON[n.type] || 'notifications'}</span>
      </div>
      <div class="flex-1 min-w-0">
        <div class="flex justify-between items-start mb-xs">
          <h4 class="font-headline-md text-[16px] leading-[24px] font-semibold text-on-surface truncate pr-md">${escapeHtml(n.title)}</h4>
          <span class="font-label-md text-label-md text-on-surface-variant whitespace-nowrap">${fmtDate(n.created_at)}</span>
        </div>
        <p class="font-body-md text-body-md text-on-surface-variant">${escapeHtml(n.body || '')}</p>
      </div>
      ${unread ? `<button data-read="${n.id}" class="text-xs text-primary underline self-start">Mark read</button>` : ''}
    </div>`;
}

let currentFilter = 'all';

async function load() {
  const feed = document.getElementById('notifications-feed');
  try {
    const data = await api.get('/notifications?filter=' + currentFilter);
    document.getElementById('unread-line').textContent = data.unread_count
      ? `You have ${data.unread_count} unread alert${data.unread_count === 1 ? '' : 's'}.`
      : 'All caught up.';
    feed.innerHTML = data.notifications.length
      ? `<div class="space-y-sm">${data.notifications.map(notifCard).join('')}</div>`
      : '<p class="text-on-surface-variant">No notifications match this filter.</p>';

    feed.querySelectorAll('[data-read]').forEach(b => b.addEventListener('click', async () => {
      try { await api.patch('/notifications/' + b.dataset.read + '/read'); load(); }
      catch (err) { alert(err.message); }
    }));
  } catch (err) {
    feed.innerHTML = `<p class="text-error">${escapeHtml(err.message)}</p>`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('#filter-chips button').forEach(btn => {
    btn.addEventListener('click', () => {
      currentFilter = btn.dataset.filter;
      document.querySelectorAll('#filter-chips button').forEach(b => {
        b.classList.remove('bg-primary', 'text-on-primary', 'shadow-sm');
        b.classList.add('bg-surface-container', 'border', 'border-outline-variant', 'text-on-surface');
      });
      btn.classList.add('bg-primary', 'text-on-primary', 'shadow-sm');
      btn.classList.remove('bg-surface-container', 'border', 'border-outline-variant', 'text-on-surface');
      load();
    });
  });
  load();
});
