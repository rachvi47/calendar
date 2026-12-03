const $ = id => document.getElementById(id), pad = n => String(n).padStart(2, '0');
const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const now = new Date(), today = key(now.getFullYear(), now.getMonth(), now.getDate());
let year = now.getFullYear(), month = now.getMonth(), selected = today, events = [], editing = null;
const CATS = ['meeting', 'work', 'personal', 'deadline', 'holiday'];

setTimeout(() => $('splash').classList.add('hide'), 2300);
CATS.forEach(c => { $('filter').add(new Option(c, c)); $('f-cat').add(new Option(c, c)); });
document.documentElement.dataset.theme = localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light');

async function api(url, opt) {
  const res = await fetch(url, opt), data = await res.json();
  if (!res.ok) throw new Error(data.error); return data;
}
async function refresh() {
  try {
    const p = new URLSearchParams({ q: $('search').value, category: $('filter').value });
    events = await api('/api/events?' + p);
    const s = await api('/api/stats');
    $('stats').textContent = `${s.total} events · ${s.upcoming} upcoming`; $('error').textContent = '';
  } catch (e) { $('error').textContent = 'Cannot reach API. Run: node server.js'; }
  render();
}
function render() {
  $('title').textContent = new Date(year, month).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  $('days').replaceChildren();
  for (let i = 0; i < new Date(year, month, 1).getDay(); i++) $('days').append(document.createElement('span'));
  for (let d = 1, n = new Date(year, month + 1, 0).getDate(); d <= n; d++) {
    const date = key(year, month, d), b = document.createElement('button'), ev = events.filter(e => e.date === date);
    b.className = 'day' + (date === today ? ' today' : '') + (date === selected ? ' active' : '');
    b.append(d);
    ev.slice(0, 2).forEach(e => { const c = document.createElement('span'); c.className = 'chip ' + e.category; c.textContent = e.title; b.append(c); });
    if (ev.length > 2) { const m = document.createElement('span'); m.className = 'chip'; m.style.color = 'var(--mu)'; m.textContent = `+${ev.length - 2} more`; b.append(m); }
    b.onclick = () => { selected = date; resetForm(); render(); };
    $('days').append(b);
  }
  $('selected').textContent = new Date(selected + 'T00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  $('list').replaceChildren(...events.filter(e => e.date === selected).map(e => {
    const li = document.createElement('li'), t = document.createElement('div');
    t.innerHTML = '<b></b><small></small>'; t.firstChild.textContent = e.title;
    t.lastChild.textContent = `${e.time || 'All day'} · ${e.category}${e.notes ? ' · ' + e.notes : ''}`;
    const ed = document.createElement('button'), del = document.createElement('button'), box = document.createElement('div');
    ed.textContent = 'Edit'; del.textContent = 'Delete'; del.className = 'del';
    ed.onclick = () => { editing = e.id; $('f-title').value = e.title; $('f-time').value = e.time; $('f-cat').value = e.category; $('f-notes').value = e.notes; $('f-save').textContent = 'Save'; $('f-cancel').hidden = false; };
    del.onclick = () => change(`/api/events/${e.id}`, { method: 'DELETE' });
    box.append(ed, del); li.append(t, box); return li;
  }));
}
function resetForm() { editing = null; $('form').reset(); $('f-save').textContent = 'Add event'; $('f-cancel').hidden = true; }
async function change(url, opt) {
  try { await api(url, opt); await refresh(); return true; }
  catch (e) { $('error').textContent = e.message; return false; }
}
function move(step) { const d = new Date(year, month + step, 1); year = d.getFullYear(); month = d.getMonth(); selected = key(year, month, 1); resetForm(); render(); }

$('prev').onclick = () => move(-1); $('next').onclick = () => move(1);
$('today').onclick = () => { year = now.getFullYear(); month = now.getMonth(); selected = today; render(); };
$('f-cancel').onclick = resetForm;
$('search').oninput = $('filter').onchange = refresh;
$('theme').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; localStorage.setItem('theme', t); };
$('form').onsubmit = async e => {
  e.preventDefault();
  const data = { title: $('f-title').value, date: selected, time: $('f-time').value, category: $('f-cat').value, notes: $('f-notes').value };
  if (await change(editing ? `/api/events/${editing}` : '/api/events', { method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })) resetForm();
};
document.onkeydown = e => {
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.key === '/') { e.preventDefault(); $('search').focus(); }
  if (e.key === 'ArrowLeft') move(-1); if (e.key === 'ArrowRight') move(1); if (e.key === 't') $('today').click();
};
refresh();
