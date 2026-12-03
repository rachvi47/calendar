# Tohnna Calendar
Run: `node server.js` → http://localhost:3000 (optional: `PORT=8080 API_KEY=secret node server.js`)

API (JSON): GET/POST /api/events, GET/PUT/DELETE /api/events/:id,
filters ?month=2026-12&from=&to=&category=&q=, GET /api/stats, /api/categories, /api/health, /api/export.ics
Event: { title, date:"YYYY-MM-DD", time:"HH:MM", category, notes }. With API_KEY set, writes need header x-api-key.
