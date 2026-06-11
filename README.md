# MathBench

A math practice website for your classes — computer-generated problems, automatic scoring, two-part weekly homework, a mastery grid, and quizzes built from each student's own homework topics.

**Built for:** 7th grade, 8th grade, and Algebra 1. Comes with a starter library of 20 problem types; more can be added by editing one file (`generators.js`) or by asking an AI assistant to add them.

---

## What it does

**For you (the teacher):**
- Add students and hand out their usernames/passwords (Students tab).
- Create homework with two parts:
  - **Part 1** — the same topics for every student. Each topic must be earned to a point goal you set (correct = +1; wrong = −0, −0.25, −0.5, or −1, your choice per assignment; points never go below 0).
  - **Part 2** — personalized topics per student. Check boxes by hand, or click **Assign non-mastered topics** to give each student 5 (or any number) of topics they haven't mastered yet.
- Create quizzes that pull from the homeworks you pick: each student is quizzed on the Part 1 topics **plus their own Part 2 topics**, with however many questions per topic you choose. (Tip: 3+ per topic lets a student earn mastery in one quiz.)
- Watch the **Mastery grid**: a student who answers 3 quiz questions in a row correctly on a topic is automatically marked mastered. Click any cell to flip it manually.
- See live progress on every assignment.

**For students:** sign in, see open assignments, practice until each topic's points bar is full, and take quizzes (one try per question, saved as they go).

---

## Try it on your own computer (optional)

1. Install **Node.js** (version 22.5 or newer) from <https://nodejs.org> — choose the LTS download.
2. Put this folder somewhere easy to find, open a terminal/command prompt in it, and run:
   ```
   npm install
   npm start
   ```
3. Open <http://localhost:3000> in your browser.

First login: username **teacher**, password **changeme**. Change it right away on the **Settings** tab.

---

## Put it online (so students can use it)

The simplest path is **Render** (render.com) — roughly $7/month and no programming required. The same idea works on Railway or similar hosts.

1. **Create a free GitHub account** at github.com, click **New repository**, name it `mathbench`, and choose **uploading an existing file** — drag in everything in this folder **except** the `node_modules` folder (if present). Commit.
2. **Create a Render account** at render.com and choose **New → Web Service**, then connect your GitHub and pick the `mathbench` repository.
3. Settings to enter:
   - **Build command:** `npm install`
   - **Start command:** `npm start`
   - **Instance type:** the cheapest paid tier (the free tier erases your database).
4. **Add a disk** (this keeps your data safe): in the service's **Disks** section, add a disk — name it anything, set **Mount path** to `/data`, 1 GB is plenty.
5. **Add two environment variables** (Environment section):
   - `DATA_DIR` = `/data`
   - `TEACHER_PASSWORD` = a starting password you choose (optional; defaults to `changeme`)
6. Click **Deploy**. In a few minutes you'll get a web address like `https://mathbench.onrender.com` — that's what you and your students use. Sign in as **teacher** and change your password on the Settings tab.

That's it. Your database (students, assignments, all work) lives on the disk and survives restarts and updates.

---

## Everyday workflow

1. **Students tab** — add your roster once (name, username, password, period).
2. **Each week** — *New homework*: pick Part 1 topics, click *Assign non-mastered topics* for Part 2, set the point goal and penalty, create.
3. **Every two weeks** — *New quiz*: check the homeworks since the last quiz, set questions per topic, create. Students take it in class.
4. **Mastery grid** — watch ✓s fill in automatically from quizzes; override any cell by clicking it.
5. Close assignments (or delete them) from the Assignments tab when you're done.

## Good to know

- Typed answers accept whole numbers, decimals, negatives, and fractions like `3/4` or `-3/2`. "x = 5" also works.
- Refreshing the page never gives a student a new problem — they must answer the one they have.
- Quiz questions are generated per student and saved, so students can leave and come back.
- Adding a topic = adding one entry in `generators.js`. Each entry is a small recipe for making a random problem and its answer. An AI assistant can write new ones for you if you describe the problem type.
- To rename the app, search for "MathBench" in the files in the `public` folder.

## Files in this project

| File | What it is |
|---|---|
| `server.js` | The web server and all the rules (scoring, mastery, quizzes) |
| `generators.js` | The problem types — edit here to add topics |
| `db.js` | Sets up the database (created automatically on first run) |
| `public/` | The pages students and you see in the browser |
