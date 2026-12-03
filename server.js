const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORT = process.env.PORT || 3000, API_KEY = process.env.API_KEY || '';
const DB = path.join(__dirname, 'events.json'), PUB = path.join(__dirname, 'public');
const CATS = ['meeting', 'work', 'personal', 'deadline', 'holiday'];
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

const load = () => { try { return JSON.parse(fs.readFileSync(DB, 'utf8')); } catch { return []; } };
const save = ev => { fs.writeFileSync(DB + '.tmp', JSON.stringify(ev, null, 2)); fs.renameSync(DB + '.tmp', DB); };
const send = (res, code, data, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type + '; charset=utf-8' });
  res.end(type === 'application/json' ? JSON.stringify(data) : data);
};
const body = req => new Promise(r => {
  let b = ''; req.on('data', c => { b += c; if (b.length > 20000) req.destroy(); });
  req.on('end', () => { try { r(JSON.parse(b)); } catch { r(null); } });
});
function clean(b) {
  if (!b || typeof b.title !== 'string' || !b.title.trim()) return 'title is required';
  const d = new Date(b.date + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date) || isNaN(d) || d.toISOString().slice(0, 10) !== b.date) return 'date must be a real YYYY-MM-DD';
  if (b.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)) return 'time must be HH:MM';
  if (b.category && !CATS.includes(b.category)) return 'category must be one of: ' + CATS.join(', ');
  return { title: b.title.trim().slice(0, 100), date: b.date, time: b.time || '', category: b.category || 'work', notes: String(b.notes || '').slice(0, 500) };
}
const sort = ev => ev.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
function ics(events) {
  const esc = s => s.replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const f = e => e.date.replace(/-/g, '') + (e.time ? 'T' + e.time.replace(':', '') + '00' : '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tohnna Corporation//Calendar//EN'];
  for (const e of events) lines.push('BEGIN:VEVENT', 'UID:' + e.id + '@tohnna', 'DTSTAMP:20260101T000000Z',
    (e.time ? 'DTSTART:' : 'DTSTART;VALUE=DATE:') + f(e), 'SUMMARY:' + esc(e.title), 'CATEGORIES:' + e.category,
    'DESCRIPTION:' + esc(e.notes), 'END:VEVENT');
  return lines.concat('END:VCALENDAR').join('\r\n');
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x'), p = url.pathname;
    if (p === '/api/health') return send(res, 200, { status: 'ok', service: 'Tohnna Calendar', time: new Date().toISOString() });
    if (p.startsWith('/api/')) {
      if (API_KEY && req.method !== 'GET' && req.headers['x-api-key'] !== API_KEY) return send(res, 401, { error: 'Invalid API key' });
      const events = load();
      if (p === '/api/categories') return send(res, 200, CATS);
      if (p === '/api/export.ics') return send(res, 200, ics(sort(events)), 'text/calendar');
      if (p === '/api/stats') {
        const by = {}; events.forEach(e => by[e.category] = (by[e.category] || 0) + 1);
        const t = new Date().toISOString().slice(0, 10);
        return send(res, 200, { total: events.length, upcoming: events.filter(e => e.date >= t).length, byCategory: by });
      }
      const m = p.match(/^\/api\/events(?:\/([\w-]+))?$/);
      if (!m) return send(res, 404, { error: 'Unknown API route' });
      const id = m[1];
      if (req.method === 'GET') {
        if (id) { const e = events.find(x => x.id === id); return e ? send(res, 200, e) : send(res, 404, { error: 'Event not found' }); }
        const { month, from, to, category, q } = Object.fromEntries(url.searchParams);
        let r = events;
        if (month) r = r.filter(e => e.date.startsWith(month));
        if (from) r = r.filter(e => e.date >= from);
        if (to) r = r.filter(e => e.date <= to);
        if (category) r = r.filter(e => e.category === category);
        if (q) r = r.filter(e => (e.title + ' ' + e.notes).toLowerCase().includes(q.toLowerCase()));
        return send(res, 200, sort(r));
      }
      if (req.method === 'POST' && !id || req.method === 'PUT' && id) {
        const v = clean(await body(req));
        if (typeof v === 'string') return send(res, 400, { error: v });
        if (id) {
          const i = events.findIndex(x => x.id === id);
          if (i < 0) return send(res, 404, { error: 'Event not found' });
          events[i] = { id, ...v }; save(events); return send(res, 200, events[i]);
        }
        const e = { id: crypto.randomUUID(), ...v }; events.push(e); save(events); return send(res, 201, e);
      }
      if (req.method === 'DELETE' && id) {
        const rest = events.filter(x => x.id !== id);
        if (rest.length === events.length) return send(res, 404, { error: 'Event not found' });
        save(rest); return send(res, 200, { deleted: id });
      }
      return send(res, 405, { error: 'Method not allowed' });
    }
    const file = path.join(PUB, p === '/' ? 'index.html' : p);
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, { error: 'Not found' });
    send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || 'application/octet-stream');
  } catch (e) { console.error(e); send(res, 500, { error: 'Server error' }); }
}).listen(PORT, () => console.log(`Tohnna Calendar running at http://localhost:${PORT}`));
