// MathBench server
const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const db = require('./db');
const { SUBTYPES, byKey, generate, checkAnswer } = require('./generators');

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Sessions (signed cookie tokens) ----------
const SECRET_FILE = path.join(process.env.DATA_DIR || __dirname, '.secret');
let SECRET = process.env.SESSION_SECRET;
if (!SECRET) {
  if (fs.existsSync(SECRET_FILE)) SECRET = fs.readFileSync(SECRET_FILE, 'utf8');
  else { SECRET = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(SECRET_FILE, SECRET); }
}
function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return body + '.' + sig;
}
function verify(token) {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expect = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (p.exp < Date.now()) return null;
    return p;
  } catch { return null; }
}
function setSession(res, role, id, name) {
  const token = sign({ role, id, name, exp: Date.now() + 1000 * 60 * 60 * 24 * 30 });
  res.cookie('mb_session', token, { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 24 * 30 });
}
function auth(role) {
  return (req, res, next) => {
    const s = verify(req.cookies.mb_session);
    if (!s || (role && s.role !== role)) return res.status(401).json({ error: 'Not signed in' });
    req.session = s;
    next();
  };
}

// ---------- Auth routes ----------
app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'Enter a username and password' });
  const t = db.prepare('SELECT * FROM teachers WHERE username = ?').get(username.trim());
  if (t && bcrypt.compareSync(password, t.pass_hash)) {
    setSession(res, 'teacher', t.id, t.name);
    return res.json({ role: 'teacher', name: t.name });
  }
  const st = db.prepare('SELECT * FROM students WHERE username = ?').get(username.trim().toLowerCase());
  if (st && bcrypt.compareSync(password, st.pass_hash)) {
    setSession(res, 'student', st.id, st.name);
    return res.json({ role: 'student', name: st.name });
  }
  res.status(401).json({ error: 'That username and password don\u2019t match an account' });
});
app.post('/api/logout', (req, res) => { res.clearCookie('mb_session'); res.json({ ok: true }); });
app.get('/api/me', (req, res) => {
  const s = verify(req.cookies.mb_session);
  res.json(s ? { role: s.role, id: s.id, name: s.name } : { role: null });
});
app.post('/api/teacher/password', auth('teacher'), (req, res) => {
  const { password } = req.body || {};
  if (!password || password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  db.prepare('UPDATE teachers SET pass_hash = ? WHERE id = ?').run(bcrypt.hashSync(password, 10), req.session.id);
  res.json({ ok: true });
});

// ---------- Topic library ----------
app.get('/api/subtypes', auth(), (req, res) => {
  res.json(SUBTYPES.map(s => ({ key: s.key, grade: s.grade, topic: s.topic, name: s.name, answerType: s.answerType })));
});

// ---------- Roster ----------
app.get('/api/teacher/students', auth('teacher'), (req, res) => {
  res.json(db.prepare('SELECT id, name, username, period FROM students ORDER BY period, name').all());
});
app.post('/api/teacher/students', auth('teacher'), (req, res) => {
  const { name, username, password, period } = req.body || {};
  if (!name || !username || !password) return res.status(400).json({ error: 'Name, username, and password are required' });
  try {
    const info = db.prepare('INSERT INTO students (name, username, pass_hash, period) VALUES (?, ?, ?, ?)')
      .run(name.trim(), username.trim().toLowerCase(), bcrypt.hashSync(password, 10), (period || '').trim());
    res.json({ id: Number(info.lastInsertRowid) });
  } catch (e) {
    res.status(400).json({ error: 'That username is already taken' });
  }
});
app.post('/api/teacher/students/:id/password', auth('teacher'), (req, res) => {
  const { password } = req.body || {};
  if (!password) return res.status(400).json({ error: 'Enter a new password' });
  db.prepare('UPDATE students SET pass_hash = ? WHERE id = ?').run(bcrypt.hashSync(password, 10), req.params.id);
  res.json({ ok: true });
});
app.delete('/api/teacher/students/:id', auth('teacher'), (req, res) => {
  const id = req.params.id;
  db.prepare('DELETE FROM students WHERE id = ?').run(id);
  db.prepare('DELETE FROM mastery WHERE student_id = ?').run(id);
  db.prepare('DELETE FROM student_topics WHERE student_id = ?').run(id);
  db.prepare('DELETE FROM attempts WHERE student_id = ?').run(id);
  db.prepare('DELETE FROM quiz_questions WHERE student_id = ?').run(id);
  db.prepare('DELETE FROM pending_problems WHERE student_id = ?').run(id);
  res.json({ ok: true });
});

// ---------- Mastery ----------
function masteryMap() {
  const rows = db.prepare('SELECT * FROM mastery').all();
  const m = {};
  for (const r of rows) (m[r.student_id] ||= {})[r.subtype_key] = { mastered: !!r.mastered, streak: r.streak };
  return m;
}
app.get('/api/teacher/mastery', auth('teacher'), (req, res) => res.json(masteryMap()));
app.post('/api/teacher/mastery/toggle', auth('teacher'), (req, res) => {
  const { studentId, subtypeKey, mastered } = req.body || {};
  if (!byKey[subtypeKey]) return res.status(400).json({ error: 'Unknown topic' });
  db.prepare(`INSERT INTO mastery (student_id, subtype_key, mastered, streak, updated_at)
              VALUES (?, ?, ?, ?, datetime('now'))
              ON CONFLICT(student_id, subtype_key)
              DO UPDATE SET mastered = excluded.mastered, streak = excluded.streak, updated_at = datetime('now')`)
    .run(studentId, subtypeKey, mastered ? 1 : 0, mastered ? 3 : 0);
  res.json({ ok: true });
});
function recordQuizMastery(studentId, subtypeKey, correct) {
  const row = db.prepare('SELECT * FROM mastery WHERE student_id = ? AND subtype_key = ?').get(studentId, subtypeKey);
  let streak = correct ? ((row ? row.streak : 0) + 1) : 0;
  let mastered = row ? row.mastered : 0;
  if (streak >= 3) mastered = 1;
  if (!correct && !row) mastered = 0;
  db.prepare(`INSERT INTO mastery (student_id, subtype_key, mastered, streak, updated_at)
              VALUES (?, ?, ?, ?, datetime('now'))
              ON CONFLICT(student_id, subtype_key)
              DO UPDATE SET mastered = excluded.mastered, streak = excluded.streak, updated_at = datetime('now')`)
    .run(studentId, subtypeKey, mastered, streak);
}

// ---------- Assignments (teacher) ----------
app.get('/api/teacher/assignments', auth('teacher'), (req, res) => {
  res.json(db.prepare('SELECT * FROM assignments ORDER BY id DESC').all());
});
app.post('/api/teacher/assignments/homework', auth('teacher'), (req, res) => {
  const { title, penalty, pointsRequired, part1, part2 } = req.body || {};
  if (!title) return res.status(400).json({ error: 'Give the assignment a title' });
  if (![0, 0.25, 0.5, 1].includes(penalty)) return res.status(400).json({ error: 'Penalty must be 0, 0.25, 0.5, or 1' });
  const pr = parseInt(pointsRequired, 10);
  if (!(pr >= 1 && pr <= 20)) return res.status(400).json({ error: 'Points required must be 1\u201320' });
  if (!Array.isArray(part1)) return res.status(400).json({ error: 'Missing Part 1 topics' });
  const info = db.prepare('INSERT INTO assignments (kind, title, penalty, points_required) VALUES (?, ?, ?, ?)')
    .run('homework', title.trim(), penalty, pr);
  const id = Number(info.lastInsertRowid);
  const insT = db.prepare('INSERT OR IGNORE INTO assignment_topics (assignment_id, subtype_key) VALUES (?, ?)');
  for (const k of part1) if (byKey[k]) insT.run(id, k);
  const insS = db.prepare('INSERT OR IGNORE INTO student_topics (assignment_id, student_id, subtype_key) VALUES (?, ?, ?)');
  if (part2 && typeof part2 === 'object') {
    for (const [sid, keys] of Object.entries(part2))
      for (const k of (keys || [])) if (byKey[k]) insS.run(id, parseInt(sid, 10), k);
  }
  res.json({ id });
});
// Suggest 5 non-mastered topics per student (used by the "Assign non-mastered" button)
app.get('/api/teacher/suggest-nonmastered', auth('teacher'), (req, res) => {
  const count = Math.min(parseInt(req.query.count, 10) || 5, 10);
  const students = db.prepare('SELECT id FROM students').all();
  const m = masteryMap();
  const out = {};
  for (const st of students) {
    const non = SUBTYPES.filter(s => !(m[st.id] && m[st.id][s.key] && m[st.id][s.key].mastered)).map(s => s.key);
    // shuffle
    for (let i = non.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [non[i], non[j]] = [non[j], non[i]]; }
    out[st.id] = non.slice(0, count);
  }
  res.json(out);
});
app.post('/api/teacher/assignments/quiz', auth('teacher'), (req, res) => {
  const { title, questionsPerTopic, sourceIds } = req.body || {};
  if (!title) return res.status(400).json({ error: 'Give the quiz a title' });
  const q = parseInt(questionsPerTopic, 10);
  if (!(q >= 1 && q <= 10)) return res.status(400).json({ error: 'Questions per topic must be 1\u201310' });
  if (!Array.isArray(sourceIds) || sourceIds.length === 0) return res.status(400).json({ error: 'Pick at least one homework to pull from' });
  const info = db.prepare('INSERT INTO assignments (kind, title, questions_per_topic, source_ids) VALUES (?, ?, ?, ?)')
    .run('quiz', title.trim(), q, JSON.stringify(sourceIds.map(Number)));
  res.json({ id: Number(info.lastInsertRowid) });
});
app.post('/api/teacher/assignments/:id/open', auth('teacher'), (req, res) => {
  db.prepare('UPDATE assignments SET open = ? WHERE id = ?').run(req.body.open ? 1 : 0, req.params.id);
  res.json({ ok: true });
});
app.delete('/api/teacher/assignments/:id', auth('teacher'), (req, res) => {
  const id = req.params.id;
  db.prepare('DELETE FROM assignments WHERE id = ?').run(id);
  db.prepare('DELETE FROM assignment_topics WHERE assignment_id = ?').run(id);
  db.prepare('DELETE FROM student_topics WHERE assignment_id = ?').run(id);
  db.prepare('DELETE FROM attempts WHERE assignment_id = ?').run(id);
  db.prepare('DELETE FROM quiz_questions WHERE assignment_id = ?').run(id);
  db.prepare('DELETE FROM pending_problems WHERE assignment_id = ?').run(id);
  res.json({ ok: true });
});

// ---------- Shared scoring helpers ----------
function homeworkTopicsFor(assignmentId, studentId) {
  const part1 = db.prepare('SELECT subtype_key FROM assignment_topics WHERE assignment_id = ?').all(assignmentId).map(r => r.subtype_key);
  const part2 = db.prepare('SELECT subtype_key FROM student_topics WHERE assignment_id = ? AND student_id = ?').all(assignmentId, studentId).map(r => r.subtype_key);
  return { part1, part2 };
}
function pointsFor(assignment, studentId, part, subtypeKey) {
  const rows = db.prepare('SELECT correct FROM attempts WHERE assignment_id = ? AND student_id = ? AND part = ? AND subtype_key = ? ORDER BY id')
    .all(assignment.id, studentId, part, subtypeKey);
  let pts = 0;
  for (const r of rows) {
    pts = r.correct ? Math.min(pts + 1, assignment.points_required) : Math.max(0, pts - assignment.penalty);
  }
  return pts;
}
function homeworkState(assignment, studentId) {
  const { part1, part2 } = homeworkTopicsFor(assignment.id, studentId);
  const mk = (keys, part) => keys.map(k => ({
    key: k, name: byKey[k] ? byKey[k].name : k, topic: byKey[k] ? byKey[k].topic : '', grade: byKey[k] ? byKey[k].grade : '',
    points: pointsFor(assignment, studentId, part, k), required: assignment.points_required
  }));
  const p1 = mk(part1, 1), p2 = mk(part2, 2);
  const done = [...p1, ...p2].every(t => t.points >= t.required);
  return { part1: p1, part2: p2, complete: done && (p1.length + p2.length > 0) };
}
function quizSubtypesFor(quiz, studentId) {
  const sourceIds = JSON.parse(quiz.source_ids || '[]');
  const set = new Set();
  for (const hid of sourceIds) {
    const { part1, part2 } = homeworkTopicsFor(hid, studentId);
    for (const k of [...part1, ...part2]) set.add(k);
  }
  return [...set];
}

// ---------- Student: assignment list ----------
app.get('/api/student/assignments', auth('student'), (req, res) => {
  const sid = req.session.id;
  const rows = db.prepare("SELECT * FROM assignments WHERE open = 1 ORDER BY id DESC").all();
  const out = [];
  for (const a of rows) {
    if (a.kind === 'homework') {
      const st = homeworkState(a, sid);
      if (st.part1.length + st.part2.length === 0) continue;
      const total = st.part1.length + st.part2.length;
      const earned = [...st.part1, ...st.part2].reduce((s, t) => s + Math.min(t.points, t.required), 0);
      out.push({ id: a.id, kind: 'homework', title: a.title, complete: st.complete, progress: earned / (total * a.points_required) });
    } else {
      const subs = quizSubtypesFor(a, sid);
      if (subs.length === 0) continue;
      const qs = db.prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN answered_at IS NOT NULL THEN 1 ELSE 0 END) AS done FROM quiz_questions WHERE assignment_id = ? AND student_id = ?').get(a.id, sid);
      const totalQ = qs.total || subs.length * a.questions_per_topic;
      out.push({ id: a.id, kind: 'quiz', title: a.title, complete: qs.total > 0 && qs.done === qs.total, progress: qs.total ? (qs.done || 0) / qs.total : 0 });
    }
  }
  res.json(out);
});

// ---------- Student: homework flow ----------
function getOpenAssignment(id, kind) {
  const a = db.prepare('SELECT * FROM assignments WHERE id = ?').get(id);
  if (!a || a.kind !== kind || !a.open) return null;
  return a;
}
app.get('/api/student/homework/:id', auth('student'), (req, res) => {
  const a = getOpenAssignment(req.params.id, 'homework');
  if (!a) return res.status(404).json({ error: 'Assignment not found or closed' });
  res.json({ id: a.id, title: a.title, penalty: a.penalty, ...homeworkState(a, req.session.id) });
});
app.post('/api/student/homework/:id/problem', auth('student'), (req, res) => {
  const a = getOpenAssignment(req.params.id, 'homework');
  if (!a) return res.status(404).json({ error: 'Assignment not found or closed' });
  const { part, subtypeKey } = req.body || {};
  const topics = homeworkTopicsFor(a.id, req.session.id);
  const list = part === 2 ? topics.part2 : topics.part1;
  if (!list.includes(subtypeKey)) return res.status(400).json({ error: 'That topic isn\u2019t on this part of the assignment' });
  // reuse an unanswered pending problem if one exists (refresh-proof)
  const existing = db.prepare('SELECT * FROM pending_problems WHERE assignment_id = ? AND student_id = ? AND part = ? AND subtype_key = ? ORDER BY id DESC').get(a.id, req.session.id, part, subtypeKey);
  let problem, pendingId;
  if (existing) { problem = JSON.parse(existing.problem_json); pendingId = existing.id; }
  else {
    problem = generate(subtypeKey);
    const info = db.prepare('INSERT INTO pending_problems (assignment_id, student_id, part, subtype_key, problem_json) VALUES (?, ?, ?, ?, ?)')
      .run(a.id, req.session.id, part, subtypeKey, JSON.stringify(problem));
    pendingId = Number(info.lastInsertRowid);
  }
  res.json({ pendingId, prompt: problem.prompt, answerType: problem.answerType, choices: problem.choices || null });
});
app.post('/api/student/homework/:id/answer', auth('student'), (req, res) => {
  const a = getOpenAssignment(req.params.id, 'homework');
  if (!a) return res.status(404).json({ error: 'Assignment not found or closed' });
  const { pendingId, answer } = req.body || {};
  const pend = db.prepare('SELECT * FROM pending_problems WHERE id = ? AND student_id = ? AND assignment_id = ?').get(pendingId, req.session.id, a.id);
  if (!pend) return res.status(400).json({ error: 'No active problem \u2014 load a new one' });
  const problem = JSON.parse(pend.problem_json);
  const correct = checkAnswer(problem, String(answer));
  db.prepare('DELETE FROM pending_problems WHERE id = ?').run(pend.id);
  db.prepare('INSERT INTO attempts (assignment_id, student_id, part, subtype_key, prompt, correct_answer, student_answer, correct) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(a.id, req.session.id, pend.part, pend.subtype_key, problem.prompt, problem.answerDisplay, String(answer), correct ? 1 : 0);
  const pts = pointsFor(a, req.session.id, pend.part, pend.subtype_key);
  res.json({ correct, correctAnswer: problem.answerDisplay, points: pts, required: a.points_required, state: homeworkState(a, req.session.id) });
});

// ---------- Student: quiz flow ----------
app.get('/api/student/quiz/:id', auth('student'), (req, res) => {
  const a = getOpenAssignment(req.params.id, 'quiz');
  if (!a) return res.status(404).json({ error: 'Quiz not found or closed' });
  const sid = req.session.id;
  let qs = db.prepare('SELECT * FROM quiz_questions WHERE assignment_id = ? AND student_id = ? ORDER BY idx').all(a.id, sid);
  if (qs.length === 0) {
    const subs = quizSubtypesFor(a, sid);
    if (subs.length === 0) return res.status(400).json({ error: 'This quiz has no topics for you \u2014 ask your teacher' });
    // Build the question list: questions_per_topic of each subtype, grouped so streaks are earnable, topics shuffled.
    for (let i = subs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [subs[i], subs[j]] = [subs[j], subs[i]]; }
    const ins = db.prepare('INSERT INTO quiz_questions (assignment_id, student_id, idx, subtype_key, problem_json) VALUES (?, ?, ?, ?, ?)');
    let idx = 0;
    for (const k of subs) for (let i = 0; i < a.questions_per_topic; i++) ins.run(a.id, sid, idx++, k, JSON.stringify(generate(k)));
    qs = db.prepare('SELECT * FROM quiz_questions WHERE assignment_id = ? AND student_id = ? ORDER BY idx').all(a.id, sid);
  }
  res.json({
    id: a.id, title: a.title,
    questions: qs.map(q => {
      const p = JSON.parse(q.problem_json);
      return {
        qid: q.id, idx: q.idx, subtype: q.subtype_key,
        topicName: byKey[q.subtype_key] ? `${byKey[q.subtype_key].topic} \u2014 ${byKey[q.subtype_key].name}` : q.subtype_key,
        prompt: p.prompt, answerType: p.answerType, choices: p.choices || null,
        answered: q.answered_at != null, correct: q.correct == null ? null : !!q.correct,
        correctAnswer: q.answered_at ? p.answerDisplay : null, studentAnswer: q.student_answer
      };
    })
  });
});
app.post('/api/student/quiz/:id/answer', auth('student'), (req, res) => {
  const a = getOpenAssignment(req.params.id, 'quiz');
  if (!a) return res.status(404).json({ error: 'Quiz not found or closed' });
  const { qid, answer } = req.body || {};
  const q = db.prepare('SELECT * FROM quiz_questions WHERE id = ? AND student_id = ? AND assignment_id = ?').get(qid, req.session.id, a.id);
  if (!q) return res.status(400).json({ error: 'Question not found' });
  if (q.answered_at) return res.status(400).json({ error: 'Already answered' });
  const problem = JSON.parse(q.problem_json);
  const correct = checkAnswer(problem, String(answer));
  db.prepare("UPDATE quiz_questions SET student_answer = ?, correct = ?, answered_at = datetime('now') WHERE id = ?")
    .run(String(answer), correct ? 1 : 0, q.id);
  recordQuizMastery(req.session.id, q.subtype_key, correct);
  res.json({ correct, correctAnswer: problem.answerDisplay });
});

// ---------- Teacher: progress & results ----------
app.get('/api/teacher/assignments/:id/progress', auth('teacher'), (req, res) => {
  const a = db.prepare('SELECT * FROM assignments WHERE id = ?').get(req.params.id);
  if (!a) return res.status(404).json({ error: 'Not found' });
  const students = db.prepare('SELECT id, name, period FROM students ORDER BY period, name').all();
  if (a.kind === 'homework') {
    const part1Keys = db.prepare('SELECT subtype_key FROM assignment_topics WHERE assignment_id = ?').all(a.id).map(r => r.subtype_key);
    const rows = students.map(st => {
      const state = homeworkState(a, st.id);
      return { studentId: st.id, name: st.name, period: st.period, part1: state.part1, part2: state.part2, complete: state.complete };
    });
    return res.json({ kind: 'homework', title: a.title, pointsRequired: a.points_required, penalty: a.penalty, part1Keys, rows });
  }
  const rows = students.map(st => {
    const qs = db.prepare('SELECT subtype_key, correct, answered_at FROM quiz_questions WHERE assignment_id = ? AND student_id = ? ORDER BY idx').all(a.id, st.id);
    const byTopic = {};
    for (const q of qs) {
      const t = (byTopic[q.subtype_key] ||= { total: 0, answered: 0, correct: 0 });
      t.total++;
      if (q.answered_at) { t.answered++; if (q.correct) t.correct++; }
    }
    const topics = Object.entries(byTopic).map(([k, v]) => ({
      key: k, name: byKey[k] ? `${byKey[k].topic} \u2014 ${byKey[k].name}` : k, ...v
    }));
    const answered = qs.filter(q => q.answered_at).length;
    return { studentId: st.id, name: st.name, period: st.period, started: qs.length > 0, answered, total: qs.length, correct: qs.filter(q => q.correct).length, topics };
  });
  res.json({ kind: 'quiz', title: a.title, rows });
});
app.get('/api/teacher/assignments/:id/topics', auth('teacher'), (req, res) => {
  const part1 = db.prepare('SELECT subtype_key FROM assignment_topics WHERE assignment_id = ?').all(req.params.id).map(r => r.subtype_key);
  const p2rows = db.prepare('SELECT student_id, subtype_key FROM student_topics WHERE assignment_id = ?').all(req.params.id);
  const part2 = {};
  for (const r of p2rows) (part2[r.student_id] ||= []).push(r.subtype_key);
  res.json({ part1, part2 });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('MathBench running on port ' + PORT));
