// Courses: list + add + edit

const container = () => document.getElementById('courses-container');

const rupees = (cents) => (cents / 100).toLocaleString('en-IN');

// True when the course uses custom per-installment amounts.
function hasCustomEmi(c) {
  return Array.isArray(c.emi_amounts) && c.emi_amounts.length > 0;
}

// Human-readable fee plan. Uniform: "₹2,000 × 6 = ₹12,000". Custom: "Custom · 4
// installments · Total ₹14,000". Returns '' when no plan is set.
function emiSummary(c) {
  if (hasCustomEmi(c)) {
    const total = c.emi_amounts.reduce((a, b) => a + (parseInt(b, 10) || 0), 0);
    const n = c.emi_amounts.length;
    return `Custom · ${n} ${n === 1 ? 'installment' : 'installments'} · Total ₹${rupees(total)}`;
  }
  const count = parseInt(c.emi_count, 10) || 0;
  const cents = parseInt(c.emi_amount_cents, 10) || 0;
  if (count < 1 || cents <= 0) return '';
  return `₹${rupees(cents)} × ${count} ${count === 1 ? 'installment' : 'installments'} = ₹${rupees(cents * count)}`;
}

function courseCard(c) {
  const full = c.enrolled_count >= c.capacity;
  return `
    <div class="group bg-surface-container-lowest border border-outline-variant rounded-xl p-md shadow-sm hover:shadow-md hover:border-primary/40 transition-all">
      <div class="flex justify-between items-start gap-sm mb-sm">
        <div class="flex items-center gap-sm min-w-0">
          <div class="w-9 h-9 rounded-full bg-primary-container/20 flex items-center justify-center text-primary shrink-0">
            <span class="material-symbols-outlined" style="font-size:18px;">queue_music</span>
          </div>
          <div class="min-w-0">
            <h3 class="font-body-md text-[14px] font-semibold text-on-background leading-snug truncate">${escapeHtml(c.name)}</h3>
            <p class="font-label-md text-label-md text-on-surface-variant">${escapeHtml(c.level || 'All Levels')}</p>
          </div>
        </div>
        <div class="flex gap-xs shrink-0">
          <button class="p-1 rounded-lg text-primary hover:bg-primary-container/20 transition-colors" data-edit="${c.id}" title="Edit">
            <span class="material-symbols-outlined" style="font-size:18px;">edit</span>
          </button>
          <button class="p-1 rounded-lg text-error hover:bg-error-container/40 transition-colors" data-delete="${c.id}" title="Delete">
            <span class="material-symbols-outlined" style="font-size:18px;">delete</span>
          </button>
        </div>
      </div>
      <div class="flex flex-wrap gap-1.5 mt-sm">
        ${c.schedule_day ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface-container-low border border-outline-variant text-on-surface-variant">${escapeHtml(c.schedule_day)}${c.schedule_time ? ' · ' + escapeHtml(c.schedule_time) : ''}</span>` : ''}
        ${c.instructor ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-surface-container-low border border-outline-variant text-on-surface-variant">${escapeHtml(c.instructor)}</span>` : ''}
        <span class="px-2 py-0.5 rounded-full text-[11px] font-medium border ${full ? 'bg-error-container/30 text-error border-error/30' : 'bg-surface-container-low text-on-surface-variant border-outline-variant'}">${c.enrolled_count}/${c.capacity} enrolled</span>
      </div>
      ${emiSummary(c) ? `<div class="mt-sm flex items-center gap-1.5 text-[12px] text-primary font-medium">
        <span class="material-symbols-outlined" style="font-size:16px;">payments</span>${emiSummary(c)}
      </div>` : ''}
    </div>`;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function formMarkup(course) {
  const c = course || { name: '', level: '', instructor: '', schedule_day: '', schedule_time: '', capacity: 20, emi_count: 1, emi_amount_cents: 0 };
  const custom = hasCustomEmi(c);
  const emiCount = custom ? c.emi_amounts.length : (parseInt(c.emi_count, 10) || 1);
  const emiAmount = (parseInt(c.emi_amount_cents, 10) || 0) / 100;
  const selectedDays = new Set((c.schedule_day || '').split(',').map(s => s.trim()).filter(Boolean));

  const dayPills = WEEKDAYS.map(d => `
    <label class="inline-flex items-center justify-center cursor-pointer select-none rounded-full px-3 py-1.5 border font-label-md text-label-md transition-colors bg-surface border-outline-variant text-on-surface-variant hover:border-primary hover:text-primary has-[:checked]:bg-primary has-[:checked]:text-on-primary has-[:checked]:border-primary">
      <input type="checkbox" class="schedule-day sr-only" value="${d}" ${selectedDays.has(d) ? 'checked' : ''}>
      ${d.slice(0, 3)}
    </label>`).join('');

  const field = 'w-full bg-surface border border-outline-variant rounded-lg px-md py-sm font-body-md text-body-md text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors';

  return `
    <div class="bg-surface-container-lowest rounded-xl border border-outline-variant shadow-sm overflow-hidden">
      <div class="flex items-center gap-sm px-lg py-md border-b border-outline-variant bg-surface-container-low/60">
        <span class="material-symbols-outlined text-primary">${course ? 'edit' : 'add_circle'}</span>
        <h3 class="font-headline-md text-headline-md text-on-background">${course ? 'Edit Course' : 'Add New Course'}</h3>
      </div>

      <form id="course-form" class="p-lg space-y-lg">
        <input type="hidden" name="id" value="${course ? course.id : ''}">

        <div class="space-y-md">
          <p class="font-label-md text-label-md text-on-surface-variant uppercase tracking-widest">Basic Info</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div class="space-y-xs">
              <label class="font-label-md text-label-md text-on-surface-variant block">Course Name <span class="text-error">*</span></label>
              <input name="name" required placeholder="e.g. Vocal Training" class="${field}" value="${escapeHtml(c.name)}">
            </div>
            <div class="space-y-xs">
              <label class="font-label-md text-label-md text-on-surface-variant block">Level</label>
              <input name="level" placeholder="e.g. Beginner to Advanced" class="${field}" value="${escapeHtml(c.level || '')}">
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div class="space-y-xs">
              <label class="font-label-md text-label-md text-on-surface-variant block">Instructor</label>
              <input name="instructor" placeholder="e.g. Ravi Shankar" class="${field}" value="${escapeHtml(c.instructor || '')}">
            </div>
            <div class="space-y-xs">
              <label class="font-label-md text-label-md text-on-surface-variant block">Max Capacity</label>
              <input name="capacity" type="number" min="1" max="500" placeholder="20" class="${field}" value="${c.capacity || 20}">
            </div>
          </div>
        </div>

        <div class="space-y-md rounded-xl bg-surface-container-low border border-outline-variant/60 p-md">
          <p class="font-label-md text-label-md text-on-surface-variant uppercase tracking-widest">Schedule</p>
          <div class="space-y-xs">
            <label class="font-label-md text-label-md text-on-surface-variant block">Class Days</label>
            <div class="flex flex-wrap gap-sm">${dayPills}</div>
          </div>
          <div class="space-y-xs">
            <label class="font-label-md text-label-md text-on-surface-variant block">Start Time</label>
            <input name="schedule_time" type="time"
              class="bg-surface border border-outline-variant rounded-lg px-md py-sm font-body-md text-body-md text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
              value="${escapeHtml(c.schedule_time || '')}">
          </div>
        </div>

        <div class="space-y-md rounded-xl bg-surface-container-low border border-outline-variant/60 p-md">
          <p class="font-label-md text-label-md text-on-surface-variant uppercase tracking-widest">Fee Plan (EMI)</p>
          <p class="font-body-md text-[12px] text-on-surface-variant/80 -mt-xs">Shown to students during registration as the monthly payment schedule.</p>

          <div class="inline-flex rounded-lg border border-outline-variant overflow-hidden">
            <label class="cursor-pointer">
              <input type="radio" name="emi_mode" value="uniform" class="sr-only peer" ${custom ? '' : 'checked'}>
              <span class="block px-md py-xs font-label-md text-label-md text-on-surface-variant peer-checked:bg-primary peer-checked:text-on-primary transition-colors">Same amount</span>
            </label>
            <label class="cursor-pointer border-l border-outline-variant">
              <input type="radio" name="emi_mode" value="custom" class="sr-only peer" ${custom ? 'checked' : ''}>
              <span class="block px-md py-xs font-label-md text-label-md text-on-surface-variant peer-checked:bg-primary peer-checked:text-on-primary transition-colors">Custom per installment</span>
            </label>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div class="space-y-xs">
              <label class="font-label-md text-label-md text-on-surface-variant block">Number of Installments</label>
              <input name="emi_count" id="emi-count" type="number" min="1" max="60" placeholder="e.g. 6" class="${field}" value="${emiCount}">
            </div>
            <div class="space-y-xs" id="emi-uniform-wrap">
              <label class="font-label-md text-label-md text-on-surface-variant block">Amount per Installment (₹)</label>
              <input name="emi_amount" id="emi-amount" type="number" min="0" step="0.01" placeholder="e.g. 2000" class="${field}" value="${emiAmount || ''}">
            </div>
          </div>

          <div id="emi-custom-wrap" class="space-y-xs ${custom ? '' : 'hidden'}">
            <label class="font-label-md text-label-md text-on-surface-variant block">Amount per Installment (₹)</label>
            <div id="emi-custom-rows" class="grid grid-cols-2 sm:grid-cols-3 gap-sm"></div>
          </div>
          <input type="hidden" id="emi-initial-amounts" value="${custom ? c.emi_amounts.map(x => (parseInt(x,10)||0)/100).join(',') : ''}">

          <p id="emi-preview" class="font-body-md text-[13px] text-primary font-medium min-h-[18px]"></p>
        </div>

        <div class="flex justify-end gap-sm pt-xs border-t border-outline-variant">
          <button type="button" id="cancel-course"
            class="px-lg py-sm font-label-md text-label-md text-secondary border border-secondary rounded-lg hover:bg-secondary-container/20 transition-colors">
            Cancel
          </button>
          <button type="submit"
            class="flex items-center gap-xs px-lg py-sm font-label-md text-label-md text-on-primary bg-primary rounded-lg shadow-sm hover:opacity-90 active:scale-95 transition-all">
            <span class="material-symbols-outlined" style="font-size:17px;">${course ? 'save' : 'add'}</span>
            ${course ? 'Save Changes' : 'Add Course'}
          </button>
        </div>
      </form>
    </div>`;
}

let courses = [];

function render(activeCourse) {
  container().innerHTML = `
    <div class="lg:col-span-1 flex flex-col gap-md">
      ${courses.length ? courses.map(courseCard).join('') : '<p class="text-on-surface-variant">No courses yet.</p>'}
      <button id="new-course" class="bg-primary text-on-primary py-3 rounded-lg font-medium hover:opacity-90 flex items-center justify-center gap-sm"><span class="material-symbols-outlined">add</span> Add Course</button>
    </div>
    <div class="lg:col-span-2">
      ${activeCourse !== undefined ? formMarkup(activeCourse) : `
        <div class="bg-surface-container-lowest rounded-xl border border-outline-variant border-dashed p-xl flex flex-col items-center justify-center text-center gap-sm min-h-[220px]">
          <span class="material-symbols-outlined text-on-surface-variant/50" style="font-size:40px;">edit_note</span>
          <p class="font-body-md text-body-md text-on-surface-variant">Select a course to edit,<br>or click <strong>Add Course</strong> below.</p>
        </div>`}
    </div>`;
  wireForm();
}

function wireForm() {
  document.querySelectorAll('[data-edit]').forEach(el => el.addEventListener('click', () => {
    const id = parseInt(el.dataset.edit, 10);
    render(courses.find(c => c.id === id));
  }));
  document.querySelectorAll('[data-delete]').forEach(el => el.addEventListener('click', async () => {
    const id = parseInt(el.dataset.delete, 10);
    if (!confirm('Delete this course?')) return;
    try {
      await api.del('/courses/' + id);
      await load();
    } catch (err) { alert(err.message); }
  }));
  const newBtn = document.getElementById('new-course');
  if (newBtn) newBtn.addEventListener('click', () => render(null));
  const cancel = document.getElementById('cancel-course');
  if (cancel) cancel.addEventListener('click', () => render());
  // --- EMI fee plan: uniform vs custom per-installment amounts ---
  const emiCountEl = document.getElementById('emi-count');
  const emiAmountEl = document.getElementById('emi-amount');
  const emiPreview = document.getElementById('emi-preview');
  const uniformWrap = document.getElementById('emi-uniform-wrap');
  const customWrap = document.getElementById('emi-custom-wrap');
  const customRows = document.getElementById('emi-custom-rows');
  const initialAmounts = (document.getElementById('emi-initial-amounts')?.value || '')
    .split(',').map(s => s.trim()).filter(Boolean).map(Number);
  const inputCls = 'w-full bg-surface border border-outline-variant rounded-lg px-sm py-sm font-body-md text-body-md text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors';

  const emiMode = () => (document.querySelector('input[name="emi_mode"]:checked') || {}).value || 'uniform';

  // Render one ₹ input per installment, preserving values already entered.
  function renderCustomRows() {
    if (!customRows) return;
    const count = Math.max(1, Math.min(60, parseInt(emiCountEl.value, 10) || 1));
    const existing = Array.from(customRows.querySelectorAll('input')).map(i => i.value);
    customRows.innerHTML = Array.from({ length: count }, (_, idx) => {
      const val = existing[idx] != null && existing[idx] !== '' ? existing[idx]
        : (initialAmounts[idx] != null ? initialAmounts[idx] : '');
      return `<div class="space-y-xs">
        <label class="font-label-md text-label-md text-on-surface-variant/80 block">Installment ${idx + 1}</label>
        <input type="number" min="0" step="0.01" class="emi-amount-input ${inputCls}" placeholder="₹" value="${val}">
      </div>`;
    }).join('');
    customRows.querySelectorAll('.emi-amount-input').forEach(i => i.addEventListener('input', updateEmiPreview));
  }

  function syncEmiMode() {
    const custom = emiMode() === 'custom';
    if (uniformWrap) uniformWrap.classList.toggle('hidden', custom);
    if (customWrap) customWrap.classList.toggle('hidden', !custom);
    if (custom) renderCustomRows();
    updateEmiPreview();
  }

  function customAmountsCents() {
    return Array.from(customRows.querySelectorAll('.emi-amount-input'))
      .map(i => Math.round((parseFloat(i.value) || 0) * 100));
  }

  function updateEmiPreview() {
    if (!emiPreview) return;
    let text = '';
    if (emiMode() === 'custom') {
      const cents = customAmountsCents();
      text = cents.every(v => v > 0) && cents.length
        ? emiSummary({ emi_amounts: cents })
        : '';
      emiPreview.textContent = text ? 'Plan: ' + text : 'Enter an amount for every installment.';
    } else {
      text = emiSummary({
        emi_count: parseInt(emiCountEl.value, 10) || 0,
        emi_amount_cents: Math.round((parseFloat(emiAmountEl.value) || 0) * 100),
      });
      emiPreview.textContent = text ? 'Plan: ' + text : 'Leave amount at 0 for a free / no-EMI course.';
    }
  }

  if (emiCountEl) {
    emiCountEl.addEventListener('input', () => { if (emiMode() === 'custom') renderCustomRows(); updateEmiPreview(); });
    if (emiAmountEl) emiAmountEl.addEventListener('input', updateEmiPreview);
    document.querySelectorAll('input[name="emi_mode"]').forEach(r => r.addEventListener('change', syncEmiMode));
    syncEmiMode();
  }

  const form = document.getElementById('course-form');
  if (form) form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(form).entries());
    body.capacity = parseInt(body.capacity || '20', 10);
    delete body.emi_mode;
    delete body.emi_amount;
    if (emiMode() === 'custom') {
      const cents = customAmountsCents();
      if (!cents.length || cents.some(v => v <= 0)) { alert('Enter a positive amount for every installment.'); return; }
      body.emi_amounts = cents;
      body.emi_count = cents.length;
      body.emi_amount_cents = cents[0];
    } else {
      // Uniform plan: per-installment rupees -> integer cents; clear any custom plan.
      body.emi_count = Math.max(1, parseInt(body.emi_count || '1', 10));
      body.emi_amount_cents = Math.round((parseFloat(emiAmountEl ? emiAmountEl.value : '0') || 0) * 100);
      body.emi_amounts = null;
    }
    // Schedule days come from checkboxes (no form name) — collect into a comma list.
    const days = Array.from(form.querySelectorAll('.schedule-day:checked')).map(c => c.value);
    if (!days.length) { alert('Select at least one schedule day.'); return; }
    body.schedule_day = days.join(',');
    const id = body.id;
    delete body.id;
    try {
      if (id) await api.patch('/courses/' + id, body);
      else await api.post('/courses', body);
      await load();
    } catch (err) { alert(err.message); }
  });
}

async function load() {
  try {
    const data = await api.get('/courses');
    courses = data.courses;
    render();
  } catch (err) {
    container().innerHTML = `<div class="lg:col-span-3 text-error">${escapeHtml(err.message)}</div>`;
  }
}

document.addEventListener('DOMContentLoaded', load);
