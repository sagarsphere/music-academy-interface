// Notifications feed with filter chips + mark-read.

const ICON = { payment: 'payments', enrollment: 'person_add', system: 'update' };

function notifCard(n) {
  const unread = !n.read_at;
  return `
    <div class="relative flex gap-md p-md ${unread ? 'bg-surface' : 'bg-surface-container-lowest opacity-80'} border border-outline-variant rounded-xl shadow-sm overflow-hidden">
      ${unread ? '<div class="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-l-xl"></div>' : ''}
      <div class="flex-shrink-0 w-11 h-11 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center mt-0.5">
        <span class="material-symbols-outlined" style="font-size:20px;">${ICON[n.type] || 'notifications'}</span>
      </div>
      <div class="flex-1 min-w-0 space-y-xs">
        <h4 class="font-body-md text-[15px] leading-[22px] font-semibold text-on-surface">${escapeHtml(n.title)}</h4>
        <p class="font-body-md text-body-md text-on-surface-variant">${escapeHtml(n.body || '')}</p>
        <div class="flex items-center gap-md pt-xs">
          <span class="font-label-md text-label-md text-on-surface-variant">${fmtDate(n.created_at)}</span>
          ${unread ? `<button data-read="${n.id}" class="font-label-md text-label-md text-primary hover:underline transition-colors">Mark as read</button>` : '<span class="font-label-md text-label-md text-on-surface-variant/50">Read</span>'}
        </div>
      </div>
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

  // Show "Clear all" only to admins; wire up both bulk-action buttons.
  auth.me().then(manager => {
    const clearBtn = document.getElementById('clear-all-btn');
    if (clearBtn && manager && manager.is_admin) {
      clearBtn.classList.remove('hidden');
      clearBtn.classList.add('flex');
      clearBtn.addEventListener('click', async () => {
        if (!confirm('Delete all notifications? This cannot be undone.')) return;
        try {
          await api.del('/notifications/all');
          load();
        } catch (err) { alert(err.message); }
      });
    }
  }).catch(() => {});

  const markAllBtn = document.getElementById('mark-all-btn');
  if (markAllBtn) {
    markAllBtn.addEventListener('click', async () => {
      try {
        await api.patch('/notifications/all/read', {});
        load();
      } catch (err) { alert(err.message); }
    });
  }

  load();
});
