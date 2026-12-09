<p align="center">
  <img src="public/favicon.svg" alt="ChemClicks logo" width="120" height="120" />
</p>

<h1 align="center">ChemClicks</h1>

<p align="center">
  <em>Chemistry education, one click at a time.</em><br />
  Built by <strong>Team Byte Me</strong> · CSC 190/191 Senior Project · California State University, Sacramento
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript" alt="TypeScript 6" />
  <img src="https://img.shields.io/badge/Tailwind-4-38BDF8?style=flat-square&logo=tailwindcss" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=flat-square&logo=supabase" alt="Supabase" />
  <img src="https://img.shields.io/badge/Hosted%20on-Vercel-000000?style=flat-square&logo=vercel" alt="Vercel" />
  <img src="https://img.shields.io/badge/License-MIT-yellow?style=flat-square" alt="MIT License" />
</p>

---

## 📑 Table of Contents

- [About the Project](#-about-the-project)
- [Features](#-features)
- [Screenshots](#️-screenshots)
- [Team Members](#-team-members)
- [Tech Stack](#️-tech-stack)
- [Entity Relationship Diagram](#️-entity-relationship-diagram)
- [Download, Setup & Run](#-download-setup--run)
- [Testing](#-testing)
- [Deployment](#-deployment)
- [Contributing](#-contributing)
- [Resources](#-resources)
- [License](#-license)

---

## 📖 About the Project

**ChemClicks** is an interactive, web-based chemistry learning platform for introductory chemistry classrooms. Students work through guided, click-driven explorations, including building Bohr models for the first 20 elements, drawing Lewis dot structures for covalent and ionic compounds, and reading rulers and graduated cylinders in a measurement lab. After each exploration they take a server-graded quiz. Teachers create classes, share a classroom code, approve students, assign activities with optional open and close dates, and watch student progress and quiz results update live.

**Why we built it:** chemistry students often move straight from passive reading to hands-on lab work, with little in between to help them picture abstract ideas like electron shells, valence electrons, or measurement uncertainty. ChemClicks fills that gap with low-stakes, visual practice that students can repeat as often as they like. It also gives instructors one place to assign that practice and see who has finished it, without spreadsheets or paper worksheets. Students sign in with only a Student ID and classroom code, so no student email or password is needed.

---

## ✨ Features

| For students | For teachers |
|--------------|--------------|
| Join a class with a Student ID and classroom code (no password) | Create an account with email verification and password reset |
| **My assignments** work queue grouped by status | Create classes with a 6-character code (typed or generated) |
| Interactive explorations that save automatically (no start or finish buttons) | Approve pending students individually or all at once |
| Server-graded Bohr, Lewis, and Measurement quizzes | Assign activities with optional opening and closing dates |
| Saved attempt and quiz history for each assignment | Live progress, per-student attempt history, and recorded exploration time |
| Untracked **Practice labs** for free exploration | Disable a class while keeping its roster and history |

**Learning modules**

- ⚛️ **Bohr Models** — choose any of elements 1–20 to see its nucleus and electron shells, then explore stability and ionic charge by adjusting protons and electrons.
- 🧪 **Lewis Structures** — Lewis dot diagrams alongside a mini Bohr model, covalent molecules (H₂, O₂, N₂, H₂O, CO₂, NH₃, CH₄, and more) with single, double, and triple bonds, and charge-balanced ionic compounds (NaCl, MgO, CaF₂, Al₂O₃).
- 📏 **Measurement Lab** — read a ruler to the tenths and hundredths place, and read a graduated cylinder at the bottom of the meniscus.

**Automatic exploration tracking**

Students don't press buttons to start or finish an exploration. The assignment page tracks it for them:

- **Saved on first use.** As soon as a student clicks, drags, scrolls, or types inside the interactive exercise, ChemClicks saves their exploration participation and shows "Exploration saved." Opening the page alone doesn't count.
- **Only active time is timed.** While the page is open, it checks in with the server about every 30 seconds. Timing pauses when the tab is hidden, the window loses focus, the device goes offline, or the student is idle for 60 seconds, and it resumes when they return. Time spent in several tabs at once is only counted once.
- **Timing ends at the first quiz.** When a student starts their first quiz, the recorded time is locked in. Quiz-taking time is never added.
- **Teachers see the result.** Each student's progress card shows "Recorded exploration time before first quiz" next to their start, quiz, and completion times.
- **Review stays open.** After an assignment is complete or closed, students can still use the exercise to review, but no more time is recorded.

The server records time with the `record_assignment_exploration` database function, added in `supabase/migrations/20261109000000_automatic_assignment_exploration.sql`. That migration must be applied before this version of the app is deployed.

---

## 🖼️ Screenshots

### Public pages

#### Landing page
The public home page introduces the three learning modules and explains how teachers and students get started.

![ChemClicks landing page](public/screenshots/landing.png)

#### Teacher sign-in
Teachers sign in with a verified email and password. Links for account creation and password reset are on the same card.

![Teacher login page](public/screenshots/teacher-login.png)

#### Student sign-in
Students sign in with only the Student ID their teacher gave them and the classroom code. No email or password is required.

![Student login page](public/screenshots/student-login.png)

#### Joining a class
New students register with their name, Student ID, and classroom code. Their account stays pending until the teacher approves it.

![Join a class page](public/screenshots/join-class.png)

#### Classroom help
A built-in help page walks students and teachers through the full workflow, including how progress and quiz scores are saved.

![Classroom help page](public/screenshots/help.png)

### Teacher experience

#### Classrooms dashboard
Teachers see every class they own on the left. Selecting a class shows its classroom code (with a copy button), the pending and active student roster, and a control to disable the class.

![Teacher classrooms dashboard](public/screenshots/teacher-dashboard.png)

#### Assigning activities
Further down the dashboard, teachers pick an activity from the catalog, set optional opening and closing times, and manage the activities already assigned to the class.

![Assign an activity panel](public/screenshots/teacher-dashboard-activities.png)

#### Student progress for an activity
Each assigned activity has its own progress page, with a dropdown to switch activities and a search box for students. Each student card shows their progress through the steps (started, exploration finished, quiz passed), their quiz score, and when they started exploring. It also shows the **recorded exploration time before their first quiz** and when they took that quiz. The page updates live.

![Activity student progress page](public/screenshots/teacher-activity-progress.png)

#### Creating a class
Teachers name the class, add an optional section, and type or generate a six-character classroom code.

![Add a class form](public/screenshots/teacher-create-class.png)

### Student experience

#### My assignments
After signing in, students see their work queue grouped by status, with a button to open or resume each assignment and a button to take its quiz.

![Student My assignments page](public/screenshots/student-assignments.png)

#### An assignment
An assignment page states the goal and includes the interactive exercise. There are no start or finish buttons: the exploration saves automatically once the student uses the exercise, and "Exploration saved" appears at the top. Below the exercise are the student's saved exploration history, their quiz history, and the quiz itself.

![Student assignment page](public/screenshots/student-assignment.png)

### Practice labs

#### Labs index
Both students and teachers can open untracked practice labs to explore freely, without an assignment or quiz.

![Practice labs index](public/screenshots/labs-index.png)

#### Bohr Model lab
Students choose any of the first 20 elements and see its proton, valence-electron, and shell counts next to an interactive Bohr diagram.

![Bohr model lab](public/screenshots/lab-bohr.png)

#### Lewis Structures lab
A Bohr model of the selected element sits beside its Lewis dot diagram, which shows only the valence electrons. Ionic and covalent bonding sections follow further down.

![Lewis structures lab](public/screenshots/lab-lewis.png)

#### Measurement lab
Students drag the cursor along a ruler, or use the arrow keys, to measure to the nearest tenth of a centimeter. They then move on to a finer ruler and a graduated cylinder.

![Measurement lab](public/screenshots/lab-measurement.png)

### Early UI prototypes
Landing page mockups from the CSC 190 design phase:

| Prototype 1 | Prototype 2 |
|-------------|-------------|
| ![Landing mockup 1](public/mockups/landing_1.png) | ![Landing mockup 2](public/mockups/landing_2.png) |

---

## 👥 Team Members

**Team Byte Me**

| Name | Contact |
|------|---------|
| Tino Widrin | [@ll-twidrin-ll](https://github.com/ll-twidrin-ll) · twidrin@csus.edu |
| Derick Tolentino | [@DerickT02](https://github.com/DerickT02) · dtolentino@csus.edu |
| Alejandro Oropeza | [@arcTanMyAngle](https://github.com/arcTanMyAngle) · aoropeza3@csus.edu |
| Solomon Lee | [@solo-alu](https://github.com/solo-alu) · solomonlee@csus.edu |
| Caeden Harper | [@CaedenHarper](https://github.com/CaedenHarper) · caedenharper@csus.edu |
| Anh Ha | [@anha-cs](https://github.com/anha-cs) · anha@csus.edu |
| Nicholas Eovva | [@ImRuliad](https://github.com/ImRuliad) · nicholaseovva@csus.edu |
| Zac Bemis | [@zacbemis](https://github.com/zacbemis) · zacbemis@csus.edu |

To report a bug or ask a question, open an issue on the [ChemClicks issue tracker](https://github.com/DerickT02/chemclicks/issues).

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | [Next.js 16](https://nextjs.org/) (App Router), React 19 |
| Language | TypeScript 6 (strict) |
| Styling | Tailwind CSS 4 |
| Database | Supabase (PostgreSQL) |
| Auth | Supabase Auth (`@supabase/ssr`) |
| Hosting | Vercel |
| Testing | Vitest 5, React Testing Library |
| CI | GitHub Actions (`.github/workflows/checks.yml`) |
| Linting | ESLint 9 + `eslint-config-next` |
| Package Manager | npm |

---

## 🗂️ Entity Relationship Diagram

![ChemClicks ERD](public/ERD.png)

**Tables:** `STUDENTS` · `TEACHERS` · `CLASSES` · `CLASS_ACTIVITIES` · `ACTIVITES` · `QUESTIONS` · `ANSWERS` · `STUDENT_ATTEMPTS` · `ATTEMPT_RESPONSES` · `STUDENT_PROGRESS`

Key relationships:
- **Teachers** teach **Classes**, which have **Class Activities** linked to **Activities**
- **Students** belong to **Classes** and track progress via **Student Progress**
- **Student Attempts** log each quiz attempt and link to **Attempt Responses**
- **Questions** have **Answers** (supporting multiple correct answers via `allow_multiple_correct`)

---

## 🚀 Download, Setup & Run

### Prerequisites

- **Node.js** 22.13+ on the Node 22 LTS line (local/CI validation uses 22.22.2)
- **npm** v10+
- **Git**
- Access to a separately approved [Supabase](https://supabase.com) development project for application flows. The mocked tests need no project or credentials.

### 1. Download the code

```bash
# HTTPS
git clone https://github.com/DerickT02/chemclicks.git

# or SSH
git clone git@github.com:DerickT02/chemclicks.git

cd chemclicks
```

You can also download a ZIP from the GitHub repository page (**Code → Download ZIP**) and extract it.

### 2. Install dependencies

```bash
npm ci
```

### 3. Configure environment variables

```bash
cp .env.example .env.local
```

Fill in `.env.local` with the values from the Supabase dashboard (**Project Settings → API Keys**):

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_server_only_service_role_key
```

Keep the service-role key out of source control and configure it in the
deployment environment as well as `.env.local`. It is used only by trusted
server code for student login and server-side student data access.

### 4. Run the app

```bash
npm run dev               # Development server with hot reload
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

To run an optimized production build locally:

```bash
npm run build
npm run start             # Serves on port 3000 (use -p <PORT> to change)
```

---

## 🧪 Testing

ChemClicks uses **Vitest 5** and **React Testing Library** (configured in
`vitest.config.mts`). The default commands run mocked unit/component suites and
an isolated Next.js HTTP fixture, without application `.env` credentials;
unmocked `fetch` is blocked. No Supabase project is required. The HTTP fixture
builds a temporary app with the real proxy and error pages, mocks Supabase, and
makes loopback HTTP requests.

### Running the automated tests

```bash
npm test                 # Run all safe unit/component suites once
npm run test:watch       # Same selection, re-runs on save
npm run typecheck        # TypeScript strict check, no emit
npm run lint             # ESLint

# Run a single suite with per-test output
npm test -- tests/auth/student-login.test.ts --reporter=verbose
```

A passing run currently reports **127 test files and 1,480 tests**.

On Windows, `tests/routes/error-http-status.test.ts` symlinks `node_modules`
into a temporary app, which needs **Developer Mode** enabled (or an
administrator shell); otherwise it fails with `EPERM`.

### How the tests are organized

Suites live in `tests/`, grouped by feature:

| Folder | What it covers |
|--------|----------------|
| `tests/assignments/` | Assignment forms, scheduling, availability, prerequisites, progress, and the student work queue |
| `tests/auth/` | Teacher and student sign-in, sessions, and email verification |
| `tests/bohr/` | Bohr model explorer logic and the `BohrModelViewer` component |
| `tests/chemistry/` | Covalent and ionic compound data and their explorers |
| `tests/classes/` | Class names, class codes, and class creation |
| `tests/measurement/` | Ruler and graduated cylinder interactions, answer tolerance, and the measurement quiz |
| `tests/quiz/` | Bohr and Lewis quizzes, `QuizShell`, question validation, and randomization |
| `tests/routes/` | Page rendering, route handlers, the role-based proxy, and teacher live progress |
| `tests/ui/` | Shared components such as the navbar, rosters, dropdowns, and live classroom provider |
| `tests/testing/` | Guards that keep the default suite from reaching a real database or network |

To add a test, create a `*.test.ts` or `*.test.tsx` file in the matching folder and run `npm test`.

### Continuous integration

The **Safe checks** workflow ([`.github/workflows/checks.yml`](.github/workflows/checks.yml)) runs `npm ci`, `npm test`, TypeScript, and lint on every push and pull request, without Supabase secrets, database operations, migrations, or deployment. Results are on the repository's [Actions tab](https://github.com/DerickT02/chemclicks/actions).

### Database suites (excluded)

`tests/database/` is excluded, including database-writing **schema** tests.
Those suites create and delete real database and Auth records, so no script
runs them. Never run them against production; use only a disposable Supabase
project if you run them by hand.

### Manual smoke test

Mocked tests do not certify browser or deployed-RPC behavior, and no browser/E2E
(`test:e2e`) suite is configured yet. Before a release, run the app and check:

1. **Public pages:** `/`, `/login/teacher`, `/login/student`, and `/help` load with no console or server errors.
2. **Teacher flow:** sign in with a verified test teacher, open the Classrooms dashboard, copy a class code, view the roster, and open an assigned activity's progress.
3. **Student flow:** sign in with an approved test student, open **My assignments**, use an assignment's exercise until "Exploration saved" appears, submit a quiz, and view the saved history. Then, as the teacher, confirm the student's card shows a recorded exploration time.
4. **Practice labs:** open the Bohr Models, Lewis Structures, and Measurement labs and confirm they respond to clicks.

### Error response statuses

The proxy sets error statuses before page rendering: `/forbidden` returns 403,
`/auth/auth-code-error` returns 400, and `/error` returns 500. Denied admin
requests render the forbidden page with 403 without redirecting; role lookup
failures render the error page with 500. Refreshed session cookies are retained.

Next.js returns 500 for server rendering failures detected before streaming.
Errors discovered after a loading/Suspense boundary has streamed a 200 response,
or in the browser, can display error UI but cannot change the already-sent HTTP
status. Error boundary components do not control response statuses.

---

## 📦 Deployment

ChemClicks is deployed on **[Vercel](https://vercel.com)**, with the database and authentication hosted on **Supabase**.

### First-time setup

1. Sign in to Vercel with a GitHub account that can access this repository, then **Add New → Project** and import `chemclicks`.
2. Keep the **Next.js** framework preset and the default build settings.
3. Under **Environment Variables**, add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
4. Click **Deploy**, then copy the production URL (`https://<project-name>.vercel.app`).
5. In Supabase, open **Authentication → URL Configuration**. Set **Site URL** to the Vercel URL and add `<Vercel URL>/auth/callback` under **Redirect URLs**.

### Releasing an update

1. Run the release checks locally:
   ```bash
   npm ci
   npm test
   npm run typecheck
   npm run lint
   npm run build
   ```
2. Review and apply any new, approved SQL migrations in the Supabase SQL Editor **before** deploying the frontend.
3. Open a pull request from `dev` into `main`, confirm the checks pass, and review the Vercel preview URL.
4. Merge into `main`. Vercel builds and deploys that commit to production automatically.
5. Repeat the manual smoke test above against the production URL.

To roll back a bad release, open **Vercel → Deployments**, find the last working production deployment, and choose **Instant Rollback**. A Vercel rollback does not undo Supabase database changes.

### Self-hosting (alternative)

On any server with Node.js 22, clone the repository, create `.env.local` with the three variables above, then run `npm ci`, `npm run build`, and `npm run start` behind a reverse proxy such as Nginx. See the [Next.js deployment docs](https://nextjs.org/docs/app/getting-started/deploying).

---

## 🤝 Contributing

### Branch strategy

| Branch | Purpose |
|--------|---------|
| `main` | Stable, production code (deployed by Vercel) |
| `dev` | Active integration branch |
| `feat/<name>` | Feature branches off `dev` |

### Workflow

```bash
# Start a new feature
git checkout dev
git pull origin dev
git checkout -b feat/your-feature-name

# Commit often with semantic messages
git add .
git commit -m "feat: add quiz submission handler"
git push -u origin feat/your-feature-name

# Keep your branch up to date with dev
git fetch origin
git merge origin/dev

# Open a pull request → dev when complete
```

**Commit message format:** `<type>: <short description>`
Types: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`

---

## 📚 Resources

| Resource | Link |
|----------|------|
| General Docs | [devdocs.io](https://devdocs.io/) |
| JavaScript Basics | [javascript.info](https://javascript.info/) |
| TypeScript Docs | [typescriptlang.org/docs](https://www.typescriptlang.org/docs/) |
| Next.js Docs | [nextjs.org/docs](https://nextjs.org/docs) |
| Tailwind Docs | [tailwindcss.com/docs](https://tailwindcss.com/docs) |
| Supabase Docs | [supabase.com/docs](https://supabase.com/docs) |
| Vercel Docs | [vercel.com/docs](https://vercel.com/docs) |
| Vitest Docs | [vitest.dev](https://vitest.dev/) |

---

## 📄 License

This project is licensed under the MIT License. See [`LICENSE`](./LICENSE) for details.

---

<p align="center">
  Built with ☕ and too many chemistry puns at Sacramento State
</p>
