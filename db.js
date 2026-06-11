// MathBench database layer (Node built-in SQLite — no native compilation needed)
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');

// On hosts like Render, attach a persistent disk and set DATA_DIR to its mount path
// so the database survives restarts and redeploys.
const DATA_DIR = process.env.DATA_DIR || __dirname;
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'mathbench.db'));

db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS teachers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  pass_hash TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT 'Teacher'
);
CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  pass_hash TEXT NOT NULL,
  period TEXT NOT NULL DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS mastery (
  student_id INTEGER NOT NULL,
  subtype_key TEXT NOT NULL,
  mastered INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (student_id, subtype_key)
);
CREATE TABLE IF NOT EXISTS assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('homework','quiz')),
  title TEXT NOT NULL,
  penalty REAL NOT NULL DEFAULT 0,            -- homework: points lost per wrong answer
  points_required INTEGER NOT NULL DEFAULT 3, -- homework: points needed per topic
  questions_per_topic INTEGER NOT NULL DEFAULT 3, -- quiz
  source_ids TEXT NOT NULL DEFAULT '[]',      -- quiz: homework assignment ids it pulls from
  open INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS assignment_topics (   -- homework Part 1 (everyone)
  assignment_id INTEGER NOT NULL,
  subtype_key TEXT NOT NULL,
  PRIMARY KEY (assignment_id, subtype_key)
);
CREATE TABLE IF NOT EXISTS student_topics (      -- homework Part 2 (personalized)
  assignment_id INTEGER NOT NULL,
  student_id INTEGER NOT NULL,
  subtype_key TEXT NOT NULL,
  PRIMARY KEY (assignment_id, student_id, subtype_key)
);
CREATE TABLE IF NOT EXISTS pending_problems (    -- homework problem awaiting an answer
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assignment_id INTEGER NOT NULL,
  student_id INTEGER NOT NULL,
  part INTEGER NOT NULL,
  subtype_key TEXT NOT NULL,
  problem_json TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS attempts (            -- homework answer history
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assignment_id INTEGER NOT NULL,
  student_id INTEGER NOT NULL,
  part INTEGER NOT NULL,
  subtype_key TEXT NOT NULL,
  prompt TEXT NOT NULL,
  correct_answer TEXT NOT NULL,
  student_answer TEXT NOT NULL,
  correct INTEGER NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS quiz_questions (      -- generated once per student per quiz
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  assignment_id INTEGER NOT NULL,
  student_id INTEGER NOT NULL,
  idx INTEGER NOT NULL,
  subtype_key TEXT NOT NULL,
  problem_json TEXT NOT NULL,
  student_answer TEXT,
  correct INTEGER,
  answered_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_attempts ON attempts(assignment_id, student_id, subtype_key);
CREATE INDEX IF NOT EXISTS idx_qq ON quiz_questions(assignment_id, student_id);
`);

// Seed a default teacher account on first run.
const teacherCount = db.prepare('SELECT COUNT(*) AS c FROM teachers').get().c;
if (teacherCount === 0) {
  const pw = process.env.TEACHER_PASSWORD || 'changeme';
  db.prepare('INSERT INTO teachers (username, pass_hash, name) VALUES (?, ?, ?)')
    .run('teacher', bcrypt.hashSync(pw, 10), 'Teacher');
  console.log('Created teacher account -> username: teacher, password: ' + pw);
  console.log('(Change it after first login on the Settings tab.)');
}

module.exports = db;
