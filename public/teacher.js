// MathBench — teacher app
const app = document.getElementById('app');
let SUBS = [], STUDENTS = [], MASTERY = {};

init();
async function init() {
  const me = await api('/api/me');
  if (me.role !== 'teacher') { location.href = 'index.html'; return; }
  document.getElementById('who').textContent = me.name;
  SUBS = await api('/api/subtypes');
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    ({ assignments: showAssignments, mastery: showMastery, roster: showRoster, topics: showTopics, settings: showSettings })[b.dataset.tab]();
  }));
  showAssignments();
}
async function loadStudents() { STUDENTS = await api('/api/teacher/students'); }
async function loadMastery() { MASTERY = await api('/api/teacher/mastery'); }
function isMastered(sid, key) { return !!(MASTERY[sid] && MASTERY[sid][key] && MASTERY[sid][key].mastered); }
function subName(key) { const s = SUBS.find(x => x.key === key); return s ? `${s.topic} — ${s.name}` : key; }

// =========================================================
// ASSIGNMENTS
// =========================================================
async function showAssignments() {
  app.innerHTML = '<p class="muted">Loading…</p>';
  const list = await api('/api/teacher/assignments');
  app.innerHTML = `
    <div class="row" style="margin-bottom:1rem">
      <button class="btn blue" id="newHw">+ New homework</button>
      <button class="btn" id="newQuiz">+ New quiz</button>
    </div>
    <div class="card">
      <h2>All assignments</h2>
      ${list.length === 0 ? '<p class="muted">Nothing yet. Create your first homework above.</p>' : list.map(a => `
        <div class="assn">
          <span class="chip ${a.kind === 'quiz' ? 'quiz' : 'hw'}">${a.kind}</span>
          <span class="title">${esc(a.title)}</span>
          <span class="chip ${a.open ? 'openc' : 'closed'}">${a.open ? 'Open' : 'Closed'}</span>
          <span class="muted">${a.kind === 'homework' ? `${a.points_required} pts/topic · −${a.penalty} penalty` : `${a.questions_per_topic} q/topic`}</span>
          <button class="btn small ghost" data-act="progress" data-id="${a.id}">Progress</button>
          <button class="btn small ghost" data-act="toggle" data-id="${a.id}" data-open="${a.open}">${a.open ? 'Close' : 'Reopen'}</button>
          <button class="btn small danger" data-act="del" data-id="${a.id}">Delete</button>
        </div>`).join('')}
    </div>`;
  document.getElementById('newHw').onclick = newHomework;
  document.getElementById('newQuiz').onclick = newQuiz;
  app.querySelectorAll('button[data-act]').forEach(b => b.addEventListener('click', async () => {
    const id = b.dataset.id;
    if (b.dataset.act === 'progress') return showProgress(id);
    if (b.dataset.act === 'toggle') { await api(`/api/teacher/assignments/${id}/open`, { open: b.dataset.open !== '1' }); return showAssignments(); }
    if (b.dataset.act === 'del') {
      if (!confirm('Delete this assignment and all student work on it? This can\u2019t be undone.')) return;
      await api(`/api/teacher/assignments/${id}`, null, 'DELETE'); return showAssignments();
    }
  }));
}

// ---------- topic checkboxes grouped by grade/topic ----------
function topicPicker(idPrefix, checkedKeys = []) {
  const grades = groupSubtypes(SUBS);
  let html = '';
  for (const [grade, topics] of grades) {
    html += `<div class="grade-block"><h3>${esc(grade)}</h3>`;
    for (const [topic, subs] of topics) {
      html += `<div class="topic-group"><b>${esc(topic)}</b><div class="sub-checks">` +
        subs.map(s => `<label><input type="checkbox" class="${idPrefix}-check" value="${esc(s.key)}" ${checkedKeys.includes(s.key) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('') +
        `</div></div>`;
    }
    html += `</div>`;
  }
  return html;
}

// ---------- new homework ----------
async function newHomework() {
  await loadStudents(); await loadMastery();
  if (STUDENTS.length === 0) {
    app.innerHTML = `<div class="card"><h2>Add students first</h2>
      <p class="muted">Homework needs a roster. Add students on the <b>Students</b> tab, then come back.</p></div>`;
    return;
  }
  app.innerHTML = `
    <button class="btn ghost small" id="back">&larr; Assignments</button>
    <h1 style="margin-top:.6rem">New homework</h1>
    <div class="card">
      <div class="row">
        <div class="field-group" style="flex:2 1 240px"><label class="field">Title</label>
          <input type="text" id="hwTitle" placeholder="e.g. Week of June 15"></div>
        <div class="field-group"><label class="field">Points needed per topic</label>
          <input type="number" id="hwPoints" min="1" max="20" value="5"></div>
        <div class="field-group"><label class="field">Wrong-answer penalty</label>
          <select id="hwPenalty">
            <option value="0">No penalty</option>
            <option value="0.25">−0.25 points</option>
            <option value="0.5" selected>−0.5 points</option>
            <option value="1">−1 point</option>
          </select></div>
      </div>
    </div>
    <div class="card">
      <h2>Part 1 · Same topics for everyone</h2>
      <p class="muted">Every student gets these topics.</p>
      ${topicPicker('p1')}
    </div>
    <div class="card">
      <h2>Part 2 · Personalized topics</h2>
      <p class="muted">Check topics per student, or use the button to give each student up to
        <input type="number" id="autoCount" min="1" max="10" value="5" style="width:4em;display:inline-block"> randomly chosen topics they haven\u2019t mastered.</p>
      <div class="row" style="margin:.4rem 0 .8rem">
        <button class="btn" id="autoAssign">Assign non-mastered topics</button>
        <button class="btn ghost" id="clearP2">Clear Part 2</button>
      </div>
      <div class="table-wrap"><table class="grid" id="p2grid">
        <thead><tr><th class="rowhead">Student</th>${SUBS.map(s => `<th class="vert center" title="${esc(s.grade)}">${esc(s.topic)}: ${esc(s.name)}</th>`).join('')}</tr></thead>
        <tbody>${STUDENTS.map(st => `<tr><td class="rowhead">${esc(st.name)}${st.period ? ` <span class="muted">(${esc(st.period)})</span>` : ''}</td>` +
          SUBS.map(s => `<td class="center" style="${isMastered(st.id, s.key) ? 'background:var(--mastered-soft)' : ''}">
            <input type="checkbox" class="p2-check" data-sid="${st.id}" data-key="${esc(s.key)}" aria-label="${esc(st.name)}: ${esc(s.name)}"></td>`).join('') + '</tr>').join('')}
        </tbody></table></div>
      <p class="muted" style="margin-top:.4rem">Green cells are topics that student has already mastered.</p>
    </div>
    <div class="row">
      <button class="btn blue" id="createHw">Create homework</button>
      <span class="error" id="hwErr" role="alert"></span>
    </div>`;
  document.getElementById('back').onclick = showAssignments;
  document.getElementById('autoAssign').onclick = async () => {
    const count = parseInt(document.getElementById('autoCount').value, 10) || 5;
    const sug = await api('/api/teacher/suggest-nonmastered?count=' + count);
    document.querySelectorAll('.p2-check').forEach(c => {
      c.checked = (sug[c.dataset.sid] || []).includes(c.dataset.key);
    });
  };
  document.getElementById('clearP2').onclick = () => document.querySelectorAll('.p2-check').forEach(c => c.checked = false);
  document.getElementById('createHw').onclick = async () => {
    const err = document.getElementById('hwErr'); err.textContent = '';
    const part1 = [...document.querySelectorAll('.p1-check:checked')].map(c => c.value);
    const part2 = {};
    document.querySelectorAll('.p2-check:checked').forEach(c => (part2[c.dataset.sid] ||= []).push(c.dataset.key));
    if (part1.length === 0 && Object.keys(part2).length === 0) { err.textContent = 'Pick at least one topic in Part 1 or Part 2.'; return; }
    try {
      await api('/api/teacher/assignments/homework', {
        title: document.getElementById('hwTitle').value.trim(),
        penalty: parseFloat(document.getElementById('hwPenalty').value),
        pointsRequired: parseInt(document.getElementById('hwPoints').value, 10),
        part1, part2
      });
      showAssignments();
    } catch (e) { err.textContent = e.message; }
  };
}

// ---------- new quiz ----------
async function newQuiz() {
  const list = (await api('/api/teacher/assignments')).filter(a => a.kind === 'homework');
  if (list.length === 0) {
    app.innerHTML = `<div class="card"><h2>No homework to pull from</h2>
      <p class="muted">Quizzes are built from homework assignments. Create homework first.</p>
      <button class="btn ghost small" id="back">&larr; Assignments</button></div>`;
    document.getElementById('back').onclick = showAssignments;
    return;
  }
  app.innerHTML = `
    <button class="btn ghost small" id="back">&larr; Assignments</button>
    <h1 style="margin-top:.6rem">New quiz</h1>
    <div class="card">
      <div class="row">
        <div class="field-group" style="flex:2 1 240px"><label class="field">Title</label>
          <input type="text" id="qTitle" placeholder="e.g. Quiz — Weeks 1 & 2"></div>
        <div class="field-group"><label class="field">Questions per topic</label>
          <input type="number" id="qPer" min="1" max="10" value="3"></div>
      </div>
      <p class="muted" style="margin-top:.6rem">Tip: with 3+ questions per topic, a student can earn mastery (3 in a row) in a single quiz.</p>
    </div>
    <div class="card">
      <h2>Pull questions from these homeworks</h2>
      <p class="muted">Each student\u2019s quiz covers the Part 1 topics of the homeworks you check, plus that student\u2019s own Part 2 topics.</p>
      ${list.map(a => `<label style="display:block;margin:.3rem 0"><input type="checkbox" class="src-check" value="${a.id}"> ${esc(a.title)}</label>`).join('')}
    </div>
    <div class="row">
      <button class="btn blue" id="createQ">Create quiz</button>
      <span class="error" id="qErr" role="alert"></span>
    </div>`;
  document.getElementById('back').onclick = showAssignments;
  document.getElementById('createQ').onclick = async () => {
    const err = document.getElementById('qErr'); err.textContent = '';
    try {
      await api('/api/teacher/assignments/quiz', {
        title: document.getElementById('qTitle').value.trim(),
        questionsPerTopic: parseInt(document.getElementById('qPer').value, 10),
        sourceIds: [...document.querySelectorAll('.src-check:checked')].map(c => +c.value)
      });
      showAssignments();
    } catch (e) { err.textContent = e.message; }
  };
}

// ---------- progress views ----------
async function showProgress(id) {
  app.innerHTML = '<p class="muted">Loading…</p>';
  const p = await api(`/api/teacher/assignments/${id}/progress`);
  if (p.kind === 'homework') {
    const allKeys = [...new Set([...p.part1Keys, ...p.rows.flatMap(r => r.part2.map(t => t.key))])];
    app.innerHTML = `
      <button class="btn ghost small" id="back">&larr; Assignments</button>
      <h1 style="margin-top:.6rem">${esc(p.title)} — progress</h1>
      <p class="muted">${p.pointsRequired} points per topic · penalty −${p.penalty}. Cells show points earned; <b>P2</b> marks personalized topics.</p>
      <div class="table-wrap"><table class="grid">
        <thead><tr><th class="rowhead">Student</th><th class="center">Done?</th>
          ${allKeys.map(k => `<th class="vert center">${esc(subName(k))}</th>`).join('')}</tr></thead>
        <tbody>${p.rows.map(r => {
          const map = {};
          r.part1.forEach(t => map[t.key] = { ...t, p2: false });
          r.part2.forEach(t => map[t.key] = { ...t, p2: true });
          return `<tr><td class="rowhead">${esc(r.name)}</td>
            <td class="center">${r.complete ? '<span class="chip done">✓</span>' : ''}</td>` +
            allKeys.map(k => {
              const t = map[k];
              if (!t) return '<td class="center muted">—</td>';
              const done = t.points >= t.required;
              return `<td class="center" style="background:${done ? 'var(--mastered-soft)' : t.points > 0 ? 'var(--rule-soft)' : '#fff'}">${t.points % 1 ? t.points.toFixed(2) : t.points}${t.p2 ? '<span class="streak-note">P2</span>' : ''}</td>`;
            }).join('') + '</tr>';
        }).join('')}</tbody></table></div>`;
  } else {
    app.innerHTML = `
      <button class="btn ghost small" id="back">&larr; Assignments</button>
      <h1 style="margin-top:.6rem">${esc(p.title)} — results</h1>
      <div class="card">${p.rows.map(r => `
        <div style="padding:.6rem 0;border-bottom:1px solid var(--line)">
          <div class="row"><b>${esc(r.name)}</b>
            ${r.started ? `<span class="muted">${r.answered}/${r.total} answered · ${r.correct} correct</span>` : '<span class="chip closed">Not started</span>'}</div>
          ${r.topics.map(t => `
            <div class="topic-row">
              <div class="tname">${esc(t.name)}</div>
              <div class="meter ${t.answered === t.total && t.correct === t.total ? 'full' : ''}"><div style="width:${t.total ? t.correct / t.total * 100 : 0}%"></div></div>
              <span class="pts">${t.correct}/${t.total}</span>
            </div>`).join('')}
        </div>`).join('')}</div>`;
  }
  document.getElementById('back').onclick = showAssignments;
}

// =========================================================
// MASTERY GRID
// =========================================================
async function showMastery() {
  app.innerHTML = '<p class="muted">Loading…</p>';
  await loadStudents(); await loadMastery();
  if (STUDENTS.length === 0) {
    app.innerHTML = '<div class="card"><h2>No students yet</h2><p class="muted">Add your roster on the Students tab.</p></div>';
    return;
  }
  const periods = [...new Set(STUDENTS.map(s => s.period).filter(Boolean))];
  app.innerHTML = `
    <h1>Mastery grid</h1>
    <p class="muted">Click any cell to flip it. ✓ = mastered, ✗ = not yet. Students also earn ✓ automatically by answering 3 quiz questions in a row correctly on a topic; the small number shows their current streak.</p>
    ${periods.length ? `<div class="row" style="margin-bottom:.6rem"><label class="field" style="margin:0">Period</label>
      <select id="periodFilter" style="max-width:160px"><option value="">All</option>${periods.map(p => `<option>${esc(p)}</option>`).join('')}</select></div>` : ''}
    <div class="table-wrap"><table class="grid" id="mgrid">
      <thead><tr><th class="rowhead">Student</th>${SUBS.map(s => `<th class="vert center" title="${esc(s.grade)}">${esc(s.topic)}: ${esc(s.name)}</th>`).join('')}</tr></thead>
      <tbody></tbody></table></div>`;
  const tbody = app.querySelector('#mgrid tbody');
  const render = () => {
    const f = document.getElementById('periodFilter')?.value || '';
    tbody.innerHTML = STUDENTS.filter(st => !f || st.period === f).map(st => `<tr>
      <td class="rowhead">${esc(st.name)}${st.period ? ` <span class="muted">(${esc(st.period)})</span>` : ''}</td>` +
      SUBS.map(s => {
        const m = MASTERY[st.id] && MASTERY[st.id][s.key];
        const yes = m && m.mastered;
        const streak = m && !m.mastered && m.streak > 0 ? `<span class="streak-note">streak ${m.streak}</span>` : '';
        return `<td class="center"><button class="cell-toggle ${yes ? 'yes' : 'no'}" data-sid="${st.id}" data-key="${esc(s.key)}"
          aria-label="${esc(st.name)} — ${esc(s.name)}: ${yes ? 'mastered' : 'not mastered'}">${yes ? '✓' : '✗'}</button>${streak}</td>`;
      }).join('') + '</tr>').join('');
    tbody.querySelectorAll('.cell-toggle').forEach(b => b.addEventListener('click', async () => {
      const sid = +b.dataset.sid, key = b.dataset.key;
      const newVal = !isMastered(sid, key);
      await api('/api/teacher/mastery/toggle', { studentId: sid, subtypeKey: key, mastered: newVal });
      ((MASTERY[sid] ||= {})[key] = { mastered: newVal, streak: newVal ? 3 : 0 });
      render();
    }));
  };
  document.getElementById('periodFilter')?.addEventListener('change', render);
  render();
}

// =========================================================
// ROSTER
// =========================================================
async function showRoster() {
  app.innerHTML = '<p class="muted">Loading…</p>';
  await loadStudents();
  app.innerHTML = `
    <h1>Students</h1>
    <div class="card">
      <h2>Add a student</h2>
      <div class="row">
        <div class="field-group"><label class="field">Full name</label><input type="text" id="sName"></div>
        <div class="field-group"><label class="field">Username</label><input type="text" id="sUser" autocapitalize="none"></div>
        <div class="field-group"><label class="field">Password</label><input type="text" id="sPass"></div>
        <div class="field-group"><label class="field">Period (optional)</label><input type="text" id="sPeriod" placeholder="e.g. 3"></div>
        <div class="field-group" style="align-self:flex-end"><button class="btn blue" id="addStudent">Add student</button></div>
      </div>
      <p class="error" id="rosterErr" role="alert"></p>
      <p class="muted">Tip: a simple pattern like first name + last initial (e.g. <b>mayap</b>) keeps usernames easy to remember. Write each student\u2019s username and password on a card to hand out.</p>
    </div>
    <div class="card">
      <h2>Roster (${STUDENTS.length})</h2>
      ${STUDENTS.length === 0 ? '<p class="muted">No students yet.</p>' : `
      <div class="table-wrap"><table class="grid">
        <thead><tr><th class="rowhead">Name</th><th>Username</th><th>Period</th><th></th></tr></thead>
        <tbody>${STUDENTS.map(st => `<tr>
          <td class="rowhead">${esc(st.name)}</td><td>${esc(st.username)}</td><td>${esc(st.period)}</td>
          <td><button class="btn small ghost" data-act="pw" data-id="${st.id}">Reset password</button>
              <button class="btn small danger" data-act="rm" data-id="${st.id}" data-name="${esc(st.name)}">Remove</button></td>
        </tr>`).join('')}</tbody></table></div>`}
    </div>`;
  document.getElementById('addStudent').onclick = async () => {
    const err = document.getElementById('rosterErr'); err.textContent = '';
    try {
      await api('/api/teacher/students', {
        name: sName.value, username: sUser.value, password: sPass.value, period: sPeriod.value
      });
      showRoster();
    } catch (e) { err.textContent = e.message; }
  };
  app.querySelectorAll('button[data-act]').forEach(b => b.addEventListener('click', async () => {
    if (b.dataset.act === 'pw') {
      const pw = prompt('New password for this student:');
      if (!pw) return;
      await api(`/api/teacher/students/${b.dataset.id}/password`, { password: pw });
      alert('Password updated.');
    } else {
      if (!confirm(`Remove ${b.dataset.name} and all of their work? This can\u2019t be undone.`)) return;
      await api(`/api/teacher/students/${b.dataset.id}`, null, 'DELETE');
      showRoster();
    }
  }));
}

// =========================================================
// TOPIC LIBRARY
// =========================================================
function showTopics() {
  const grades = groupSubtypes(SUBS);
  let html = '<h1>Topic library</h1><p class="muted">Every topic below generates unlimited randomized problems and is scored automatically. Typed-answer topics accept integers, decimals, and fractions like 3/4.</p>';
  for (const [grade, topics] of grades) {
    html += `<div class="card"><h2>${esc(grade)}</h2>`;
    for (const [topic, subs] of topics) {
      html += `<div class="topic-group"><b>${esc(topic)}</b><div class="sub-checks">` +
        subs.map(s => `<span>${esc(s.name)} <span class="muted">(${s.answerType === 'mc' ? 'multiple choice' : s.answerType === 'pair' ? 'ordered pair' : 'typed answer'})</span></span>`).join('') +
        `</div></div>`;
    }
    html += '</div>';
  }
  app.innerHTML = html;
}

// =========================================================
// SETTINGS
// =========================================================
function showSettings() {
  app.innerHTML = `
    <h1>Settings</h1>
    <div class="card">
      <h2>Change my password</h2>
      <div class="row">
        <div class="field-group"><label class="field">New password (6+ characters)</label><input type="password" id="newPw"></div>
        <div class="field-group" style="align-self:flex-end"><button class="btn blue" id="savePw">Save</button></div>
      </div>
      <p class="muted" id="pwMsg"></p>
    </div>`;
  document.getElementById('savePw').onclick = async () => {
    const msg = document.getElementById('pwMsg');
    try {
      await api('/api/teacher/password', { password: document.getElementById('newPw').value });
      msg.textContent = 'Password updated.'; msg.className = 'muted';
      document.getElementById('newPw').value = '';
    } catch (e) { msg.textContent = e.message; msg.className = 'error'; }
  };
}
