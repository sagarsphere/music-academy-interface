// Public student registration wizard.

// Courses sourced from https://academy.sevenstonestudio.com
// Used as fallback when the API is unreachable, and kept in sync with the DB seed.
const STATIC_COURSES = [
  { id: null, name: 'Music Production',                         level: 'Beginner to Intermediate', category: 'Music Production & Technology' },
  { id: null, name: 'Advanced Music Production & Film Scoring', level: 'Beginner to Advanced',     category: 'Music Production & Technology' },
  { id: null, name: 'Professional DJing',                       level: 'Beginner to Advanced',     category: 'Music Production & Technology' },
  { id: null, name: 'Music Foundation Training Programme',      level: 'Beginner to Intermediate', category: 'Performing Arts' },
  { id: null, name: 'Pro Guitarist',                            level: 'All Levels',               category: 'Performing Arts' },
  { id: null, name: 'Vocal Training',                           level: 'Beginner to Professional', category: 'Performing Arts' },
  { id: null, name: 'Music Theory',                             level: 'All Levels',               category: 'Music Theory' },
  { id: null, name: 'Composition & Songwriting',                level: 'Beginner to Advanced',     category: 'Music Theory' },
  { id: null, name: 'Arrangement & Orchestration',              level: 'Intermediate to Advanced', category: 'Music Theory' },
];

const rupees = (cents) => ((parseInt(cents, 10) || 0) / 100).toLocaleString('en-IN');

// Describe a course's fee plan, or null if unset.
// Uniform: { custom:false, count, per, total }. Custom: { custom:true, count, total, amounts:[...] }.
function emiInfo(c) {
  if (Array.isArray(c.emi_amounts) && c.emi_amounts.length) {
    const cents = c.emi_amounts.map((x) => parseInt(x, 10) || 0);
    if (cents.some((v) => v <= 0)) return null;
    const total = cents.reduce((a, b) => a + b, 0);
    return { custom: true, count: cents.length, total: rupees(total), amounts: cents.map(rupees) };
  }
  const count = parseInt(c.emi_count, 10) || 0;
  const cents = parseInt(c.emi_amount_cents, 10) || 0;
  if (count < 1 || cents <= 0) return null;
  return { custom: false, count, per: rupees(cents), total: rupees(cents * count) };
}

function renderCourses(courses) {
  const grouped = {};
  for (const c of courses) {
    const cat = c.category || 'Courses';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(c);
  }

  return Object.entries(grouped).map(([cat, list]) => `
    <div class="mb-6">
      <p class="font-label-md text-label-md text-on-surface-variant uppercase tracking-widest mb-3">${escapeHtml(cat)}</p>
      <div class="flex flex-col gap-3">
        ${list.map(c => {
          const emi = emiInfo(c);
          const emiText = emi
            ? (emi.custom
                ? `Variable EMI · ${emi.count} monthly installments · Total ₹${emi.total}`
                : `₹${emi.per} × ${emi.count} ${emi.count === 1 ? 'installment' : 'monthly installments'} · Total ₹${emi.total}`)
            : '';
          return `
          <label class="relative flex cursor-pointer rounded-lg border border-outline-variant bg-surface-container-lowest p-5 shadow-sm has-[:checked]:border-secondary has-[:checked]:ring-1 has-[:checked]:ring-secondary hover:bg-surface-container-low transition-colors">
            <input class="sr-only" name="course_id" type="radio" value="${c.id != null ? c.id : ''}"
              data-emi-custom="${emi && emi.custom ? '1' : ''}" data-emi-count="${emi ? emi.count : ''}" data-emi-per="${emi && !emi.custom ? emi.per : ''}" data-emi-total="${emi ? emi.total : ''}" data-emi-amounts="${emi && emi.custom ? escapeHtml(emi.amounts.join('|')) : ''}" data-course-name="${escapeHtml(c.name)}">
            <div class="flex flex-1 items-center justify-between gap-4">
              <div>
                <span class="block font-headline-md text-primary">${escapeHtml(c.name)}</span>
                <span class="mt-0.5 block text-body-md text-on-surface-variant">${escapeHtml(c.level || 'All Levels')}</span>
                ${emi ? `<span class="mt-2 inline-flex items-center gap-1.5 text-body-md text-secondary font-medium">
                  <span class="material-symbols-outlined" style="font-size:16px;">payments</span>${emiText}
                </span>` : ''}
              </div>
              ${c.schedule_day ? `<span class="shrink-0 inline-flex items-center rounded-full bg-secondary-container/30 px-2.5 py-0.5 text-label-md font-label-md text-on-secondary-container">${escapeHtml(c.schedule_day)}${c.schedule_time ? ' ' + escapeHtml(c.schedule_time) : ''}</span>` : ''}
            </div>
          </label>`;
        }).join('')}
      </div>
    </div>
  `).join('');
}

// Reflect the chosen course's fee plan in the payment summary panel.
function wireEmiSummary() {
  const panel = document.getElementById('emi-plan-summary');
  if (!panel) return;
  document.querySelectorAll('#course-options input[name="course_id"]').forEach(radio => {
    radio.addEventListener('change', () => {
      const { emiCustom, emiCount, emiPer, emiTotal, emiAmounts, courseName } = radio.dataset;
      const monthsWord = emiCount === '1' ? 'month' : 'months';
      const instWord = emiCount === '1' ? 'installment' : 'installments';

      if (emiCustom && emiAmounts) {
        const list = emiAmounts.split('|').map((a, i) => `
          <li class="flex justify-between gap-4 py-1 border-b border-outline-variant/30 last:border-0">
            <span class="text-on-surface-variant">Installment ${i + 1}<span class="text-on-surface-variant/60"> · month ${i + 1}</span></span>
            <span class="font-medium text-on-surface">₹${escapeHtml(a)}</span>
          </li>`).join('');
        panel.innerHTML = `
          <div class="flex items-start gap-3">
            <span class="material-symbols-outlined text-secondary">payments</span>
            <div class="w-full">
              <p class="font-label-md text-label-md text-on-surface-variant uppercase tracking-widest mb-1">Your Payment Plan — ${escapeHtml(courseName)}</p>
              <p class="font-headline-md text-headline-md text-primary">Variable EMI <span class="text-body-md text-on-surface-variant font-normal">· ${emiCount} ${instWord}</span></p>
              <ul class="mt-2 font-body-md text-body-md">${list}</ul>
              <p class="font-body-md text-body-md text-on-surface-variant mt-2">Total payable: <span class="font-semibold text-on-surface">₹${emiTotal}</span> over ${emiCount} ${monthsWord}. Each installment is invoiced as it is paid.</p>
            </div>
          </div>`;
        panel.classList.remove('hidden');
      } else if (emiCount && emiPer && emiTotal) {
        panel.innerHTML = `
          <div class="flex items-start gap-3">
            <span class="material-symbols-outlined text-secondary">payments</span>
            <div>
              <p class="font-label-md text-label-md text-on-surface-variant uppercase tracking-widest mb-1">Your Payment Plan — ${escapeHtml(courseName)}</p>
              <p class="font-headline-md text-headline-md text-primary">₹${emiPer} <span class="text-body-md text-on-surface-variant font-normal">per month × ${emiCount} ${instWord}</span></p>
              <p class="font-body-md text-body-md text-on-surface-variant mt-1">Total payable: <span class="font-semibold text-on-surface">₹${emiTotal}</span> over ${emiCount} ${monthsWord}. Each installment is invoiced as it is paid.</p>
            </div>
          </div>`;
        panel.classList.remove('hidden');
      } else {
        panel.innerHTML = `<p class="font-body-md text-body-md text-on-surface-variant">Fee details for <span class="font-medium text-on-surface">${escapeHtml(courseName || 'this course')}</span> will be shared by the academy.</p>`;
        panel.classList.remove('hidden');
      }
    });
  });
}

async function loadCourses() {
  const container = document.getElementById('course-options');

  // Always display STATIC_COURSES as the authoritative list.
  // Try to fetch DB rows to get real IDs (matched by name) so the form can submit.
  let dbByName = {};
  try {
    const data = await api.get('/courses');
    for (const c of (data.courses || [])) dbByName[c.name] = c;
  } catch (_err) {
    // Backend unreachable — courses will render but inputs will be disabled.
    container.innerHTML =
      renderCourses(STATIC_COURSES) +
      '<p class="mt-4 font-body-md" style="color:var(--color-error,#ba1a1a);">⚠ Could not reach the server. Course selection is unavailable right now.</p>';
    return;
  }

  const enriched = STATIC_COURSES.map(s => ({
    ...s,
    ...(dbByName[s.name] || {}),   // overlay real id, enrolled_count, capacity, schedule_*
    category: s.category,          // keep static category label
  }));

  container.innerHTML = renderCourses(enriched);
  wireEmiSummary();
}

document.addEventListener('DOMContentLoaded', () => {
  loadCourses();

  const form = document.getElementById('registration-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const body = {
      full_name: `${fd.get('firstName') || ''} ${fd.get('lastName') || ''}`.trim(),
      email: fd.get('email'),
      phone: fd.get('phone'),
      date_of_birth: fd.get('dob') || null,   // type="date" already returns YYYY-MM-DD
      guardian_name: fd.get('emergencyName') || null,
      instrument: fd.get('style') || null,
      course_id: fd.get('course_id') ? parseInt(fd.get('course_id'), 10) : null,
    };

    if (!fd.get('agree')) {
      alert('Please accept the terms and conditions.');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.classList.add('opacity-70');

    try {
      await api.post('/students/register', body);
      window.location.href = 'register-success.html';
    } catch (err) {
      alert(err.message || 'Registration failed');
      submitBtn.disabled = false;
      submitBtn.classList.remove('opacity-70');
    }
  });
});
