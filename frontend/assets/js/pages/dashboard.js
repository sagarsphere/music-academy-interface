// Dashboard: stats + student directory + activity panels.

function statusBadge(status) {
  const base = 'inline-flex items-center px-2.5 py-0.5 rounded-full font-label-md text-label-md border';
  if (status === 'inactive') return `<span class="${base} bg-surface-container-high text-on-surface-variant border-outline-variant">Inactive</span>`;
  if (status === 'graduated') return `<span class="${base} bg-tertiary-container/20 text-tertiary border-tertiary-container/30">Graduated</span>`;
  return `<span class="${base} bg-tertiary-container/20 text-tertiary border-tertiary-container/30">Enrolled</span>`;
}

function initials(name) {
  return name.split(/\s+/).map(s => s[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
}

function invoiceBadge(status) {
  const base = 'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium';
  if (status === 'paid')    return `<span class="${base} bg-surface-container-highest text-on-surface-variant">Paid</span>`;
  if (status === 'overdue') return `<span class="${base} bg-error-container text-on-error-container">Overdue</span>`;
  return `<span class="${base} bg-secondary-container text-on-secondary-container">Pending</span>`;
}

function renderStudents(students, total) {
  const tbody = document.getElementById('students-tbody');
  if (!students.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="p-md text-center text-on-surface-variant">No students yet. <a href="register.html" class="text-primary underline">Register one</a>.</td></tr>`;
  } else {
    tbody.innerHTML = students.map(s => `
      <tr class="hover:bg-surface-container-lowest transition-colors cursor-pointer" data-student-id="${s.id}">
        <td class="p-md">
          <div class="flex items-center gap-md">
            <div class="w-10 h-10 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-bold">${escapeHtml(initials(s.full_name))}</div>
            <div>
              <p class="font-medium text-on-surface">${escapeHtml(s.full_name)}</p>
              <p class="text-on-surface-variant text-sm">${escapeHtml(s.email || '—')}</p>
              ${s.outstanding_cents > 0 ? `<p class="text-error text-xs mt-0.5">${fmtMoney(s.outstanding_cents)} due</p>` : ''}
            </div>
          </div>
        </td>
        <td class="p-md text-on-surface">${escapeHtml(s.instrument || '—')}</td>
        <td class="p-md text-on-surface-variant">${fmtDate(s.registration_date)}</td>
        <td class="p-md">${statusBadge(s.status)}</td>
        <td class="p-md text-right">
          <button data-edit-student="${s.id}" class="inline-flex items-center gap-xs px-md py-xs rounded-lg font-label-md text-label-md text-primary border border-primary/40 hover:bg-primary-container/20 transition-colors">
            <span class="material-symbols-outlined" style="font-size:16px;">edit</span>View / Edit</button>
        </td>
      </tr>
    `).join('');

    // The whole row opens the detail/edit modal (the button is the visual cue).
    tbody.querySelectorAll('[data-student-id]').forEach(tr => {
      tr.addEventListener('click', () => openStudentModal(tr.dataset.studentId));
    });
  }
  document.getElementById('students-counter').textContent = `Showing ${students.length} of ${total} students`;
}

function setStudentMsg(msg, isError) {
  const el = document.getElementById('student-status-msg');
  if (!msg) { el.classList.add('hidden'); el.textContent = ''; return; }
  el.textContent = msg;
  el.className = 'text-sm px-3 py-2 rounded-lg ' + (isError ? 'bg-error-container text-on-error-container' : 'bg-tertiary-container/20 text-tertiary');
}

async function openStudentModal(id) {
  const modal = document.getElementById('student-modal');
  const form = document.getElementById('student-form');
  form.dataset.studentId = id;
  setStudentMsg('', false);
  try {
    const data = await api.get('/students/' + id);
    const s = data.student;
    form.full_name.value = s.full_name || '';
    form.email.value = s.email || '';
    form.phone.value = s.phone || '';
    form.instrument.value = s.instrument || '';
    form.guardian_name.value = s.guardian_name || '';
    form.status.value = s.status || 'active';

    document.getElementById('student-modal-sub').textContent = s.email || ('Student #' + id);
    document.getElementById('student-reg-date').textContent = fmtDate(s.registration_date);
    const courses = (data.courses || []).map(c => c.name).filter(Boolean);
    document.getElementById('student-courses').textContent = courses.length ? courses.join(', ') : 'None';
    const outstanding = (data.invoices || []).filter(i => i.status !== 'paid').reduce((a, i) => a + (i.amount_cents || 0), 0);
    document.getElementById('student-outstanding').textContent = outstanding > 0 ? fmtMoney(outstanding) : 'Paid up';

    const invWrap = document.getElementById('student-invoices');
    invWrap.innerHTML = (data.invoices || []).length
      ? data.invoices.map(i => `
          <div class="flex justify-between items-center font-body-md text-body-md border border-outline-variant rounded-lg px-sm py-xs">
            <span class="text-on-surface">${escapeHtml(i.invoice_number)} <span class="text-on-surface-variant">· ${fmtDate(i.due_date)}</span></span>
            <span class="flex items-center gap-sm"><span class="text-on-surface">${fmtMoney(i.amount_cents)}</span>${invoiceBadge(i.status)}</span>
          </div>`).join('')
      : '<p class="text-on-surface-variant text-sm">No invoices.</p>';

    modal.classList.remove('hidden');
  } catch (err) {
    alert(err.message);
  }
}

const PAGE_SIZE = 10;
const studentState = { q: '', status: '', offset: 0 };

function renderPagination(total) {
  const bar = document.getElementById('students-pagination');
  if (!bar) return;
  const pages = Math.ceil(total / PAGE_SIZE);
  // Default pagination is pointless when everything fits on one page — hide it.
  if (pages <= 1) { bar.classList.add('hidden'); bar.innerHTML = ''; return; }

  const current = Math.floor(studentState.offset / PAGE_SIZE); // 0-based
  const navBtn = (label, targetPage, disabled) =>
    `<button data-page="${targetPage}" ${disabled ? 'disabled' : ''} class="p-1 rounded text-outline hover:text-on-surface hover:bg-surface-variant transition-colors disabled:opacity-50">
       <span class="material-symbols-outlined">${label}</span></button>`;
  const numBtn = (p) =>
    `<button data-page="${p}" class="w-8 h-8 rounded font-label-md text-label-md flex items-center justify-center transition-colors ${
      p === current ? 'bg-primary-container text-on-primary-container' : 'text-on-surface-variant hover:bg-surface-variant hover:text-on-surface'
    }">${p + 1}</button>`;

  let html = navBtn('chevron_left', current - 1, current === 0);
  for (let p = 0; p < pages; p++) html += numBtn(p);
  html += navBtn('chevron_right', current + 1, current >= pages - 1);

  bar.innerHTML = html;
  bar.classList.remove('hidden');
  bar.querySelectorAll('[data-page]').forEach((b) => b.addEventListener('click', () => {
    const p = parseInt(b.dataset.page, 10);
    if (isNaN(p) || p < 0 || p >= pages) return;
    studentState.offset = p * PAGE_SIZE;
    loadStudents();
  }));
}

async function loadStudents() {
  try {
    const params = new URLSearchParams();
    if (studentState.q) params.set('q', studentState.q);
    if (studentState.status) params.set('status', studentState.status);
    params.set('limit', PAGE_SIZE);
    params.set('offset', studentState.offset);
    const data = await api.get('/students?' + params.toString());
    renderStudents(data.students, data.total);
    renderPagination(data.total);
    document.querySelector('[data-stat="total-students"]').textContent = data.total;
  } catch (err) {
    document.getElementById('students-tbody').innerHTML =
      `<tr><td colspan="5" class="p-md text-center text-error">${escapeHtml(err.message)}</td></tr>`;
  }
}

async function loadStats() {
  try {
    const [invoices, courses] = await Promise.all([api.get('/invoices'), api.get('/courses')]);
    const pending = invoices.invoices.filter(i => i.status !== 'paid').length;
    document.querySelector('[data-stat="pending-invoices"]').textContent = pending;
    document.querySelector('[data-stat="active-courses"]').textContent = courses.courses.length;
  } catch (err) {
    console.error('Stats load failed:', err);
  }
}

async function loadActivity() {
  try {
    const data = await api.get('/invoices');
    const recent = data.invoices.slice(0, 4);
    const ul = document.getElementById('recent-activity');
    ul.innerHTML = recent.length
      ? recent.map(i => `
          <li class="flex items-start gap-3 p-2 rounded-lg border border-transparent">
            <div class="mt-1 w-8 h-8 rounded-full ${i.status === 'paid' ? 'bg-surface-variant text-on-surface-variant' : 'bg-error-container/30 text-on-error-container'} flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-[16px]">${i.status === 'paid' ? 'check_circle' : 'warning'}</span>
            </div>
            <div>
              <p class="font-medium text-on-surface line-clamp-1">${escapeHtml(i.invoice_number)} ${escapeHtml(i.status)}</p>
              <p class="text-sm text-on-surface-variant">${escapeHtml(i.student_name)} • ${fmtMoney(i.amount_cents)}</p>
            </div>
          </li>`).join('')
      : '<li class="text-sm text-on-surface-variant">No invoices yet.</li>';
  } catch (err) {
    console.error(err);
  }
}

async function loadReminders() {
  try {
    const data = await api.get('/notifications?filter=unread');
    const ul = document.getElementById('reminders-list');
    ul.innerHTML = data.notifications.length
      ? data.notifications.slice(0, 4).map(n => `
          <li class="flex items-start gap-3 p-2 rounded-lg border border-transparent">
            <div class="mt-1 w-8 h-8 rounded-full bg-primary-container/20 text-primary flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-[16px]">${n.type === 'payment' ? 'payments' : n.type === 'enrollment' ? 'person_add' : 'notifications'}</span>
            </div>
            <div>
              <p class="font-medium text-on-surface">${escapeHtml(n.title)}</p>
              <p class="text-sm text-on-surface-variant">${escapeHtml(n.body || '')}</p>
            </div>
          </li>`).join('')
      : '<li class="text-sm text-on-surface-variant">All caught up.</li>';
  } catch (err) {
    console.error(err);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  loadStudents();
  loadStats();
  loadActivity();
  loadReminders();

  const search = document.getElementById('student-search');
  if (search) {
    let t;
    search.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        studentState.q = search.value.trim();
        studentState.offset = 0; // new query → back to first page
        loadStudents();
      }, 250);
    });
  }

  const statusFilter = document.getElementById('student-status-filter');
  if (statusFilter) {
    statusFilter.addEventListener('change', () => {
      studentState.status = statusFilter.value;
      studentState.offset = 0;
      loadStudents();
    });
  }

  // --- Student details / edit modal ---
  const modal = document.getElementById('student-modal');
  const form = document.getElementById('student-form');
  const closeStudentModal = () => modal.classList.add('hidden');

  document.getElementById('student-modal-close').addEventListener('click', closeStudentModal);
  document.getElementById('student-cancel').addEventListener('click', closeStudentModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeStudentModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeStudentModal(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = form.dataset.studentId;
    const body = {
      full_name: form.full_name.value.trim(),
      email: form.email.value.trim() || null,
      phone: form.phone.value.trim() || null,
      instrument: form.instrument.value.trim() || null,
      guardian_name: form.guardian_name.value.trim() || null,
      status: form.status.value,
    };
    if (!body.full_name) { setStudentMsg('Full name is required.', true); return; }
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await api.patch('/students/' + id, body);
      closeStudentModal();
      await loadStudents();   // refresh the list with updated details
      loadStats();            // status changes can affect pending/active counts
    } catch (err) {
      setStudentMsg(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });
});
