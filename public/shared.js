// MathBench shared helpers
async function api(url, body, method) {
  const opts = { headers: {}, method: method || (body ? 'POST' : 'GET') };
  if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  const r = await fetch(url, opts);
  let data = {};
  try { data = await r.json(); } catch {}
  if (!r.ok) {
    if (r.status === 401 && url !== '/api/me' && url !== '/api/login') location.href = 'index.html';
    throw new Error(data.error || 'Something went wrong — try again');
  }
  return data;
}
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
// group subtype list -> { grade: { topic: [subtypes] } } preserving order
function groupSubtypes(subs) {
  const grades = new Map();
  for (const s of subs) {
    if (!grades.has(s.grade)) grades.set(s.grade, new Map());
    const topics = grades.get(s.grade);
    if (!topics.has(s.topic)) topics.set(s.topic, []);
    topics.get(s.topic).push(s);
  }
  return grades;
}
async function signOut() { await api('/api/logout', {}); location.href = 'index.html'; }
