// Courses: list + add + edit

const container = () => document.getElementById('courses-container');

function courseCard(c) {
  return `
    <div class="bg-surface-container-lowest border border-outline-variant rounded-lg p-md shadow-sm">
      <div class="flex justify-between items-start mb-sm">
        <div class="flex items-center gap-sm">
          <div class="w-10 h-10 rounded-full bg-primary-container/20 flex items-center justify-center text-primary">
            <span class="material-symbols-outlined">queue_music</span>
          </div>
          <div>
            <h3 class="font-headline-md text-headline-md text-on-background text-lg">${escapeHtml(c.name)}</h3>
            <p class="font-label-md text-label-md text-on-surface-variant">${escapeHtml(c.level || 'All Levels')}</p>
          </div>
        </div>
        <div class="flex gap-xs">
          <button class="text-primary hover:text-primary-container" data-edit="${c.id}" title="Edit"><span class="material-symbols-outlined">edit</span></button>
          <button class="text-error hover:opacity-70" data-delete="${c.id}" title="Delete"><span class="material-symbols-outlined">delete</span></button>
        </div>
      </div>
      <div class="flex flex-wrap gap-2 mt-md text-sm text-on-surface-variant">
        <span class="px-2 py-1 bg-surface-container-low rounded-full border border-outline-variant">${escapeHtml(c.schedule_day || '—')} ${escapeHtml(c.schedule_time || '')}</span>
        <span class="px-2 py-1 bg-surface-container-low rounded-full border border-outline-variant">${escapeHtml(c.instructor || 'Unassigned')}</span>
        <span class="px-2 py-1 bg-surface-container-low rounded-full border border-outline-variant">${c.enrolled_count}/${c.capacity} enrolled</span>
      </div>
    </div>`;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function formMarkup(course) {
  const c = course || { name: '', level: '', instructor: '', schedule_day: 'Monday', schedule_time: '16:00', capacity: 20 };
  const selectedDays = new Set((c.schedule_day || '').split(',').map(s => s.trim()).filter(Boolean));
  const dayChecks = WEEKDAYS.map(d => `
    <label class="flex items-center gap-xs cursor-pointer text-sm">
      <input type="checkbox" class="schedule-day form-checkbox text-primary rounded border-outline-variant focus:ring-primary" value="${d}" ${selectedDays.has(d) ? 'checked' : ''}>
      <span>${d.slice(0, 3)}</span>
    </label>`).join('');
  return `
    <div class="bg-surface-container-lowest rounded-lg border border-outline-variant shadow-sm p-lg">
      <h3 class="font-headline-md text-headline-md text-on-background mb-md">${course ? 'Edit Course' : 'Add Course'}</h3>
      <form id="course-form" class="space-y-md">
        <input type="hidden" name="id" value="${course ? course.id : ''}">
        <div><label class="block text-sm mb-1">Name</label>
          <input name="name" required class="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2" value="${escapeHtml(c.name)}"></div>
        <div><label class="block text-sm mb-1">Level</label>
          <input name="level" class="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2" value="${escapeHtml(c.level || '')}"></div>
        <div><label class="block text-sm mb-1">Instructor</label>
          <input name="instructor" class="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2" value="${escapeHtml(c.instructor || '')}"></div>
        <div><label class="block text-sm mb-1">Days</label>
          <div class="flex flex-wrap gap-md bg-surface border border-outline-variant rounded-lg px-3 py-2">${dayChecks}</div></div>
        <div><label class="block text-sm mb-1">Time</label>
          <input name="schedule_time" type="time" class="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2" value="${escapeHtml(c.schedule_time || '')}"></div>
        <div><label class="block text-sm mb-1">Capacity</label>
          <input name="capacity" type="number" min="1" class="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2" value="${c.capacity || 20}"></div>
        <div class="flex justify-end gap-md pt-md border-t border-outline-variant">
          <button type="button" id="cancel-course" class="px-lg py-sm text-secondary border border-secondary rounded-lg">Cancel</button>
          <button type="submit" class="px-lg py-sm text-on-primary bg-primary rounded-lg shadow-sm hover:opacity-90">${course ? 'Save changes' : 'Add course'}</button>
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
      ${activeCourse !== undefined ? formMarkup(activeCourse) : '<div class="bg-surface-container-lowest rounded-lg border border-outline-variant p-lg text-on-surface-variant">Select a course to edit, or click "Add Course".</div>'}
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
  const form = document.getElementById('course-form');
  if (form) form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(form).entries());
    body.capacity = parseInt(body.capacity || '20', 10);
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
