// MathBench — student app
const app = document.getElementById('app');
let ME = null;

init();
async function init() {
  ME = await api('/api/me');
  if (ME.role !== 'student') { location.href = 'index.html'; return; }
  document.getElementById('who').textContent = ME.name;
  showList();
}

// ---------- assignment list ----------
async function showList() {
  app.innerHTML = '<p class="muted">Loading your assignments…</p>';
  const list = await api('/api/student/assignments');
  if (list.length === 0) {
    app.innerHTML = `<div class="card"><h2>No assignments yet</h2>
      <p class="muted">When your teacher posts homework or a quiz, it will show up here.</p></div>`;
    return;
  }
  app.innerHTML = `<h1>My assignments</h1><div class="card">` + list.map(a => `
    <div class="assn">
      <span class="chip ${a.kind === 'quiz' ? 'quiz' : 'hw'}">${a.kind}</span>
      <span class="title">${esc(a.title)}</span>
      <div class="meter ${a.progress >= 1 ? 'full' : ''}" aria-hidden="true"><div style="width:${Math.round(Math.min(1, a.progress) * 100)}%"></div></div>
      ${a.complete ? '<span class="chip done">Complete</span>' : ''}
      <button class="btn blue small" data-id="${a.id}" data-kind="${a.kind}">${a.complete ? 'Review' : a.progress > 0 ? 'Continue' : 'Start'}</button>
    </div>`).join('') + `</div>`;
  app.querySelectorAll('button[data-id]').forEach(b => b.addEventListener('click', () =>
    b.dataset.kind === 'quiz' ? openQuiz(+b.dataset.id) : openHomework(+b.dataset.id)));
}

// ---------- homework ----------
async function openHomework(id) {
  app.innerHTML = '<p class="muted">Loading…</p>';
  const hw = await api('/api/student/homework/' + id);
  renderHomework(hw);
}
function topicRows(hw, topics, part) {
  if (topics.length === 0) return '<p class="muted">No topics in this part.</p>';
  return topics.map(t => `
    <div class="topic-row">
      <div class="tname">${esc(t.name)}<small>${esc(t.topic)} · ${esc(t.grade)}</small></div>
      <div class="meter ${t.points >= t.required ? 'full' : ''}"><div style="width:${Math.min(100, t.points / t.required * 100)}%"></div></div>
      <span class="pts">${t.points % 1 ? t.points.toFixed(2) : t.points}/${t.required}</span>
      ${t.points >= t.required
        ? '<span class="chip done">Done</span>'
        : `<button class="btn small blue" data-part="${part}" data-key="${esc(t.key)}">Practice</button>`}
    </div>`).join('');
}
function renderHomework(hw) {
  const penaltyNote = hw.penalty > 0
    ? `A wrong answer subtracts ${hw.penalty} point${hw.penalty === 1 ? '' : 's'} (never below 0).`
    : 'Wrong answers don\u2019t lose points on this assignment.';
  app.innerHTML = `
    <button class="btn ghost small" id="back">&larr; All assignments</button>
    <h1 style="margin-top:.6rem">${esc(hw.title)} ${hw.complete ? '<span class="chip done">Complete</span>' : ''}</h1>
    <p class="muted">Earn ${hw.part1[0] ? hw.part1[0].required : hw.part2[0]?.required} points on every topic. A correct answer earns 1 point. ${penaltyNote}</p>
    ${hw.part1.length ? `<div class="card"><h2>Part 1 · Class topics</h2>${topicRows(hw, hw.part1, 1)}</div>` : ''}
    ${hw.part2.length ? `<div class="card"><h2>Part 2 · Your topics</h2>
      <p class="muted">These were chosen just for you, based on what you\u2019re still working to master.</p>
      ${topicRows(hw, hw.part2, 2)}</div>` : ''}
    <div id="problemArea"></div>`;
  document.getElementById('back').onclick = showList;
  app.querySelectorAll('button[data-key]').forEach(b =>
    b.addEventListener('click', () => loadProblem(hw.id, +b.dataset.part, b.dataset.key, b.closest('.topic-row').querySelector('.tname').firstChild.textContent)));
}
async function loadProblem(hwId, part, key, topicName) {
  const area = document.getElementById('problemArea');
  area.innerHTML = '<p class="muted">Writing you a problem…</p>';
  const p = await api(`/api/student/homework/${hwId}/problem`, { part, subtypeKey: key });
  area.innerHTML = `
    <div class="problem-card" id="pc">
      <h3 style="color:var(--rule)">${esc(topicName)}</h3>
      <div class="prompt">${p.prompt}</div>
      ${answerUI(p)}
      <div id="fb"></div>
    </div>`;
  area.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  wireAnswer(p, async (answer) => {
    const r = await api(`/api/student/homework/${hwId}/answer`, { pendingId: p.pendingId, answer });
    showFeedback(r.correct, r.correctAnswer);
    const next = document.createElement('div');
    next.className = 'answer-row';
    next.innerHTML = `<button class="btn blue" id="nextBtn">Next problem</button>
      <button class="btn ghost" id="backToHw">Back to topic list</button>`;
    document.getElementById('pc').appendChild(next);
    document.getElementById('nextBtn').onclick = () => refreshHomeworkThen(hwId, part, key, topicName);
    document.getElementById('backToHw').onclick = () => openHomework(hwId);
    document.getElementById('nextBtn').focus();
  });
}
async function refreshHomeworkThen(hwId, part, key, topicName) {
  const hw = await api('/api/student/homework/' + hwId);
  renderHomework(hw);
  const stillThere = (part === 1 ? hw.part1 : hw.part2).find(t => t.key === key && t.points < t.required);
  if (stillThere) loadProblem(hwId, part, key, topicName);
  else document.getElementById('problemArea').innerHTML =
    `<div class="feedback good">Nice — you finished “${esc(topicName)}.” Pick another topic above.</div>`;
}

// ---------- quiz ----------
async function openQuiz(id) {
  app.innerHTML = '<p class="muted">Loading your quiz…</p>';
  const quiz = await api('/api/student/quiz/' + id);
  const next = quiz.questions.find(q => !q.answered);
  if (!next) return quizSummary(quiz);
  renderQuizQuestion(quiz, next.idx);
}
function renderQuizQuestion(quiz, idx) {
  const q = quiz.questions[idx];
  const total = quiz.questions.length;
  app.innerHTML = `
    <button class="btn ghost small" id="back">&larr; All assignments</button>
    <h1 style="margin-top:.6rem">${esc(quiz.title)}</h1>
    <p class="muted">Question ${idx + 1} of ${total} · ${esc(q.topicName)}</p>
    <div class="meter"><div style="width:${Math.round(idx / total * 100)}%"></div></div>
    <div class="problem-card" id="pc">
      <div class="prompt">${q.prompt}</div>
      ${answerUI(q)}
      <div id="fb"></div>
    </div>
    <p class="muted">On a quiz you get one try per question. Answers are saved as you go — you can leave and come back.</p>`;
  document.getElementById('back').onclick = showList;
  wireAnswer(q, async (answer) => {
    const r = await api(`/api/student/quiz/${quiz.id}/answer`, { qid: q.qid, answer });
    showFeedback(r.correct, r.correctAnswer);
    q.answered = true; q.correct = r.correct; q.correctAnswer = r.correctAnswer;
    const cont = document.createElement('div');
    cont.className = 'answer-row';
    const more = quiz.questions.some(x => !x.answered);
    cont.innerHTML = `<button class="btn blue" id="nextBtn">${more ? 'Next question' : 'See my results'}</button>`;
    document.getElementById('pc').appendChild(cont);
    document.getElementById('nextBtn').onclick = () => {
      const nx = quiz.questions.find(x => !x.answered);
      nx ? renderQuizQuestion(quiz, nx.idx) : quizSummary(quiz);
    };
    document.getElementById('nextBtn').focus();
  });
}
function quizSummary(quiz) {
  const byTopic = new Map();
  for (const q of quiz.questions) {
    if (!byTopic.has(q.topicName)) byTopic.set(q.topicName, { c: 0, t: 0 });
    const e = byTopic.get(q.topicName); e.t++; if (q.correct) e.c++;
  }
  const totalC = quiz.questions.filter(q => q.correct).length;
  app.innerHTML = `
    <button class="btn ghost small" id="back">&larr; All assignments</button>
    <h1 style="margin-top:.6rem">${esc(quiz.title)} — results</h1>
    <div class="card">
      <h2>${totalC} of ${quiz.questions.length} correct</h2>
      ${[...byTopic.entries()].map(([name, e]) => `
        <div class="topic-row">
          <div class="tname">${esc(name)}</div>
          <div class="meter ${e.c === e.t ? 'full' : ''}"><div style="width:${e.c / e.t * 100}%"></div></div>
          <span class="pts">${e.c}/${e.t}</span>
        </div>`).join('')}
      <p class="muted" style="margin-top:.8rem">Answering 3 in a row correctly on a topic marks it as mastered.</p>
    </div>`;
  document.getElementById('back').onclick = showList;
}

// ---------- shared answer UI ----------
function answerUI(p) {
  if (p.answerType === 'mc') {
    return `<div class="choices">${p.choices.map((c, i) =>
      `<button class="choice" data-i="${i}">${c}</button>`).join('')}</div>
      <div class="answer-row"><button class="btn blue" id="submitBtn" disabled>Submit answer</button></div>`;
  }
  const ph = p.answerType === 'pair' ? 'e.g. (2, -3)' : 'e.g. 5, -2.5, or 3/4';
  return `<div class="answer-row">
    <input id="ansInput" type="text" inputmode="text" autocomplete="off" placeholder="${ph}" aria-label="Your answer">
    <button class="btn blue" id="submitBtn">Submit answer</button>
  </div>`;
}
function wireAnswer(p, onSubmit) {
  const btn = document.getElementById('submitBtn');
  let selected = null, submitting = false;
  if (p.answerType === 'mc') {
    document.querySelectorAll('.choice').forEach(c => c.addEventListener('click', () => {
      document.querySelectorAll('.choice').forEach(x => x.classList.remove('selected'));
      c.classList.add('selected'); selected = c.dataset.i; btn.disabled = false;
    }));
  } else {
    const inp = document.getElementById('ansInput');
    inp.focus();
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') btn.click(); });
  }
  btn.addEventListener('click', async () => {
    if (submitting) return;
    const val = p.answerType === 'mc' ? selected : document.getElementById('ansInput').value.trim();
    if (val === null || val === '') return;
    submitting = true; btn.disabled = true; btn.textContent = 'Checking…';
    try { await onSubmit(val); }
    catch (e) { document.getElementById('fb').innerHTML = `<div class="feedback bad">${esc(e.message)}</div>`; submitting = false; btn.disabled = false; btn.textContent = 'Submit answer'; }
    document.querySelectorAll('.choice, #ansInput').forEach(el => el.disabled = true);
  });
}
function showFeedback(correct, correctAnswer) {
  document.getElementById('fb').innerHTML = correct
    ? `<div class="feedback good">Correct ✓</div>`
    : `<div class="feedback bad">Not quite. The answer was <span class="shown-answer">${correctAnswer}</span>.</div>`;
  const sb = document.getElementById('submitBtn'); if (sb) sb.style.display = 'none';
}
