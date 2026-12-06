# ⚗️ ChemClicks

> *Chemistry education, one click at a time.*

![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38BDF8?style=flat-square&logo=tailwindcss)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=flat-square&logo=supabase)
![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)

---

## 📖 Synopsis

**ChemClicks** is an interactive chemistry education web application built for students and instructors at the college level. The platform allows students to explore chemical concepts through click-driven modules — bridging the gap between passive reading and hands-on lab work. Instructors can assign modules, track progress, and assess understanding through built-in quizzes and simulations.

ChemClicks is developed as a senior capstone project at **California State University, Sacramento** for **CSC 190/191**.

---

## 🖼️ Screenshots & Prototypes

> *Prototype images and wireframes will be added here upon completion of the UI design phase.*

| View | Preview |
|------|---------|
| Landing Page | ![Landing 1](public/mockups/landing_1.png)|  
|  | ![Landing 2](public/mockups/landing_2.png)|
| Student Dashboard | `public/mockups/dashboard.png` *(placeholder)* |
| Quiz Module | `public/mockups/quiz.png` *(placeholder)* |
| Instructor View | `public/mockups/instructor.png` *(placeholder)* |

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

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | [Next.js 16](https://nextjs.org/) (App Router), React 19 |
| Language | TypeScript 6 |
| Styling | Tailwind CSS |
| Database | Supabase (PostgreSQL) |
| Auth | Supabase Auth |
| Linting | ESLint |
| Package Manager | npm |

---

## 🚀 Developer Instructions

### Prerequisites

- **Node.js** 22.13+ on the Node 22 LTS line (local/CI validation uses 22.22.2)
- **npm** v10+
- A separately approved [Supabase](https://supabase.com) development project for application flows; mocked tests require no project or credentials

### Local Setup

```bash
# 1. Clone the repository
git clone https://github.com/DerickT02/chemclicks.git
cd chemclicks

# 2. Install dependencies
npm ci

# 3. Set up environment variables
cp .env.example .env.local
# Fill in your Supabase credentials in .env.local

# 4. Run the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Environment Variables

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_server_only_service_role_key
```

Keep the service-role key out of source control and configure it in the
deployment environment as well as `.env.local`. It is used only by trusted
server code for student login and server-side student data access.

Do not link a shared project or apply migrations as a routine setup step.
Audit the deployed schema/Auth contract first and obtain separate explained
approval for each database/Auth change. SQL exists in both
`supabase/migrations/` and `src/lib/supabase/migration/`; historical files do not
prove which migrations are deployed. No fresh-database baseline is certified.

Teacher live updates require five separately reviewed migrations before deploying
that frontend; see [teacher live updates](docs/teacher-live-updates.md) for the
private Broadcast authorization, lightweight attempts RPC, fallback behavior,
and local/hosted validation steps.

Student login requires
`supabase/migrations/20260922191858_student_supabase_auth.sql`. It adds an
optional link from existing student records to Supabase Auth; no student data is
deleted. Existing students are linked on their next successful login. Students
still sign in with only their Student ID and classroom code. Supabase manages
the session cookies, while existing server-side checks continue to control
student data access.

### Branch Strategy

| Branch | Purpose |
|--------|---------|
| `main` | Stable, production-ready code |
| `dev` | Active integration branch |
| `feat/<name>` | Feature branches off `dev` |

#### Workflow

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

## 🧪 Testing

Tests use **Vitest 5** and React Testing Library. The default commands run only
mocked unit/component suites, without application `.env` credentials;
unmocked `fetch` is blocked. No Supabase project is required.

```bash
npm test                 # Safe unit/component suites
npm run test:watch       # Same safe selection, watch mode
npm run typecheck        # TypeScript, no emit
npm run lint

# A selected mocked suite
npm test -- tests/auth/student-login.test.ts
```

`tests/database/` is excluded, including database-writing **schema** tests.
Those suites create and delete real database and Auth records, so no script
runs them; use only a disposable Supabase project if you run them by hand.

The safe-checks GitHub workflow runs `npm ci`, `npm test`, TypeScript, and lint,
without Supabase secrets, database operations, migrations, or deployment.
Browser/E2E coverage is still pending; no `test:e2e` script is configured.
Mocked route/component checks do not certify browser or deployed-RPC behavior.

---

## 📦 Deployment

> *This section will be completed in CSC 191.*

Planned deployment pipeline:

- **Hosting:** [Vercel](https://vercel.com) (Next.js native)
- **Database:** Supabase hosted PostgreSQL
- **CI/CD:** GitHub Actions → auto-deploy on merge to `main`

```bash
# Build for production (CSC 191)
npm run build
npm run start
```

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

---


## 📄 License

This project is licensed under the MIT License. See [`LICENSE`](./LICENSE) for details.

---

<p align="center">
  Built with ☕ and too many chemistry puns at Sacramento State
</p>
