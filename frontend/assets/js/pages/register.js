// Public student registration wizard.

// Convert a dd/mm/yyyy string to an ISO yyyy-mm-dd date, or null if it isn't a
// real calendar date (rejects e.g. 32/13/2020).
function dmyToISO(str) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((str || '').trim());
  if (!m) return null;
  const day = +m[1], month = +m[2], year = +m[3];
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

async function loadCourses() {
  const container = document.getElementById('course-options');
  try {
    const data = await api.get('/courses');
    if (!data.courses.length) {
      container.innerHTML = '<p class="text-on-surface-variant">No courses available yet. Please check back soon.</p>';
      return;
    }
    container.innerHTML = data.courses.map(c => `
      <label class="relative flex cursor-pointer rounded-lg border border-outline-variant bg-surface-container-lowest p-6 shadow-sm has-[:checked]:border-secondary has-[:checked]:ring-1 has-[:checked]:ring-secondary hover:bg-surface-container-low transition-colors">
        <input class="sr-only" name="course_id" type="radio" value="${c.id}" required>
        <div class="flex flex-1">
          <div class="flex flex-col">
            <span class="block text-body-lg font-headline-md text-primary">${escapeHtml(c.name)}</span>
            <span class="mt-1 text-body-md text-on-surface-variant">${escapeHtml(c.level || 'All levels')} • ${escapeHtml(c.instructor || 'Faculty')}</span>
            <div class="mt-4 flex flex-wrap gap-2">
              <span class="inline-flex items-center rounded-full bg-secondary-container/30 px-2.5 py-0.5 text-label-md font-label-md text-on-secondary-container">${escapeHtml(c.schedule_day || 'TBD')} ${escapeHtml(c.schedule_time || '')}</span>
              <span class="inline-flex items-center rounded-full bg-secondary-container/30 px-2.5 py-0.5 text-label-md font-label-md text-on-secondary-container">${c.enrolled_count}/${c.capacity} enrolled</span>
            </div>
          </div>
        </div>
      </label>
    `).join('');
  } catch (err) {
    container.innerHTML = `<p class="text-error">Failed to load courses: ${escapeHtml(err.message)}</p>`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  loadCourses();

  // Reject impossible dates (the pattern only checks shape, not the calendar).
  const dob = document.getElementById('dob');
  if (dob) {
    dob.addEventListener('input', () => {
      const v = dob.value.trim();
      dob.setCustomValidity(v && dmyToISO(v) === null ? 'Enter a valid date as dd/mm/yyyy' : '');
    });
  }

  const form = document.getElementById('registration-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const body = {
      full_name: `${fd.get('firstName') || ''} ${fd.get('lastName') || ''}`.trim(),
      email: fd.get('email'),
      phone: fd.get('phone'),
      date_of_birth: dmyToISO(fd.get('dob')),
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
