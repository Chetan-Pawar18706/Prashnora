# Prashnora — Detailed Project Documentation

## Document Control

| Field | Value |
| --- | --- |
| Project | Prashnora — Quiz and Assessment Platform |
| Legacy repository name | Quizforge / QuizForge-Latest |
| Document version | 2.0 — Expanded detailed edition |
| Prepared on | 23 November 2026 |
| Status | Final academic documentation draft |
| Scope | Frontend, backend, database, design, testing, conclusion, references |
| Intended audience | Faculty guide, academic evaluator, developer, maintainer |
| Frontend stack | Angular 18, TypeScript 5.4, RxJS 7.8, standalone components |
| Backend stack | Node.js 18+, Express 4, ES modules |
| Database | MongoDB with Mongoose 8 |
| Authentication | JWT bearer tokens, bcryptjs hashing |
| Default frontend URL | `http://localhost:4200` |
| Default API URL | `http://localhost:5000/api` |
| Legacy database name | `quizforge` — retained intentionally for data continuity |

## Naming and Role Convention

The supplied index uses the academic labels **Admin**, **Faculty**, and **Student**. The implemented application has two runtime roles:

| Index label | Runtime role | Meaning |
| --- | --- | --- |
| Admin | `admin` | Full administrative control. |
| Faculty | `admin` acting as quiz author | Creates quizzes, questions, scoring rules, and controls answer-key release. There is no separate `faculty` role in the database. |
| Student | `player` | Registers, browses published quizzes, attempts once, and views results. |

Wherever this document says **Faculty**, it means the quiz-authoring capability available to an `admin` user. Wherever it says **Student**, it means a `player` user.

## Table of Contents

1. [Introduction](#1-introduction)
2. [System Information](#2-system-information)
3. [Requirement Analysis](#3-requirement-analysis)
4. [ER Diagram](#4-er-diagram)
5. [Data Flow Diagram (DFD)](#5-data-flow-diagram-dfd)
6. [Data Dictionary](#6-data-dictionary)
7. [Design](#7-design)
8. [Testing](#8-testing)
9. [Project Conclusion](#9-project-conclusion)
10. [References](#10-references)

## Abbreviations

| Abbreviation | Expansion |
| --- | --- |
| API | Application Programming Interface |
| CORS | Cross-Origin Resource Sharing |
| CRUD | Create, Read, Update, Delete |
| DFD | Data Flow Diagram |
| ER | Entity-Relationship |
| FK | Foreign Key |
| JWT | JSON Web Token |
| PK | Primary Key |
| UI | User Interface |
| UX | User Experience |
| ODM | Object Data Modeling |

---

## 1. Introduction

### 1.1 Core Purpose

#### 1.1.1 Problem Statement

Traditional classroom and paper-based assessment creates several problems:

- Faculty spend significant time preparing question papers, distributing them, collecting responses, and marking them.
- Manual marking is inconsistent and prone to human error.
- Students receive feedback late, often after the next class, which reduces the learning value.
- Historical answer sheets are difficult to search, preserve, and review.
- Answer keys can leak before the assessment window closes.
- There is no automatic leaderboard, attempt history, or performance trail.

#### 1.1.2 Proposed Solution

Prashnora is a full-stack web application that digitizes the complete assessment lifecycle:

1. An admin/faculty user creates a quiz with metadata, questions, options, explanations, marks, and a secret answer key.
2. The quiz is saved in MongoDB with embedded questions and options.
3. The admin publishes the quiz so students can see it.
4. A student registers, logs in, opens the quiz, and answers within a timer.
5. On submission, the backend evaluates answers, applies negative marking, stores the attempt with a question snapshot, and returns a score summary.
6. The student immediately sees a scorecard with score, grade, correct/wrong/skipped counts, percentage, time taken, and submission date.
7. Correct answers remain hidden until the admin unlocks the quiz with its secret. Once released, the student can open a detailed answer review.

#### 1.1.3 Scope of the System

**In scope**

- User registration and login.
- Admin and player role separation.
- Quiz creation, editing, publishing, and deletion.
- Per-question images through URL or base64 upload.
- Timed quiz attempts with palette and mark-for-review.
- One attempt per player per quiz.
- Server-side scoring with positive and negative marks.
- Scorecards, attempt history, and answer review.
- Admin overview, filters, search, and leaderboard.
- Answer-key gating with hashed secrets.
- Responsive premium UI with dark/light themes.

**Out of scope for the current version**

- Separate Faculty login role.
- Essay, matching, or coding question types.
- Email/SMS notifications.
- Question bank reuse across quizzes.
- Live proctoring.
- Multi-college tenancy.
- Automated test suite in the repository.
- Mobile native application.

#### 1.1.4 Stakeholders

| Stakeholder | Need fulfilled by Prashnora |
| --- | --- |
| Faculty / Admin | Fast quiz authoring, publishing control, secure answer key, attempt analytics. |
| Student / Player | Easy browsing, timed attempt, instant result, saved scorecard, review after release. |
| Institution | Centralized assessment records, reduced paperwork, consistent grading. |
| Developer / Maintainer | Modular code, clear API, documented data model, reproducible setup. |
| Evaluator | Evidence of full-stack design, security awareness, testing, and documentation. |

#### 1.1.5 Success Criteria

The project is considered successful when:

- A new user can register and log in without manual intervention.
- An admin can create a valid quiz with four options and one correct answer per question.
- A player can see only published quizzes.
- A player can submit only one attempt per quiz.
- Scores match the configured positive and negative marking rules.
- Answer review is unavailable until the admin unlocks the answer key.
- Historical reviews remain unchanged after quiz edits.
- The frontend production build completes successfully.
- The backend starts and all API smoke checks pass against MongoDB.

### 1.2 User Roles (Admin, Faculty, Student)

#### 1.2.1 Role Definitions

| Role label | Database value | Description |
| --- | --- | --- |
| Admin | `admin` | Can manage quizzes, answer keys, attempts, leaderboard, and platform-level data. |
| Faculty | `admin` with authoring responsibility | The academic name for the admin user who builds and publishes quizzes. |
| Student | `player` | Can attempt published quizzes and access only their own attempts. |

#### 1.2.2 Permission Matrix

| Capability | Admin / Faculty | Student / Player | Enforcement |
| --- | --- | --- | --- |
| Register account | Yes — creates player by default | Yes | Public API |
| Login | Yes | Yes | Public API |
| View own profile | Yes | Yes | `requireAuth` |
| Browse published quizzes | Yes | Yes | `optionalAuth` + query filter |
| Browse drafts | Yes via `scope=all` | No | Backend role filter |
| Create quiz | Yes | No | `requireRole('admin')` |
| Edit any quiz | Yes | No | `requireRole('admin')` |
| Delete quiz and attempts | Yes | No | `requireRole('admin')` |
| Publish / unpublish | Yes | No | `requireRole('admin')` |
| Set answer-key secret | Yes | No | Editor page + admin API |
| Unlock / lock answer key | Yes | No | Admin API |
| Start attempt | Allowed but normally admin uses overview | Yes | `requireRole('player','admin')` |
| Submit one attempt | Yes | Yes | Unique index |
| View own history | Yes | Yes | `requireAuth` |
| View own scorecard | Yes | Yes | Owner check |
| View detailed review | Yes | Only after unlock | Backend gating |
| View all attempts | Yes | No | Admin API |
| View leaderboard | Yes | No | `adminGuard` + API |
| Delete attempts | Yes | No | Admin API |
| Access quiz editor routes | Yes | No | `adminGuard` |

#### 1.2.3 Role Resolution Flow

1. User logs in through `POST /api/auth/login`.
2. Backend verifies the bcrypt password hash.
3. Backend signs a JWT containing user id and role.
4. Frontend stores `prashnora_token` and `prashnora_user` in `localStorage`.
5. `AuthService.currentUser()` exposes the role as a signal.
6. `authGuard` blocks anonymous access to protected routes.
7. `adminGuard` blocks non-admin access to admin routes.
8. Backend independently verifies the token and role on every protected request.

#### 1.2.4 Faculty Journey

1. Login as admin.
2. Open **Admin Dashboard → Create New Quiz**.
3. Enter title, description, category, difficulty, and duration.
4. Add one or more questions.
5. For each question, enter text, optionally add an image, add four options, mark one correct option, add explanation, set points and negative points.
6. Set a 12–72 character answer-key secret.
7. Save as draft or publish.
8. Monitor attempts from Recent Attempts and leaderboard.
9. Enter the quiz secret to unlock answers when ready.

#### 1.2.5 Student Journey

1. Register or login as player.
2. Open dashboard or Explore Quizzes.
3. Select a published quiz.
4. Read instructions and start the timer.
5. Answer questions, move with the palette, mark items for review.
6. Submit manually or wait for auto-submit at timeout.
7. Read scorecard immediately.
8. Reopen saved scorecard later from attempt history.
9. Open detailed answer review after the faculty member unlocks the answer key.

### 1.3 Key Features

#### 1.3.1 Secure Authentication

- Registration creates a player account by default.
- Passwords are hashed with bcrypt cost 10 and never returned by the API.
- Login returns a signed JWT used as a bearer token.
- Auth endpoints are rate limited to 30 requests per 10 minutes per IP.
- Expired or invalid tokens clear the session and redirect to login.
- Legacy `quizforge_token` / `quizforge_user` keys migrate to `prashnora_token` / `prashnora_user`.

#### 1.3.2 Role-Based Access Control

- Frontend guards: `authGuard`, `adminGuard`, `quizExitGuard`.
- Backend middleware: `requireAuth`, `requireRole`, `optionalAuth`.
- Admin-only surfaces: editor, leaderboard, admin review, overview, answer-key controls.
- Player surfaces: explore, profile, quiz play, own history, own scorecard.

#### 1.3.3 Quiz Builder

- Dynamic add/remove question form.
- Exactly four options per question.
- Exactly one correct option enforced by Mongoose validation.
- Per-question points (`min: 1`) and negative points (`0 ≤ negativePoints ≤ points`).
- Optional explanation text.
- Optional question image using remote URL or base64 upload up to 3 MB.
- Per-quiz secret field with 12–72 character rule; leaving blank during edit keeps the existing secret.

#### 1.3.4 Publishing Workflow

- `isPublished` controls student visibility.
- `GET /api/quizzes` returns published quizzes for players.
- Admin can request `scope=all` to include drafts.
- Publishing does not automatically unlock answers.
- Editing questions or changing the secret re-locks the answer key.

#### 1.3.5 Timed Attempt Interface

- Countdown timer derived from `durationInMinutes`.
- Progress bar bound to `progressPercent`.
- Question palette with answered/visited/marked states.
- Mark-for-review and next navigation.
- Exit guard warns or auto-submits when leaving an active attempt.
- Timeout triggers automatic submission.

#### 1.3.6 One-Attempt Enforcement

- Unique compound index `{ user: 1, quiz: 1 }`.
- Backend checks existing attempt before evaluation.
- Concurrent submissions cannot both succeed because the database enforces uniqueness.
- Duplicate legacy data must be cleaned before the index can build.

#### 1.3.7 Automatic Scoring

- Correct answer: award `points`.
- Wrong answer: deduct `negativePoints`.
- Skipped answer: zero marks.
- Final score is clamped at zero minimum.
- `maxScore` is the sum of all question points.
- `percentage` is computed from `score / maxScore * 100`.
- Counts stored: `correctCount`, `wrongCount`, `skippedCount`.
- Time taken stored: `timeTakenSeconds`.

#### 1.3.8 Answer-Key Gating

- Secret stored as bcrypt hash in `answerKeySecretHash` with `select: false`.
- Secret is never returned by any API response.
- Admin unlocks by submitting the plaintext secret for that quiz.
- `isAnswerKeyUnlocked` becomes true only after successful verification.
- Lock endpoint hides answers again.
- Review API refuses detailed correct answers while locked.

#### 1.3.9 Attempt Snapshots

- At submission, the backend copies question text, options, correct option id, explanation, points, and negative points into the attempt.
- Later edits to the quiz do not change historical review.
- Legacy attempts without snapshots fall back to live quiz data where possible.

#### 1.3.10 Scorecard and Review

- Circular score ring, grade label, grade remark.
- Score, max score, percentage, time taken.
- Correct/wrong/skipped distribution.
- Marks from correct answers and negative marks lost.
- Submission date with `dd MMM yyyy` formatting.
- Detailed review shows selected option, correct option, marks, and explanation after unlock.

#### 1.3.11 Admin Analytics

- Totals: quizzes, published, drafts, attempts.
- Recent attempts list with filters: student name, quiz title, category, level, date.
- Search across quizzes.
- Leaderboard with global and per-quiz ranks.
- Delete controls for individual, per-user, and per-quiz attempts.

#### 1.3.12 Premium UI and UX

- Dark theme by default with light theme toggle.
- Indigo/violet/cyan design tokens.
- Glassmorphism cards and soft shadows.
- Reusable `BrandLogoComponent` across navbar, auth, landing, dashboard, and favicon.
- Global toast notifications.
- Responsive grids that collapse at 1100px/900px/768px/640px breakpoints.

### 1.4 System Impact

#### 1.4.1 Academic Impact

| Area | Before Prashnora | After Prashnora |
| --- | --- | --- |
| Question paper creation | Manual typing/printing | Reusable digital quiz builder |
| Grading | Manual, slow, error-prone | Automatic and deterministic |
| Feedback | Delayed by days | Immediate scorecard |
| Answer review | Paper-based discussion | Structured review with explanations |
| Attempt history | Physical storage | Searchable database records |
| Performance tracking | Manual registers | Dashboard and leaderboard |

#### 1.4.2 Operational Impact

- Single source of truth for users, quizzes, and attempts.
- Reduced dependency on physical infrastructure.
- Role separation reduces accidental data exposure.
- Admin can control answer release centrally.
- Deletion operations cascade through attempts when a quiz is removed.

#### 1.4.3 Business Impact

- Self-hostable solution with no per-user licensing cost.
- Suitable for coaching institutes, colleges, corporate training, and online courses.
- Extensible architecture allows future SaaS multi-tenancy.
- Consistent assessment experience improves learner engagement.

#### 1.4.4 Technical Impact

- Demonstrates full-stack architecture with clear separation of concerns.
- Uses modern Angular signals and standalone components.
- Uses MongoDB embedded documents for read-efficient quiz delivery.
- Uses database indexes for common query paths.
- Maintains historical integrity through snapshots.

---

## 2. System Information

### 2.1 Flow Diagram

#### 2.1.1 High-Level System Flow

```mermaid
flowchart TD
    V[Visitor] --> H[Home Page]
    H --> A{Authenticated?}
    A -- No --> L[Login / Register]
    A -- Yes --> R{Role}
    L --> T[JWT generated and stored]
    T --> R
    R -- admin/faculty --> AD[Admin Dashboard]
    R -- player/student --> PD[Player Dashboard]

    AD --> AD1[Quiz Editor]
    AD1 --> AD2[Question Builder]
    AD2 --> AD3[Scoring Rules + Secret]
    AD3 --> AD4[Save Draft / Publish]

    AD --> AD5[Overview + Filters]
    AD --> AD6[Leaderboard]
    AD --> AD7[Unlock / Lock Answer Key]
    AD --> AD8[Admin Attempt Review]

    PD --> PD1[Recommended Quiz]
    PD --> PD2[Explore Quizzes]
    PD2 --> PD3[Quiz Player]
    PD3 --> PD4[Answer / Mark for Review]
    PD4 --> PD5[Submit / Auto-submit]
    PD5 --> PD6[Scorecard]
    PD6 --> PD7[Attempt History]
    AD7 -->|Released key| PD7

    AD4 --> DB[(MongoDB)]
    AD5 --> DB
    AD6 --> DB
    PD5 --> DB
    DB --> AD5
    DB --> PD7
```

#### 2.1.2 Detailed Step-by-Step Flow

| Step | Actor | Action | System response | Data touched |
| --- | --- | --- | --- | --- |
| 1 | Visitor | Opens home page | Landing content rendered | None |
| 2 | Visitor | Clicks login/register | Auth form displayed | None |
| 3 | User | Submits credentials | Backend validates, hashes/verifies, signs JWT | `users` |
| 4 | Frontend | Stores token/user | Auth signals update, navigation unlocks | localStorage |
| 5 | Guard | Route requested | `authGuard`/`adminGuard` checks role | Client state |
| 6 | Faculty | Opens editor | Quiz form rendered | None |
| 7 | Faculty | Saves quiz | Mongoose validation + insert/update | `quizzes` |
| 8 | Faculty | Publishes quiz | `isPublished=true` | `quizzes` |
| 9 | Student | Browses quizzes | Published-only list returned | `quizzes` |
| 10 | Student | Starts attempt | Existing-attempt check | `attempts` |
| 11 | Student | Answers questions | Client state and palette update | Session memory |
| 12 | Timer | Reaches zero | Auto-submit triggered | Attempt payload |
| 13 | Backend | Receives submission | Snapshot, scoring, unique insert | `attempts` |
| 14 | Frontend | Receives result | Scorecard rendered | Response state |
| 15 | Faculty | Unlocks answers | Secret hash compared | `quizzes` |
| 16 | Student | Opens review | Review API returns correct answers if unlocked | `attempts`, `quizzes` |

#### 2.1.3 Attempt State Machine

```mermaid
stateDiagram-v2
    [*] --> NotStarted
    NotStarted --> InProgress: start quiz
    InProgress --> InProgress: answer / mark / navigate
    InProgress --> Submitted: submit
    InProgress --> Submitted: timeout auto-submit
    InProgress --> Submitted: exit guard flush
    Submitted --> ScorecardShown
    ScorecardShown --> ReviewLocked: answer key locked
    ScorecardShown --> ReviewUnlocked: answer key unlocked
    ReviewLocked --> ReviewUnlocked: faculty unlocks
    ReviewUnlocked --> ReviewLocked: faculty locks
```

#### 2.1.4 Error Paths

| Error condition | Handling |
| --- | --- |
| Invalid credentials | Show auth error; no token issued. |
| Expired token | Clear session and redirect to `/login`. |
| Player accesses admin route | Guard redirects or API returns 403. |
| Quiz has zero questions | Mongoose validation blocks save. |
| Question has wrong option count | Validation message shown. |
| Second attempt submitted | Backend returns conflict/unique-index error. |
| Timeout while offline | Frontend auto-submits when able; exit guard flushes active attempt. |
| Wrong answer-key secret | Error shown; key remains locked. |
| Image fails to load | Fallback UI shown; `no-referrer` prevents hotlink blocking. |

### 2.2 Purpose / Objectives

#### 2.2.1 Primary Objectives

1. **Automation** — Replace manual quiz creation and marking with a digital workflow.
2. **Security** — Protect credentials, answer keys, and role-restricted data.
3. **Integrity** — Ensure one attempt per quiz and immutable historical reviews.
4. **Usability** — Provide clear dashboards, navigation, and immediate feedback.
5. **Scalability** — Use modular architecture that can grow with users and quizzes.
6. **Maintainability** — Keep frontend/backend code organized and documented.
7. **Observability** — Give admins overview data and attempt filters.

#### 2.2.2 Secondary Objectives

- Support optional question images.
- Support per-question marking schemes.
- Provide grade labels and remarks.
- Provide a leaderboard.
- Persist theme preference locally.
- Provide reusable UI components and design tokens.
- Keep legacy session compatibility during rebrand.

#### 2.2.3 Design Principles

| Principle | Application in Prashnora |
| --- | --- |
| Least privilege | Players cannot access admin APIs; admins unlock answers explicitly. |
| Server-side authority | Scoring and attempt uniqueness are enforced by backend/database, not only UI. |
| Fail safely | Invalid tokens clear session; validation errors surface clearly. |
| Immutability of history | Attempt snapshots preserve past quiz state. |
| Separation of concerns | Routes, models, middleware, services, pages, shared components. |
| Progressive enhancement | Responsive layouts work from desktop down to mobile. |
| Explicit state | Published/locked/unlocked flags are stored, not inferred from UI. |

#### 2.2.4 Acceptance Criteria

| ID | Criterion | Verification |
| --- | --- | --- |
| AC-1 | New player can register and login | Auth smoke |
| AC-2 | Admin can create and publish a valid quiz | Quiz smoke |
| AC-3 | Player sees only published quizzes | API filter check |
| AC-4 | One attempt per quiz is enforced | Duplicate attempt smoke |
| AC-5 | Score matches configured marks | Scoring smoke |
| AC-6 | Answer review blocked while locked | Answer-key smoke |
| AC-7 | Historical review survives quiz edit | Snapshot review check |
| AC-8 | Frontend builds for production | `npm run build` |
| AC-9 | UI layouts do not overlap | Manual responsive inspection |
| AC-10 | Progress bar matches percentage text | Manual UI check |

### 2.3 Advantages

| # | Advantage | Detailed explanation |
| --- | --- | --- |
| 1 | Automated grading | Backend evaluates every answer and stores score/counts, removing manual marking. |
| 2 | Immediate feedback | Student sees a scorecard on submission instead of waiting for a class discussion. |
| 3 | One-attempt integrity | Unique database index prevents accidental or intentional duplicate submissions. |
| 4 | Stable history | Question snapshots make old reviews independent of later quiz edits. |
| 5 | Secure answer release | Hashed per-quiz secret prevents casual exposure of correct answers. |
| 6 | Role isolation | Guards and middleware ensure students cannot reach authoring/analytics functions. |
| 7 | Flexible scoring | Each question can carry its own positive and negative marks. |
| 8 | Visual assessment | Images can be attached to questions for diagrams and practical questions. |
| 9 | Rich review | Explanation text helps learning, not just result display. |
| 10 | Admin visibility | Recent attempts, filters, and leaderboard expose useful operational data. |
| 11 | Consistent UI | Global tokens and shared components keep the product visually coherent. |
| 12 | Responsive design | Layouts collapse gracefully on smaller screens. |
| 13 | Theme support | Dark/light preference persists in localStorage. |
| 14 | Maintainable API | Express routes are grouped by domain: auth, quizzes, attempts. |
| 15 | Low deployment cost | Open-source stack can be self-hosted without licence fees. |
| 16 | Extensible model | Conceptual tables in 6.3 show a path to multi-college academic expansion. |
| 17 | Reproducible setup | `.env.example`, npm scripts, and build commands document startup. |
| 18 | Accessibility cues | Progressbar ARIA attributes, labelled buttons, clear focusable controls. |

### 2.4 Disadvantages

| # | Limitation | Impact | Current mitigation / future action |
| --- | --- | --- | --- |
| 1 | Only MCQ questions | Cannot assess essay or coding skills | Add new question types in future. |
| 2 | Two runtime roles only | Faculty must use admin account | Add explicit faculty role if institution requires it. |
| 3 | No question bank | Questions cannot be reused across quizzes | Introduce reusable Question collection. |
| 4 | No question shuffling | Pattern memorisation possible | Add seeded random ordering. |
| 5 | No email notifications | Users must return to app for updates | Add mail service integration. |
| 6 | No password reset | Forgotten password needs admin intervention | Add token-based reset flow. |
| 7 | No refresh token | User must re-login after expiry | Implement rotating refresh tokens. |
| 8 | In-memory rate limiting | Resets on restart; not multi-instance safe | Use Redis-backed limiter. |
| 9 | Hardcoded API base URL | Environment switching needs code edit at one file | Use runtime environment config. |
| 10 | No CI test suite | Regressions rely on manual/smoke verification | Add Jest/Supertest/Cypress with GitHub Actions. |
| 11 | Single database name | Legacy `quizforge` name retained | Introduce configurable DB name for new deployments. |
| 12 | Base64 image storage | Large quiz documents can grow | Move uploads to object storage in future. |
| 13 | No proctoring | High-stakes exams need monitoring | Add webcam/tab-switch auditing later. |
| 14 | No pagination on all lists | Large datasets may slow pages | Add server-side pagination. |
| 15 | Conceptual academic tables not implemented | College/stream/division features absent | Implement phased multi-tenant model from 6.3. |
| 16 | No offline mode | Attempts require connectivity | Add local draft saving with sync. |
| 17 | No export of results | Reports must be copied manually | Add CSV/PDF export. |
| 18 | No soft delete | Deleted records are removed permanently | Implement archive tables from 6.3. |

---

## 3. Requirement Analysis

### 3.1 Hardware Requirements

#### 3.1.1 Development Environment

| Component | Minimum | Recommended | Reason |
| --- | --- | --- | --- |
| CPU | Dual-core 1.8 GHz | Quad-core 2.5 GHz+ | Angular builds and MongoDB need parallel work. |
| RAM | 4 GB | 8–16 GB | Dev server, MongoDB, browser DevTools. |
| Storage | 10 GB free | 50 GB SSD | Dependencies, build output, database. |
| Network | 1 Mbps | 10 Mbps+ | npm installs and API calls. |
| Display | 1024×768 | 1920×1080 | Dashboard grids and editor forms. |

#### 3.1.2 Server Environment

| Component | Minimum | Recommended | Notes |
| --- | --- | --- | --- |
| CPU | 2 vCPU | 4 vCPU | Node.js is single-threaded but can run behind a process manager. |
| RAM | 2 GB | 4 GB+ | MongoDB working set grows with attempts. |
| Storage | 20 GB SSD | 100 GB SSD | Backups and JSON image data increase size. |
| Network | 10 Mbps | 100 Mbps | Concurrent users and image delivery. |
| OS | Windows/Linux/macOS | Ubuntu LTS | Linux preferred for production. |

#### 3.1.3 Client / Browser Requirements

| Item | Requirement |
| --- | --- |
| Browser | Latest Chrome, Edge, Firefox, or Safari |
| RAM | 2 GB minimum |
| Display | 1024×768 minimum, 1366×768 recommended |
| JavaScript | ES2020+ support |
| Network | Stable connection during attempts |
| Storage | localStorage enabled for auth/theme |

### 3.2 Software Requirements

#### 3.2.1 Backend Dependencies

| Package | Version in `package.json` | Purpose |
| --- | --- | --- |
| `express` | `^4.19.2` | REST routing and middleware pipeline. |
| `mongoose` | `^8.5.1` | Schemas, validation, queries, indexes. |
| `bcryptjs` | `^2.4.3` | Password and answer-key secret hashing. |
| `jsonwebtoken` | `^9.0.2` | JWT signing and verification. |
| `cors` | `^2.8.5` | Cross-origin access from Angular. |
| `dotenv` | `^16.4.5` | Load `.env` into `process.env`. |
| `morgan` | `^1.10.0` | HTTP request logging. |
| `nodemon` | `^3.1.4` | Development auto-restart. |

#### 3.2.2 Frontend Dependencies

| Package | Version in `package.json` | Purpose |
| --- | --- | --- |
| `@angular/core` | `^18.0.0` | Component and signal runtime. |
| `@angular/common` | `^18.0.0` | Common directives and pipes. |
| `@angular/router` | `^18.0.0` | Routing and guards. |
| `@angular/forms` | `^18.0.0` | Template-driven forms. |
| `rxjs` | `^7.8.1` | Observable HTTP streams. |
| `typescript` | `^5.4.5` | Type checking. |
| `@angular/cli` | `^18.0.1` | Build and serve tooling. |

#### 3.2.3 Environment Variables

| Variable | Required | Example | Notes |
| --- | --- | --- | --- |
| `PORT` | No | `5000` | API port. |
| `MONGODB_URI` | Yes | `mongodb://127.0.0.1:27017/quizforge` | Database connection. |
| `JWT_SECRET` | Yes | long random string | Use 32+ characters in production. |
| `CLIENT_URL` | No | `http://localhost:4200` | CORS allowed origin. |
| `ADMIN_NAME` | No | `Admin User` | Bootstrap admin display name. |
| `ADMIN_EMAIL` | No | `admin@prashnora.com` | Bootstrap login email. |
| `ADMIN_PASSWORD` | No | strong password | Bootstrap password. |

#### 3.2.4 Setup Commands

```bash
# Backend
cd backend
npm install
cp .env.example .env
# edit .env
npm run dev          # or npm start
npm run seed:admin   # optional manual bootstrap
```

```bash
# Frontend
cd frontend
npm install
npm start
npm run build
```

#### 3.2.5 Project Directory Structure

```text
Quizforge/
├── backend/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── app.js
│       ├── server.js
│       ├── config/
│       │   ├── db.js
│       │   └── env.js
│       ├── middleware/
│       │   ├── auth.js
│       │   ├── errorHandler.js
│       │   ├── rateLimit.js
│       │   └── securityHeaders.js
│       ├── models/
│       │   ├── User.js
│       │   ├── Quiz.js
│       │   └── Attempt.js
│       ├── routes/
│       │   ├── auth.js
│       │   ├── quizzes.js
│       │   └── attempts.js
│       ├── scripts/
│       │   └── seedAdmin.js
│       └── utils/
│           └── token.js
├── frontend/
│   ├── package.json
│   ├── public/
│   │   ├── favicon.svg
│   │   └── favicon.png
│   └── src/
│       ├── index.html
│       ├── main.ts
│       ├── styles.css
│       └── app/
│           ├── app.component.ts
│           ├── app.config.ts
│           ├── app.routes.ts
│           ├── core/
│           │   ├── config/api.ts
│           │   ├── guards/
│           │   ├── interceptors/
│           │   ├── models/
│           │   └── services/
│           ├── pages/
│           └── shared/
├── README.md
├── DOCUMENTATION.md
└── documentionddetailed.md
```

### 3.3 System Modules (Admin, Faculty, Student)

#### 3.3.1 Admin Module

**Responsibilities**

- Platform overview and metrics.
- Quiz library management.
- Answer-key lifecycle control.
- Attempt management and review.
- Leaderboard and rank computation.

**Sub-functions**

| Sub-function | UI location | API / data |
| --- | --- | --- |
| View totals | Dashboard stat cards | `GET /api/attempts/admin/overview` |
| Search quizzes | Quiz Library | Client-side `filterQuizzes` |
| Filter attempts | Recent Attempts | Client-side `filterRecentAttempts` |
| Activate/deactivate | Quiz Library card | `PATCH /api/quizzes/:id` |
| Edit quiz | Quiz editor route | `PATCH /api/quizzes/:id` |
| Delete quiz | Quiz Library card | `DELETE /api/quizzes/:id` |
| Unlock answers | Quiz Library card | `POST /api/quizzes/:id/answer-key/unlock` |
| Lock answers | Quiz Library card | `POST /api/quizzes/:id/answer-key/lock` |
| Review attempt | Admin review route | `GET /api/attempts/:id/review` |
| Leaderboard | `/admin/leaderboard` | `GET /api/attempts/admin/leaderboard` |

**Business rules**

- Only admins may unlock/lock answer keys.
- A quiz with no stored secret cannot be unlocked; UI shows setup guidance.
- Deleting a quiz also deletes its attempts.
- Admin may delete attempts individually, by user, or by quiz.

#### 3.3.2 Faculty Module (Quiz Authoring)

**Responsibilities**

- Define quiz metadata.
- Build questions and options.
- Configure scoring.
- Add explanations and images.
- Control publication and secret.

**Sub-functions**

| Sub-function | Validation |
| --- | --- |
| Quiz title required | Non-empty trimmed string. |
| Slug unique | Lowercase unique value. |
| Duration ≥ 1 | Mongoose `min: 1`. |
| Questions ≥ 1 | Custom validator. |
| Options exactly 4 | Custom validator. |
| Correct options exactly 1 | Custom validator. |
| Points ≥ 1 | Mongoose `min: 1`. |
| Negative points 0..points | Custom validator. |
| Secret 12–72 chars | Frontend/editor validation. |

**Authoring workflow**

1. Open `/admin/quizzes/new` or `/admin/quizzes/:id/edit`.
2. Fill quiz metadata.
3. Add question blocks.
4. Optionally add image URL or upload file.
5. Mark one correct option.
6. Set points/negative points/explanation.
7. Save secret on create/edit only.
8. Publish when ready.

#### 3.3.3 Student Module (Player)

**Responsibilities**

- Browse and start published quizzes.
- Maintain attempt session state.
- Submit answers.
- View scorecard and history.
- Open review after unlock.

**Sub-functions**

| Sub-function | UI | API / state |
| --- | --- | --- |
| Browse quizzes | Dashboard/Explore | `GET /api/quizzes` |
| Start quiz | Quiz play page | Existing-attempt check |
| Answer question | Question card | Local question state |
| Mark for review | Palette | Local state |
| Track timer | Header | Countdown from duration |
| Progress bar | Header | `progressPercent` computed |
| Submit | Submit button / timeout | `POST /api/attempts/:quizId/submit` |
| Scorecard | Result view | Submission response |
| History | Dashboard/Profile | `GET /api/attempts/me/history` |
| Review | Review route | `GET /api/attempts/:id/review` |

#### 3.3.4 Module Interaction Matrix

| From / To | Admin | Faculty/Editor | Student/Player | Database |
| --- | --- | --- | --- | --- |
| Admin | — | Opens editor | Views attempts | Reads/writes all core collections |
| Faculty/Editor | Publishes result shown in admin | — | Produces quiz consumed by player | Writes `quizzes` |
| Student/Player | Attempt records appear in admin overview | Consumes published quizzes | — | Writes `attempts`, reads `quizzes` |
| Database | Supplies metrics | Supplies quiz data | Supplies results | — |

---

## 4. ER Diagram

### 4.1 Concept of ER Diagram

An Entity-Relationship diagram models data as:

- **Entities** — things about which information is stored.
- **Attributes** — properties describing an entity.
- **Keys** — unique identifiers and references.
- **Relationships** — associations between entities.
- **Cardinality** — how many instances participate in a relationship.

For Prashnora, the ER model is hybrid:

- `User`, `Quiz`, and `Attempt` are top-level MongoDB collections.
- Questions and options are embedded inside `Quiz` because they are always read with the quiz.
- Answers and question snapshots are embedded inside `Attempt` because they are always read with the attempt.

This design reduces joins and keeps quiz delivery fast, while the unique index and references preserve integrity.

### 4.2 ER Model Components (Entity, Attributes, Primary Key, Relationship, Cardinality)

#### 4.2.1 Entities

| Entity | Description | Collection |
| --- | --- | --- |
| User | A registered person with credentials and role. | `users` |
| Quiz | A quiz definition with embedded questions. | `quizzes` |
| Attempt | A submitted assessment record with answers and snapshot. | `attempts` |
| Question | Embedded quiz item; not a standalone collection. | `quizzes.questions` |
| Option | Embedded answer choice; not a standalone collection. | `quizzes.questions.options` |
| Answer | Evaluated response; embedded in attempt. | `attempts.answers` |
| SnapshotQuestion | Immutable question copy; embedded in attempt. | `attempts.questions` |

#### 4.2.2 Attributes

| Entity | Key attributes |
| --- | --- |
| User | `name`, `email`, `password`, `role`, `createdAt`, `updatedAt` |
| Quiz | `title`, `slug`, `description`, `category`, `difficulty`, `durationInMinutes`, `isPublished`, `isAnswerKeyUnlocked`, `answerKeySecretHash`, `createdBy` |
| Question | `questionText`, `imageUrl`, `options`, `explanation`, `points`, `negativePoints` |
| Option | `text`, `isCorrect` |
| Attempt | `user`, `quiz`, `score`, `maxScore`, `percentage`, `correctCount`, `wrongCount`, `skippedCount`, `timeTakenSeconds`, `submittedAt` |
| Answer | `questionId`, `selectedOptionId`, `isCorrect`, `pointsAwarded` |
| SnapshotQuestion | `questionId`, `questionText`, `imageUrl`, `options`, `correctOptionId`, `explanation`, `points`, `negativePoints` |

#### 4.2.3 Primary and Foreign Keys

| Collection | Primary key | Foreign keys | Unique constraints |
| --- | --- | --- | --- |
| `users` | `_id` | — | `email` |
| `quizzes` | `_id` | `createdBy → users._id` | `slug` |
| `attempts` | `_id` | `user → users._id`, `quiz → quizzes._id` | `(user, quiz)` |

#### 4.2.4 Relationships

| Relationship | Cardinality | Description |
| --- | --- | --- |
| User creates Quiz | 1:N | One admin can create many quizzes; each quiz has one creator. |
| User submits Attempt | 1:N | One user can have many attempts across quizzes. |
| Quiz receives Attempt | 1:N | One quiz can have many attempts from different users. |
| User–Quiz attempt pair | 0..1 per pair | A user may attempt a quiz at most once. |
| Quiz contains Question | 1:N | Embedded array of questions. |
| Question contains Option | 1:4 | Exactly four embedded options per question. |
| Attempt contains Answer | 1:N | Embedded evaluated responses. |
| Attempt contains SnapshotQuestion | 1:N | Embedded immutable question copies. |

#### 4.2.5 Cardinality Notation

| Notation | Meaning | Example |
| --- | --- | --- |
| `1:1` | One-to-one | Not currently used. |
| `1:N` | One-to-many | One user creates many quizzes. |
| `N:1` | Many-to-one | Many attempts belong to one quiz. |
| `N:M` | Many-to-many conceptually | Users attempt many quizzes; constrained to 0..1 per pair. |

#### 4.2.6 Mermaid ER Diagram

```mermaid
erDiagram
    USER ||--o{ QUIZ : creates
    USER ||--o{ ATTEMPT : submits
    QUIZ ||--o{ ATTEMPT : receives

    USER {
        ObjectId _id PK
        string name
        string email UK
        string password
        string role
        date createdAt
        date updatedAt
    }

    QUIZ {
        ObjectId _id PK
        string title
        string slug UK
        string description
        string category
        string difficulty
        number durationInMinutes
        boolean isPublished
        boolean isAnswerKeyUnlocked
        string answerKeySecretHash
        date answerKeyUnlockedAt
        ObjectId createdBy FK
        array questions
        date createdAt
        date updatedAt
    }

    ATTEMPT {
        ObjectId _id PK
        ObjectId user FK
        ObjectId quiz FK
        string quizTitle
        string quizCategory
        string quizDifficulty
        array questions
        array answers
        number score
        number maxScore
        number percentage
        number correctCount
        number wrongCount
        number skippedCount
        number timeTakenSeconds
        date submittedAt
        date createdAt
        date updatedAt
    }
```

#### 4.2.7 Embedded Document Detail

```mermaid
erDiagram
    QUIZ ||--|{ QUESTION : embeds
    QUESTION ||--|{ OPTION : embeds
    ATTEMPT ||--|{ ANSWER : embeds
    ATTEMPT ||--|{ SNAPSHOT_QUESTION : embeds
    SNAPSHOT_QUESTION ||--|{ SNAPSHOT_OPTION : embeds

    QUESTION {
        ObjectId _id PK
        string questionText
        string imageUrl
        string explanation
        number points
        number negativePoints
    }
    OPTION {
        ObjectId _id PK
        string text
        boolean isCorrect
    }
    ANSWER {
        ObjectId questionId
        ObjectId selectedOptionId
        boolean isCorrect
        number pointsAwarded
    }
    SNAPSHOT_QUESTION {
        ObjectId questionId
        string questionText
        string imageUrl
        ObjectId correctOptionId
        string explanation
        number points
        number negativePoints
    }
```

#### 4.2.8 Embedded vs Referenced Decision

| Data | Decision | Reason |
| --- | --- | --- |
| Questions in quiz | Embedded | Always read with quiz; simplifies delivery. |
| Options in question | Embedded | Always read with question. |
| Answers in attempt | Embedded | Always read with attempt review. |
| Question snapshot in attempt | Embedded | Must be immutable and reviewable without quiz lookup. |
| User reference in quiz | Referenced | User is shared and queried independently. |
| User/quiz reference in attempt | Referenced | Supports history and analytics queries. |

#### 4.2.9 Index Strategy

| Index | Query pattern accelerated |
| --- | --- |
| `users.email` unique | Login lookup. |
| `quizzes.slug` unique | Slug-based access. |
| `{ isPublished: 1, createdAt: -1 }` | Published quiz listing. |
| `{ createdBy: 1 }` | Admin-owned quizzes. |
| `{ user: 1, quiz: 1 }` unique | One-attempt enforcement. |
| `{ user: 1, submittedAt: -1 }` | Player history. |
| `{ quiz: 1 }` | Quiz attempt statistics. |
| `{ submittedAt: -1 }` | Recent attempts. |

---

## 5. Data Flow Diagram (DFD)

### 5.1 Zero Level DFD

#### 5.1.1 Context Diagram

```mermaid
flowchart LR
    subgraph External
        ADMIN[Admin / Faculty]
        STUDENT[Student / Player]
        BROWSER[Anonymous Visitor]
    end

    SYS[Prashnora System\nQuiz Authoring\nAssessment Engine\nScoring\nAnswer-Key Control\nAnalytics]

    DB[(MongoDB\nusers\nquizzes\nattempts)]

    BROWSER -->|View landing page| SYS
    BROWSER -->|Register / Login| SYS
    ADMIN -->|Quiz data, publish, secret, filters| SYS
    STUDENT -->|Credentials, answers, submit| SYS
    SYS -->|Auth token, quiz list, scorecard| STUDENT
    SYS -->|Overview, leaderboard, review controls| ADMIN
    SYS <-->|Persist / retrieve| DB
```

#### 5.1.2 External Entities

| Entity | Feeds system with | Receives from system |
| --- | --- | --- |
| Anonymous visitor | Registration credentials, login credentials | JWT, landing content, auth errors |
| Admin/Faculty | Quiz definitions, questions, secrets, publish commands, filters | Dashboard metrics, attempt lists, review data, leaderboard |
| Student/Player | Answers, timer events, navigation, submission | Question list, scorecard, history, review |
| MongoDB | Stored records | Read/write requests from backend |

#### 5.1.3 Major Data Flows

| Flow | Direction | Data |
| --- | --- | --- |
| Credentials | User → System | Email, password |
| Token | System → User | JWT |
| Quiz definition | Faculty → System | Title, questions, options, marks, secret |
| Published quiz | System → Student | Quiz metadata and questions without answers |
| Answers | Student → System | Selected option IDs |
| Score summary | System → Student | Score, percentage, counts, time |
| Attempt record | System → DB | Full attempt with snapshot |
| Overview | System → Admin | Totals and recent attempts |
| Unlock command | Admin → System | Plaintext secret |
| Review | System → Student | Correct options/explanations when unlocked |

### 5.2 One Level DFD (Admin, Faculty, Student)

#### 5.2.1 Admin One-Level DFD

```mermaid
flowchart LR
    A[Admin] --> P1[1.0 Authenticate]
    P1 --> P2[2.0 Dashboard Overview]
    P2 --> P3[3.0 Filter / Search Attempts]
    P3 --> P4[4.0 Manage Quiz State]
    P4 --> P5[5.0 Manage Answer Key]
    P5 --> P6[6.0 Review / Leaderboard]

    D1[(users)] <--> P1
    D2[(quizzes)] <--> P4
    D2 <--> P5
    D3[(attempts)] <--> P2
    D3 <--> P3
    D3 <--> P6
```

**Process descriptions**

| Process | Input | Processing | Output | Data store |
| --- | --- | --- | --- | --- |
| 1.0 Authenticate | Email/password | Verify hash, sign JWT | Token and role | `users` |
| 2.0 Dashboard overview | Admin token | Aggregate totals, fetch latest attempts | Stat cards and recent list | `quizzes`, `attempts` |
| 3.0 Filter/search | Filter values | Client-side filtering of loaded attempts | Filtered list | Memory |
| 4.0 Manage quiz state | Quiz id + command | Patch publish flag or delete | Updated quiz list | `quizzes`, `attempts` |
| 5.0 Manage answer key | Quiz secret | bcrypt compare, set flag | Unlocked/locked state | `quizzes` |
| 6.0 Review/leaderboard | Attempt ids | Sort/rank attempts | Review and rank table | `attempts` |

#### 5.2.2 Faculty One-Level DFD

```mermaid
flowchart LR
    F[Faculty admin] --> F1[1.0 Open Editor]
    F1 --> F2[2.0 Enter Metadata]
    F2 --> F3[3.0 Build Questions]
    F3 --> F4[4.0 Configure Marks + Secret]
    F4 --> F5[5.0 Save / Publish]

    D2[(quizzes)] <--> F5
    D2 --> F1
```

**Process descriptions**

| Process | Input | Processing | Output |
| --- | --- | --- | --- |
| 1.0 Open editor | Quiz id or new command | Load existing quiz or blank form | Editor form |
| 2.0 Enter metadata | Title, description, category, level, duration | Form validation + model mapping | Quiz metadata object |
| 3.0 Build questions | Question text, image, options, correct flag | Validate 4 options/1 correct; build embedded docs | Questions array |
| 4.0 Configure marks + secret | Points, negative points, secret | Validate ranges; hash secret on server | Scoring config + hash |
| 5.0 Save/publish | Complete payload | Mongoose validation + DB write | Saved quiz response |

#### 5.2.3 Student One-Level DFD

```mermaid
flowchart LR
    S[Student] --> S1[1.0 Browse Quizzes]
    S1 --> S2[2.0 Start Attempt]
    S2 --> S3[3.0 Answer / Mark / Navigate]
    S3 --> S4[4.0 Submit or Timeout]
    S4 --> S5[5.0 Evaluate and Store]
    S5 --> S6[6.0 Scorecard / History / Review]

    D2[(quizzes)] <--> S1
    D2 <--> S2
    D3[(attempts)] <--> S2
    D3 <--> S5
    D3 --> S6
```

**Process descriptions**

| Process | Input | Processing | Output |
| --- | --- | --- | --- |
| 1.0 Browse quizzes | Auth/public request | Fetch published quizzes | Quiz cards |
| 2.0 Start attempt | Quiz id | Check existing attempt; load questions | Active attempt session |
| 3.0 Answer/mark | Selections, navigation | Update local state and palette | Visual state |
| 4.0 Submit/timeout | Final answers or timer expiry | Build answer payload | Submission request |
| 5.0 Evaluate/store | Answers + quiz questions | Score, snapshot, unique insert | Stored attempt |
| 6.0 Scorecard/review | Attempt id | Render result; fetch review if unlocked | Scorecard/review UI |

#### 5.2.4 Scoring Sub-Process Detail

```text
For each submitted answer:
  Find the corresponding question from the quiz snapshot at submission time.
  If selectedOptionId equals correctOptionId:
      pointsAwarded = question.points
      correctCount += 1
  Else if selectedOptionId is provided and wrong:
      pointsAwarded = -question.negativePoints
      wrongCount += 1
  Else:
      pointsAwarded = 0
      skippedCount += 1

score = max(0, sum(pointsAwarded))
maxScore = sum(question.points)
percentage = maxScore == 0 ? 0 : round(score / maxScore * 100, 2)
```

#### 5.2.5 Exception Data Flows

| Exception | Detection | Flow |
| --- | --- | --- |
| Duplicate attempt | Existing attempt query / unique index | Error response shown on quiz page. |
| Invalid option id | Option not found in question | Validation error; attempt not stored. |
| Missing auth | Middleware rejects token | 401 and frontend redirect. |
| Wrong role | `requireRole` rejects | 403 shown. |
| Answer key locked | Review API gating | Scorecard shown without correct answers. |
| Image load failure | Browser `onerror` | Fallback/placeholder UI. |

---

## 6. Data Dictionary

### 6.1 Table Names and Purpose

#### 6.1.1 Implemented Collections

| Collection | Owner module | Records stored | Sensitivity | Retention |
| --- | --- | --- | --- | --- |
| `users` | Auth | Accounts and credential hashes | High — PII + password hash | Permanent until deleted |
| `quizzes` | Authoring | Quiz metadata, questions, hashed secret | High — answer key | Permanent until deleted |
| `attempts` | Assessment | Scores, answers, snapshots, timing | Medium — learner performance | Permanent for history |

#### 6.1.2 Purpose Details

| Collection | Why it exists | Read by | Written by |
| --- | --- | --- | --- |
| `users` | Authenticate users and resolve role. | AuthService, admin overview, leaderboard | Registration, admin bootstrap |
| `quizzes` | Serve quiz definitions and control visibility/answer release. | Public quiz routes, player, admin dashboard | Quiz editor/admin routes |
| `attempts` | Preserve one submission per user/quiz with scoring evidence. | Player history, scorecard, review, admin overview, leaderboard | Submit flow, admin delete flows |

#### 6.1.3 Conceptual Academic Table Mapping

| Index table | Conceptual purpose | Prashnora equivalent / status |
| --- | --- | --- |
| Student | Student master record | `users` where `role='player'` |
| College | Institution master | Not implemented; future multi-tenant scope |
| Admin_Office | Administrative office master | `users` where `role='admin'` |
| Faculty | Faculty master | `users` with admin authoring capability |
| Back | Backlog/conditional subject tracking | Not implemented; future analytics extension |
| StudentDeleted | Deleted student archive | Not implemented; no soft-delete today |
| FacultyDeleted | Deleted faculty archive | Not implemented; no soft-delete today |
| Feedback | Feedback store | Not implemented; future module |
| Streams | Academic stream master | Conceptually mapped to `quiz.category` |
| Subjects | Subject master | Conceptually mapped to `quiz.category` / future tags |
| Divisions | Division/class master | Not implemented |
| Materials | Study material metadata | Not implemented; future resource module |
| Notices | Notice board | Not implemented; future communication module |

### 6.2 Table Structures (Fields, Types, Keys)

#### 6.2.1 `users` — Full Field Dictionary

| Field | Mongo type | Required | Default | Key | Validation | Description |
| --- | --- | --- | --- | --- | --- | --- |
| `_id` | ObjectId | Auto | Generated | PK | — | Unique user id. |
| `name` | String | Yes | — | — | trim | Display name. |
| `email` | String | Yes | — | UNIQUE | lowercase, trim | Login email. |
| `password` | String | Yes | — | — | minlength 6, bcrypt hash pre-save | Hashed credential. |
| `role` | String enum | No | `player` | — | `admin` or `player` | Authorization role. |
| `createdAt` | Date | Auto | Now | — | timestamps | Creation time. |
| `updatedAt` | Date | Auto | Now | — | timestamps | Last update. |

**Example document**

```json
{
  "_id": "65f0a1b2c3d4e5f60718293a",
  "name": "Admin User",
  "email": "admin@prashnora.com",
  "password": "$2a$10$...hash...",
  "role": "admin",
  "createdAt": "2026-11-23T09:00:00.000Z",
  "updatedAt": "2026-11-23T09:00:00.000Z"
}
```

**Behaviour notes**

- Password hashing runs in a Mongoose `pre('save')` hook only when the password is modified.
- `comparePassword()` uses `bcrypt.compare()` for login.
- The API never selects or returns the password field explicitly.

#### 6.2.2 `quizzes` — Full Field Dictionary

| Field | Mongo type | Required | Default | Key | Validation | Description |
| --- | --- | --- | --- | --- | --- | --- |
| `_id` | ObjectId | Auto | Generated | PK | — | Unique quiz id. |
| `title` | String | Yes | — | — | trim | Quiz title. |
| `slug` | String | Yes | — | UNIQUE | lowercase, trim | Stable URL slug. |
| `description` | String | Yes | — | — | — | Instructions/overview. |
| `category` | String | Yes | — | — | — | Category label. |
| `difficulty` | String enum | No | `Beginner` | — | Beginner/Intermediate/Advanced | Level. |
| `durationInMinutes` | Number | Yes | — | — | min 1 | Timer length. |
| `isPublished` | Boolean | No | `false` | — | — | Student visibility. |
| `isAnswerKeyUnlocked` | Boolean | No | `false` | — | — | Answer visibility. |
| `answerKeySecretHash` | String | No | — | — | `select: false` | Bcrypt hash of secret. |
| `answerKeyUnlockedAt` | Date/null | No | `null` | — | — | Last unlock timestamp. |
| `createdBy` | ObjectId | Yes | — | FK → users | ref User | Author. |
| `questions` | Array | Yes | — | — | min 1 question | Embedded questions. |
| `createdAt` | Date | Auto | Now | — | timestamps | Creation time. |
| `updatedAt` | Date | Auto | Now | — | timestamps | Last edit. |

**Embedded `Option`**

| Field | Type | Required | Default | Validation |
| --- | --- | --- | --- | --- |
| `_id` | ObjectId | Auto | Generated | — |
| `text` | String | Yes | — | trim |
| `isCorrect` | Boolean | No | `false` | Exactly one true per question |

**Embedded `Question`**

| Field | Type | Required | Default | Validation |
| --- | --- | --- | --- | --- |
| `_id` | ObjectId | Auto | Generated | — |
| `questionText` | String | Yes | — | trim |
| `imageUrl` | String | No | `''` | URL or data URL |
| `options` | Array[Option] | Yes | — | Exactly 4 items |
| `explanation` | String | No | `''` | Shown after unlock |
| `points` | Number | No | `1` | min 1 |
| `negativePoints` | Number | No | `0` | min 0 and ≤ points |

**Example document abridged**

```json
{
  "_id": "65f1a1b2c3d4e5f607182940",
  "title": "Java Basics Quiz",
  "slug": "java-basics-quiz",
  "description": "Core Java fundamentals",
  "category": "CBT",
  "difficulty": "Intermediate",
  "durationInMinutes": 15,
  "isPublished": true,
  "isAnswerKeyUnlocked": false,
  "createdBy": "65f0a1b2c3d4e5f60718293a",
  "questions": [
    {
      "_id": "65f1a1b2c3d4e5f607182941",
      "questionText": "Which keyword defines a class?",
      "imageUrl": "",
      "options": [
        { "_id": "65f1...01", "text": "class", "isCorrect": true },
        { "_id": "65f1...02", "text": "struct", "isCorrect": false },
        { "_id": "65f1...03", "text": "interface", "isCorrect": false },
        { "_id": "65f1...04", "text": "object", "isCorrect": false }
      ],
      "explanation": "Java uses the class keyword.",
      "points": 2,
      "negativePoints": 0.5
    }
  ]
}
```

#### 6.2.3 `attempts` — Full Field Dictionary

| Field | Mongo type | Required | Default | Key | Description |
| --- | --- | --- | --- | --- | --- |
| `_id` | ObjectId | Auto | Generated | PK | Unique attempt id. |
| `user` | ObjectId | Yes | — | FK → users | Submitting user. |
| `quiz` | ObjectId | Yes | — | FK → quizzes | Attempted quiz. |
| `quizTitle` | String | No | `''` | — | Denormalized title. |
| `quizCategory` | String | No | `''` | — | Denormalized category. |
| `quizDifficulty` | String | No | `''` | — | Denormalized level. |
| `questions` | Array | No | `[]` | — | Snapshot of questions at submission. |
| `answers` | Array | No | `[]` | — | Evaluated responses. |
| `score` | Number | Yes | — | — | Final score. |
| `maxScore` | Number | Yes | — | — | Maximum score. |
| `percentage` | Number | Yes | — | — | Score percentage. |
| `correctCount` | Number | No | `0` | — | Correct count. |
| `wrongCount` | Number | No | `0` | — | Wrong count. |
| `skippedCount` | Number | No | `0` | — | Skipped count. |
| `timeTakenSeconds` | Number | No | `0` | — | Duration consumed. |
| `submittedAt` | Date | No | Now | — | Submission timestamp. |
| `createdAt` | Date | Auto | Now | — | Creation timestamp. |
| `updatedAt` | Date | Auto | Now | — | Update timestamp. |

**Embedded `Answer`**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `questionId` | ObjectId | Yes | Question answered. |
| `selectedOptionId` | ObjectId | Yes | Option chosen. |
| `isCorrect` | Boolean | Yes | Evaluation result. |
| `pointsAwarded` | Number | Yes | Positive or negative marks for this answer. |

**Embedded `SnapshotQuestion`**

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `questionId` | ObjectId | Yes | — | Original question id. |
| `questionText` | String | Yes | — | Frozen question text. |
| `imageUrl` | String | No | `''` | Frozen image reference. |
| `options` | Array | No | `[]` | Frozen option id/text pairs. |
| `correctOptionId` | ObjectId | Yes | — | Frozen correct answer. |
| `explanation` | String | No | `''` | Frozen explanation. |
| `points` | Number | Yes | — | Frozen positive marks. |
| `negativePoints` | Number | No | `0` | Frozen negative marks. |

**Example document abridged**

```json
{
  "_id": "65f2a1b2c3d4e5f607182942",
  "user": "65f0a1b2c3d4e5f607182999",
  "quiz": "65f1a1b2c3d4e5f607182940",
  "quizTitle": "Java Basics Quiz",
  "quizCategory": "CBT",
  "quizDifficulty": "Intermediate",
  "score": 8,
  "maxScore": 30,
  "percentage": 26.67,
  "correctCount": 5,
  "wrongCount": 2,
  "skippedCount": 8,
  "timeTakenSeconds": 542,
  "submittedAt": "2026-11-22T14:31:00.000Z",
  "answers": [
    {
      "questionId": "65f1a1b2c3d4e5f607182941",
      "selectedOptionId": "65f1...01",
      "isCorrect": true,
      "pointsAwarded": 2
    }
  ]
}
```

#### 6.2.4 Validation and Constraint Summary

| Rule | Enforced by | Effect |
| --- | --- | --- |
| Unique email | Mongoose index | Duplicate registration rejected. |
| Password min length | Mongoose validator | Short password rejected. |
| Exactly 4 options | Quiz custom validator | Invalid quiz not saved. |
| Exactly 1 correct option | Quiz custom validator | Invalid quiz not saved. |
| At least 1 question | Quiz custom validator | Empty quiz rejected. |
| Negative points ≤ points | Question validator | Invalid scoring rejected. |
| One attempt per user/quiz | Unique compound index | Duplicate attempt rejected. |
| Secret hashed | bcrypt pre-save/route logic | Plaintext secret not stored. |
| Secret field not selected by default | `select: false` | Secret hash hidden from normal queries. |

### 6.3 All Table Structures (Student, College, Admin_Office, Faculty, Back, StudentDeleted, FacultyDeleted, Feedback, Streams, Subjects, Divisions, Materials, Notices)

> **Accuracy note:** These structures are included because the supplied index explicitly names them. They are **conceptual academic/legacy relational structures**, not physical MongoDB collections in the current Prashnora implementation. Current functionality is provided by `users`, `quizzes`, and `attempts` in 6.2. Each structure below includes the mapping to current functionality.

#### 6.3.1 Student

| Field | Type | Key | Constraint | Description | Prashnora mapping |
| --- | --- | --- | --- | --- | --- |
| `student_id` | INT | PK | Auto | Unique student identifier. | `users._id` with `role='player'` |
| `name` | VARCHAR(100) |  | Not null | Full name. | `users.name` |
| `email` | VARCHAR(150) | UNIQUE | Not null | Login/contact email. | `users.email` |
| `password_hash` | VARCHAR(255) |  | Not null | Hashed credential. | `users.password` |
| `college_id` | INT | FK → College | Nullable | College reference. | Not implemented |
| `stream_id` | INT | FK → Streams | Nullable | Stream reference. | `quiz.category` concept |
| `division_id` | INT | FK → Divisions | Nullable | Division reference. | Not implemented |
| `status` | VARCHAR(20) |  | `ACTIVE`/`INACTIVE` | Account status. | Implicit through token validity |
| `created_at` | DATETIME |  | Default now | Creation time. | `users.createdAt` |

#### 6.3.2 College

| Field | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| `college_id` | INT | PK | Auto | Unique college identifier. |
| `college_name` | VARCHAR(150) |  | Not null | Institution name. |
| `college_code` | VARCHAR(20) | UNIQUE | Not null | Short code. |
| `address` | VARCHAR(255) |  | Nullable | Postal address. |
| `city` | VARCHAR(100) |  | Nullable | City. |
| `country` | VARCHAR(100) |  | Nullable | Country. |
| `is_active` | BOOLEAN |  | Default true | Active status. |
| `created_at` | DATETIME |  | Default now | Creation time. |

**Mapping:** Not implemented; would support future multi-college tenancy.

#### 6.3.3 Admin_Office

| Field | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| `office_id` | INT | PK | Auto | Unique office record. |
| `office_name` | VARCHAR(100) |  | Not null | Office name. |
| `email` | VARCHAR(150) | UNIQUE | Not null | Office email. |
| `college_id` | INT | FK → College | Nullable | College reference. |
| `role_level` | VARCHAR(30) |  | Not null | Admin/HOD/Principal level. |
| `created_at` | DATETIME |  | Default now | Creation time. |

**Mapping:** `users` where `role='admin'`.

#### 6.3.4 Faculty

| Field | Type | Key | Constraint | Description | Prashnora mapping |
| --- | --- | --- | --- | --- | --- |
| `faculty_id` | INT | PK | Auto | Unique faculty id. | `users._id` admin role |
| `name` | VARCHAR(100) |  | Not null | Faculty name. | `users.name` |
| `email` | VARCHAR(150) | UNIQUE | Not null | Faculty email. | `users.email` |
| `college_id` | INT | FK → College | Nullable | College reference. | Not implemented |
| `department` | VARCHAR(100) |  | Nullable | Department name. | Not implemented |
| `subject_id` | INT | FK → Subjects | Nullable | Primary subject. | `quiz.category` concept |
| `created_at` | DATETIME |  | Default now | Creation time. | `users.createdAt` |

#### 6.3.5 Back

| Field | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| `back_id` | INT | PK | Auto | Unique backlog record. |
| `student_id` | INT | FK → Student | Not null | Student reference. |
| `subject_id` | INT | FK → Subjects | Not null | Subject with backlog. |
| `semester` | INT |  | Not null | Semester number. |
| `attempts_allowed` | INT |  | Default 1 | Allowed clearance attempts. |
| `status` | VARCHAR(20) |  | `OPEN`/`CLEARED` | Backlog status. |
| `cleared_on` | DATETIME |  | Nullable | Clearance date. |

**Mapping:** Not implemented; future reporting extension.

#### 6.3.6 StudentDeleted

| Field | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| `deleted_id` | INT | PK | Auto | Archive record id. |
| `student_id` | INT |  | Not null | Original student id. |
| `name` | VARCHAR(100) |  | Not null | Archived name. |
| `email` | VARCHAR(150) |  | Not null | Archived email. |
| `reason` | VARCHAR(255) |  | Nullable | Deletion reason. |
| `deleted_by` | INT | FK → Admin_Office | Nullable | Deleting admin. |
| `deleted_at` | DATETIME |  | Default now | Deletion timestamp. |

**Mapping:** Not implemented; Prashnora currently performs hard delete where applicable.

#### 6.3.7 FacultyDeleted

| Field | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| `deleted_id` | INT | PK | Auto | Archive record id. |
| `faculty_id` | INT |  | Not null | Original faculty id. |
| `name` | VARCHAR(100) |  | Not null | Archived name. |
| `email` | VARCHAR(150) |  | Not null | Archived email. |
| `department` | VARCHAR(100) |  | Nullable | Archived department. |
| `deleted_by` | INT | FK → Admin_Office | Nullable | Deleting admin. |
| `deleted_at` | DATETIME |  | Default now | Deletion timestamp. |

#### 6.3.8 Feedback

| Field | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| `feedback_id` | INT | PK | Auto | Unique feedback id. |
| `from_user_id` | INT | FK | Not null | Sender id. |
| `to_user_id` | INT | FK | Nullable | Recipient id. |
| `quiz_id` | INT | FK | Nullable | Related quiz. |
| `attempt_id` | INT | FK | Nullable | Related attempt. |
| `rating` | INT |  | 1–5 | Numeric rating. |
| `message` | TEXT |  | Not null | Feedback text. |
| `created_at` | DATETIME |  | Default now | Creation time. |

**Mapping:** Not implemented; future engagement module.

#### 6.3.9 Streams

| Field | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| `stream_id` | INT | PK | Auto | Unique stream id. |
| `stream_name` | VARCHAR(100) |  | Not null | Stream name. |
| `college_id` | INT | FK → College | Nullable | College reference. |
| `is_active` | BOOLEAN |  | Default true | Active flag. |

**Mapping:** Conceptually similar to `quiz.category`.

#### 6.3.10 Subjects

| Field | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| `subject_id` | INT | PK | Auto | Unique subject id. |
| `subject_name` | VARCHAR(100) |  | Not null | Subject name. |
| `subject_code` | VARCHAR(20) | UNIQUE | Not null | Short code. |
| `stream_id` | INT | FK → Streams | Nullable | Stream reference. |
| `credits` | INT |  | Nullable | Academic credits. |

**Mapping:** Could future-extend `quiz.category` with richer subject metadata.

#### 6.3.11 Divisions

| Field | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| `division_id` | INT | PK | Auto | Unique division id. |
| `division_name` | VARCHAR(50) |  | Not null | Division label. |
| `stream_id` | INT | FK → Streams | Nullable | Stream reference. |
| `college_id` | INT | FK → College | Nullable | College reference. |
| `capacity` | INT |  | Nullable | Max students. |

#### 6.3.12 Materials

| Field | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| `material_id` | INT | PK | Auto | Unique material id. |
| `title` | VARCHAR(150) |  | Not null | Material title. |
| `subject_id` | INT | FK → Subjects | Not null | Subject reference. |
| `faculty_id` | INT | FK → Faculty | Not null | Uploader. |
| `file_url` | VARCHAR(255) |  | Not null | File location. |
| `file_type` | VARCHAR(20) |  | Nullable | PDF/DOC/VIDEO. |
| `uploaded_at` | DATETIME |  | Default now | Upload time. |

**Mapping:** Not implemented; future resource library.

#### 6.3.13 Notices

| Field | Type | Key | Constraint | Description |
| --- | --- | --- | --- | --- |
| `notice_id` | INT | PK | Auto | Unique notice id. |
| `title` | VARCHAR(150) |  | Not null | Notice title. |
| `message` | TEXT |  | Not null | Notice body. |
| `college_id` | INT | FK → College | Nullable | Target college. |
| `faculty_id` | INT | FK → Faculty | Nullable | Publisher. |
| `priority` | VARCHAR(20) |  | `LOW`/`MEDIUM`/`HIGH` | Display priority. |
| `created_at` | DATETIME |  | Default now | Publish time. |

#### 6.3.14 Conceptual Academic Relationship Map

```mermaid
erDiagram
    COLLEGE ||--o{ STUDENT : has
    COLLEGE ||--o{ FACULTY : employs
    COLLEGE ||--o{ ADMIN_OFFICE : governs
    STREAMS ||--o{ SUBJECTS : contains
    STREAMS ||--o{ DIVISIONS : contains
    STUDENT ||--o{ BACK : records
    STUDENT ||--o{ STUDENT_DELETED : archived_as
    FACULTY ||--o{ FACULTY_DELETED : archived_as
    STUDENT ||--o{ FEEDBACK : gives
    FACULTY ||--o{ MATERIALS : uploads
    FACULTY ||--o{ NOTICES : publishes
```

---

## 7. Design

### 7.1 Screenshots

#### 7.1.1 Screenshot Inventory

The repository does not currently include image files for UI screenshots. The table below is the complete capture plan. Files should be placed under `docs/screenshots/`.

| ID | Screen | Suggested file | Viewport | What to highlight |
| --- | --- | --- | --- | --- |
| SS-01 | Landing page | `01-landing.png` | 1440×900 | Brand logo, hero, CTA buttons, feature cards. |
| SS-02 | Login | `02-login.png` | 1440×900 | Auth form, dark theme, validation state. |
| SS-03 | Register | `03-register.png` | 1440×900 | Registration fields and role note. |
| SS-04 | Admin dashboard | `04-admin-dashboard.png` | 1440×900 | Quiz Library wide column, Recent Attempts, Control Panel. |
| SS-05 | Admin Recent Attempts | `05-admin-attempts.png` | 1440×900 | Stacked View Answers/Delete buttons, badges, date. |
| SS-06 | Admin Quiz Library | `06-admin-library.png` | 1440×900 | 3 info chips per row, compact buttons. |
| SS-07 | Player dashboard | `07-player-dashboard.png` | 1440×900 | Recommended strip, available quizzes, attempt history. |
| SS-08 | Quiz editor | `08-quiz-editor.png` | 1440×900 | Question blocks, options, secret field. |
| SS-09 | Quiz player | `09-quiz-player.png` | 1440×900 | Timer, progress bar, palette, question card. |
| SS-10 | Progress bar detail | `10-progress-fill.png` | 1440×900 | Gradient fill matching percent text. |
| SS-11 | Scorecard | `11-scorecard.png` | 1440×900 | Centered modal, ring, breakdown, close button. |
| SS-12 | Answer review | `12-answer-review.png` | 1440×900 | Correct/wrong options and explanation. |
| SS-13 | Leaderboard | `13-leaderboard.png` | 1440×900 | Ranks, player details, filters. |
| SS-14 | Profile | `14-profile.png` | 1440×900 | User details and saved attempts. |
| SS-15 | Explore | `15-explore.png` | 1440×900 | Published quiz cards. |
| SS-16 | Light theme | `16-light-theme.png` | 1440×900 | Theme toggle result. |
| SS-17 | Responsive 1024 | `17-responsive-1024.png` | 1024×768 | Two-column/single-column breakpoint. |
| SS-18 | Responsive mobile | `18-responsive-mobile.png` | 390×844 | Single-column stack. |

#### 7.1.2 Capture Checklist

1. Start backend and frontend.
2. Log in with admin credentials for admin screens.
3. Log in with a player account for student screens.
4. Set browser viewport to 1440×900 for desktop captures.
5. Ensure dark theme is active unless capturing SS-16.
6. Hide browser extensions/console overlays.
7. Capture full page where possible, otherwise capture the relevant viewport region.
8. Never capture real passwords or secrets.
9. For answer review, unlock the quiz with a test secret first.
10. Store files with the exact suggested names.

#### 7.1.3 Markdown Insertion Template

```markdown
### SS-04 — Admin Dashboard

![Admin dashboard](docs/screenshots/04-admin-dashboard.png)

*Caption: Quiz Library occupies the main column while Recent Attempts and
Admin Control Panel are stacked in the side column.*
```

#### 7.1.4 ASCII Wireframe — Admin Dashboard

```text
+-------------------------------------------------------------------+
| Top navbar: Logo | Home | Explore | Dashboard | Leaderboard | ...  |
+------------------+------------------------------------------------+
| Sidebar          | Hero banner                                    |
| - Overview       +------------------------------------------------+
| - Explore        | Stat cards x4                                  |
| - Leaderboard    +------------------------------------------------+
| - Others         | Quiz Library (wide)   | Recent Attempts        |
|                  | - Search              | - Filters              |
|                  | - Quiz cards          | - Attempt rows         |
|                  | - Actions             +------------------------+
|                  |                       | Admin Control Panel    |
|                  |                       | - Create Quiz          |
|                  |                       | - Publishing Overview  |
|                  |                       | - Live Feed            |
+------------------+------------------------------------------------+
```

#### 7.1.5 ASCII Wireframe — Player Dashboard

```text
+-------------------------------------------------------------------+
| Top navbar                                                        |
+------------------+------------------------------------------------+
| Sidebar          | Hero banner                                    |
| - Overview       +------------------------------------------------+
| - Explore        | Stat cards x4                                  |
| - Profile        +------------------------------------------------+
|                  | Recommended quiz strip (full width)            |
|                  +------------------------------------------------+
|                  | Quiz Zone (wide)      | Your Attempt History   |
|                  | - Available quizzes   | - Attempt rows         |
|                  | - Start buttons       | - Empty state          |
+------------------+------------------------------------------------+
```

#### 7.1.6 ASCII Wireframe — Quiz Player

```text
+-------------------------------------------------------------------+
| NOW ANSWERING        Question 8 of 15        53% complete          |
| Progress track: [################--------------]                   |
+---------------------------+---------------------------------------+
| Question palette          | Question 8                            |
| - Legend                  | Question text                         |
| - 1 2 3 ... 15            | Optional image                        |
| - Answered/Visited/Marked | Options A-D                           |
|                           | Explanation hidden during attempt     |
|                           | [Mark for Review & Next] [Submit]     |
+---------------------------+---------------------------------------+
```

#### 7.1.7 ASCII Wireframe — Scorecard

```text
+---------------------------------------------------------------+
|                          [X]                                  |
|                    Grade badge                                |
|              Score ring: 8 / 30                               |
|                    26.67%                                     |
|   Correct | Wrong | Skipped | Negative | Time taken           |
|              [View Answer / Scorecard actions]                |
|              Submitted: 22 Nov 2026                           |
+---------------------------------------------------------------+
```

---

## 8. Testing

### 8.1 Testing Strategy (Unit, Integration, System)

#### 8.1.1 Testing Pyramid

```text
              /\
             /  \     System / E2E (manual + smoke)
            /----\
           /      \   Integration (API smoke suites)
          /--------\
         /          \ Unit (helpers, validators, pure functions)
        /------------\
```

#### 8.1.2 Unit Testing

**Target units**

- `formatAttemptDate`, `formatDuration`, `gradeLabelFor`, `gradeRemarkFor`, `gradeClassFor`.
- `filterQuizzes`, `filterAttempts`, `filterRecentAttempts`.
- `getTotalMarks`, `hasNegativeMarking`, `share`.
- Mongoose validators for quiz/question/attempt.
- Token utilities (`signToken`, `verifyToken`).

**Why important**

These functions determine displayed labels, percentages, grade text, and scoring. A defect here could show a wrong score even if the backend stored the right value.

**Current state**

No unit-test runner is configured. Verification is performed through build-time type checking and manual/API smoke checks.

**Recommended implementation**

```bash
# backend
npm install --save-dev jest
# add scripts.test = "jest"

# frontend
ng add @analogjs/vitest-angular
```

#### 8.1.3 Integration Testing

**Target integrations**

- Express route → middleware → Mongoose model → MongoDB.
- Auth flow: register → login → protected route.
- Quiz flow: create → patch → publish → fetch.
- Answer-key flow: unlock with wrong/right secret → lock.
- Attempt flow: submit → history → review → delete.
- Admin overview and leaderboard aggregation.

**Current tools**

PowerShell smoke scripts using `Invoke-RestMethod` against `http://localhost:5000/api`.

**Smoke suites used**

| Script | Coverage |
| --- | --- |
| `secrets-smoke.ps1` | Secret setup and unlock validation. |
| `smoke.ps1` | Core auth, quiz, and attempt flow. |
| `update-smoke.ps1` | Quiz update and patch behaviour. |
| `scorecard-smoke.ps1` | Scorecard response fields. |
| `image-smoke.ps1` | Question image handling. |
| `time-smoke.ps1` | Time taken and duration fields. |
| `leaderboard-smoke.ps1` | Ranking and leaderboard fields. |

#### 8.1.4 System Testing

**Target journeys**

1. Anonymous visitor → register → login → dashboard.
2. Faculty → create quiz → publish → unlock answers.
3. Student → browse → attempt → submit → scorecard → review.
4. Admin → filter attempts → review → delete.
5. Theme toggle → reload → preference persists.
6. Responsive breakpoints → layout order correct.

#### 8.1.5 Regression Testing

After UI/layout fixes, regression checks focus on:

- Scorecard centering and close button visibility.
- Progress bar fill width.
- Admin attempt row button stacking.
- Player attempt row badges and date.
- Quiz editor sticky behaviour.
- No horizontal overflow in panels.
- One-attempt and answer-key rules unchanged.

#### 8.1.6 Performance Testing

| Area | Check |
| --- | --- |
| Build | Angular production build completes. |
| API startup | Backend connects to MongoDB and listens on port. |
| List loading | Quiz list and attempt list render without long blocking. |
| Image rendering | Base64 images load without layout shift. |
| Scoring | Submission response returns promptly for typical quiz sizes. |

#### 8.1.7 Security Testing

- Password and secret hashes present in database, plaintext absent.
- Unauthorized role access returns 403.
- Missing token returns 401.
- Rate limiter triggers 429 after threshold.
- Security headers present in responses.
- CORS restricted to configured origin.
- XSS payloads rendered as text, not executed.

#### 8.1.8 Entry and Exit Criteria

| Phase | Entry criteria | Exit criteria |
| --- | --- | --- |
| Unit | Pure functions identified | All helper cases documented/verified. |
| Integration | Backend + MongoDB running | All smoke suites pass. |
| System | Frontend + backend running | All journeys manually verified. |
| Regression | Change deployed to test environment | No previously fixed defect reappears. |
| Release | Build green + checks green | Commit pushed and documented. |

### 8.2 Comprehensive Test Cases Table

> Status legend: **Smoke** = verified through API smoke suite; **Manual** = verified through UI inspection; **Build** = verified via build/syntax command; **Documented** = expected behaviour defined but not automated.

#### 8.2.1 Authentication

| Test ID | Module | Precondition | Steps | Test data | Expected output | Status |
| --- | --- | --- | --- | --- | --- | --- |
| TC-A01 | Auth | Backend running | POST register | Valid name/email/password | User created, player role | Smoke |
| TC-A02 | Auth | User exists | POST register same email | Duplicate email | Duplicate error | Smoke |
| TC-A03 | Auth | — | POST register short password | `abc` | Validation error | Documented |
| TC-A04 | Auth | — | POST register invalid email | `bad@` | Validation error | Documented |
| TC-A05 | Auth | User exists | POST login | Correct credentials | JWT returned | Smoke |
| TC-A06 | Auth | User exists | POST login wrong password | Wrong password | Invalid credentials | Smoke |
| TC-A07 | Auth | — | POST login unknown email | `none@example.com` | Invalid credentials | Documented |
| TC-A08 | Auth | Token stored | GET `/auth/me` | Bearer token | User profile returned | Smoke |
| TC-A09 | Auth | No token | GET protected route | — | 401 Unauthorized | Manual |
| TC-A10 | Auth | Player token | GET admin route | Player JWT | 403 Forbidden | Manual |
| TC-A11 | Auth | Expired token | Open dashboard | Expired JWT | Session cleared, login redirect | Documented |
| TC-A12 | Auth | 30 requests used | 31st login request | Valid payload | 429 rate limit | Smoke |
| TC-A13 | Auth | Legacy keys present | Load app | `quizforge_*` keys | Migrated to `prashnora_*` | Manual |
| TC-A14 | Auth | Logout clicked | Click logout | — | Token removed, redirect home | Manual |

#### 8.2.2 Quiz Creation and Validation

| Test ID | Module | Precondition | Steps | Expected output | Status |
| --- | --- | --- | --- | --- | --- |
| TC-Q01 | Quiz | Admin logged in | Create quiz with valid payload | Quiz saved | Smoke |
| TC-Q02 | Quiz | Player logged in | Try create quiz | 403 | Documented |
| TC-Q03 | Quiz | — | Create with empty title | Validation error | Documented |
| TC-Q04 | Quiz | — | Create with duplicate slug | Unique error | Documented |
| TC-Q05 | Quiz | — | Create with zero questions | Validation error | Documented |
| TC-Q06 | Quiz | — | Question with 3 options | Validation error | Documented |
| TC-Q07 | Quiz | — | Question with 5 options | Validation error | Documented |
| TC-Q08 | Quiz | — | Question with no correct option | Validation error | Documented |
| TC-Q09 | Quiz | — | Question with two correct options | Validation error | Documented |
| TC-Q10 | Quiz | — | Negative points > points | Validation error | Documented |
| TC-Q11 | Quiz | — | Duration = 0 | Validation error | Documented |
| TC-Q12 | Quiz | Quiz exists | Patch title/duration | Updated quiz returned | Smoke |
| TC-Q13 | Quiz | Quiz exists | Publish quiz | `isPublished=true` | Smoke |
| TC-Q14 | Quiz | Quiz exists | Unpublish quiz | `isPublished=false` | Smoke |
| TC-Q15 | Quiz | Quiz exists | Delete quiz | Quiz + attempts removed | Smoke |
| TC-Q16 | Quiz | Player token | List quizzes | Published only returned | Smoke |
| TC-Q17 | Quiz | Admin token | List `scope=all` | Drafts included | Smoke |
| TC-Q18 | Quiz | — | Add question image URL | Image stored in question | Smoke |
| TC-Q19 | Quiz | — | Upload 3 MB image | Image accepted as data URL | Smoke |
| TC-Q20 | Quiz | — | Upload > 3 MB image | Rejected by frontend | Documented |

#### 8.2.3 Answer-Key Gating

| Test ID | Module | Precondition | Steps | Expected output | Status |
| --- | --- | --- | --- | --- | --- |
| TC-K01 | Answer key | Quiz created with secret | Inspect API response | Secret/hash absent | Smoke |
| TC-K02 | Answer key | Quiz locked | Unlock wrong secret | Error, remains locked | Smoke |
| TC-K03 | Answer key | Quiz locked | Unlock correct secret | Unlocked true | Smoke |
| TC-K04 | Answer key | Quiz unlocked | Lock answers | Unlocked false | Smoke |
| TC-K05 | Answer key | No secret configured | Try unlock | Setup guidance message | Smoke |
| TC-K06 | Answer key | Secret 11 chars | Try set secret | Validation error | Documented |
| TC-K07 | Answer key | Secret 73 chars | Try set secret | Validation error | Documented |
| TC-K08 | Answer key | Edit leaves secret blank | Save edit | Existing secret retained | Documented |
| TC-K09 | Answer key | Edit questions after unlock | Save | Answer key auto-locked | Documented |
| TC-K10 | Answer key | Locked quiz review | Player opens review | Correct answers hidden | Manual |
| TC-K11 | Answer key | Unlocked quiz review | Player opens review | Correct answers/explanations shown | Manual |
| TC-K12 | Answer key | Player token | Try unlock API | 403 | Documented |

#### 8.2.4 Attempt Submission and Scoring

| Test ID | Module | Precondition | Steps | Expected output | Status |
| --- | --- | --- | --- | --- | --- |
| TC-T01 | Attempt | Published quiz | Submit valid answers | Score saved | Smoke |
| TC-T02 | Attempt | Existing attempt | Submit again | Duplicate rejected | Smoke |
| TC-T03 | Attempt | All correct | Submit | Score = maxScore, 100% | Smoke |
| TC-T04 | Attempt | All wrong with negative marks | Submit | Deduction applied | Smoke |
| TC-T05 | Attempt | Mixed answers | Submit | Counts and score match rules | Smoke |
| TC-T06 | Attempt | Skipped questions | Submit | `skippedCount` correct | Smoke |
| TC-T07 | Attempt | Invalid question id | Submit | Validation error | Documented |
| TC-T08 | Attempt | Invalid option id | Submit | Validation error | Documented |
| TC-T09 | Attempt | Unauthenticated | Submit | 401 | Documented |
| TC-T10 | Attempt | Unpublished quiz | Submit | Not available error | Documented |
| TC-T11 | Attempt | Submit complete | Read response | score/maxScore/percentage/time fields present | Smoke |
| TC-T12 | Attempt | Submit complete | Open history | Attempt visible | Smoke |
| TC-T13 | Attempt | Other user's attempt | Open review | Access denied | Documented |
| TC-T14 | Attempt | Admin token | Open any review | Review returned | Manual |
| TC-T15 | Attempt | Legacy attempt no time | Open scorecard | `00:00:00` shown | Documented |
| TC-T16 | Attempt | Timeout reached | Wait for timer | Auto-submit triggered | Manual |
| TC-T17 | Attempt | Exit during quiz | Navigate away | Exit guard/auto-submit | Manual |
| TC-T18 | Attempt | Quiz edited after submit | Open review | Snapshot content unchanged | Manual |

#### 8.2.5 Admin Dashboard and Analytics

| Test ID | Module | Precondition | Steps | Expected output | Status |
| --- | --- | --- | --- | --- | --- |
| TC-D01 | Dashboard | Admin login | Open `/dashboard` | Admin stats and grids shown | Manual |
| TC-D02 | Dashboard | Admin login | Check column order | Quiz Library wide; side column right | Manual |
| TC-D03 | Dashboard | Attempts exist | Filter by student | Filtered rows only | Manual |
| TC-D04 | Dashboard | Attempts exist | Filter by quiz title | Matching rows only | Manual |
| TC-D05 | Dashboard | Attempts exist | Filter by category/level | Matching rows only | Manual |
| TC-D06 | Dashboard | Attempts exist | Filter by date | Matching rows only | Manual |
| TC-D07 | Dashboard | Active filters | Click Clear All | Filters reset | Manual |
| TC-D08 | Dashboard | Quiz exists | Search quiz | Matching cards only | Manual |
| TC-D09 | Dashboard | Quiz exists | Activate/deactivate | Status toggles | Smoke |
| TC-D10 | Dashboard | Attempt exists | Delete attempt | Row removed | Smoke |
| TC-D11 | Dashboard | Player exists | Delete all user attempts | Attempts removed | Smoke |
| TC-D12 | Dashboard | Quiz exists | Delete all quiz attempts | Attempts removed | Smoke |
| TC-D13 | Leaderboard | Attempts exist | Open leaderboard | Ranks displayed | Smoke |
| TC-D14 | Leaderboard | Attempts exist | Filter by marks/category | Filtered ranks | Manual |
| TC-D15 | Leaderboard | Attempt exists | Open scorecard from row | Selected player details shown | Manual |

#### 8.2.6 UI/UX and Layout

| Test ID | Module | Precondition | Steps | Expected output | Status |
| --- | --- | --- | --- | --- | --- |
| TC-U01 | UI | App running | Open home | No console/runtime errors | Manual |
| TC-U02 | UI | Auth page | Toggle password visibility | Password text toggles | Manual |
| TC-U03 | UI | Logged in | Toggle theme | Theme changes and persists | Manual |
| TC-U04 | UI | Quiz player | Check progress at Q8/15 | Bar ~53% filled | Manual |
| TC-U05 | UI | Quiz player | Move next/previous | Fill updates smoothly | Manual |
| TC-U06 | UI | Scorecard | Open modal | Centered in viewport | Manual |
| TC-U07 | UI | Scorecard | Click close | Modal closes; button visible | Manual |
| TC-U08 | UI | Admin row | Inspect buttons | View Answers above Delete | Manual |
| TC-U09 | UI | Admin row | Inspect quiz name | Full name wraps properly | Manual |
| TC-U10 | UI | Player row | Inspect badges | No overlap; stats wrap | Manual |
| TC-U11 | UI | Quiz editor | Scroll page | Only navbar sticky | Manual |
| TC-U12 | UI | Dashboard | Inspect right column | Recent Attempts + Ops visible | Manual |
| TC-U13 | UI | 1024px viewport | Load dashboard | Single column below 1100px | Manual |
| TC-U14 | UI | 390px viewport | Load dashboard | Recommended → Quizzes → History | Manual |
| TC-U15 | UI | Toast action | Perform action | Toast appears and dismisses | Manual |

#### 8.2.7 Security

| Test ID | Module | Test | Expected output | Status |
| --- | --- | --- | --- | --- |
| TC-S01 | Security | Inspect stored password | Bcrypt hash only | Smoke |
| TC-S02 | Security | Inspect stored secret | Bcrypt hash or absent | Smoke |
| TC-S03 | Security | Missing token API call | 401 | Manual |
| TC-S04 | Security | Wrong-role API call | 403 | Manual |
| TC-S05 | Security | Tampered JWT | Invalid token error | Documented |
| TC-S06 | Security | Auth brute force | 429 after 30/10min | Smoke |
| TC-S07 | Security | Check response headers | Security headers present | Manual |
| TC-S08 | Security | XSS input in quiz title | Rendered as text | Manual |
| TC-S09 | Security | SQL/NoSQL payload in email | Treated as string | Documented |
| TC-S10 | Security | Oversized JSON body | Rejected by 6 MB limit | Documented |

#### 8.2.8 Build and Environment

| Test ID | Item | Command / check | Expected output | Status |
| --- | --- | --- | --- | --- |
| TC-B01 | Frontend build | `npm run build` | Bundle generated | Build |
| TC-B02 | Backend syntax | `node --check` on JS files | No syntax errors | Build |
| TC-B03 | Backend start | `npm start` | Listens on configured port | Manual |
| TC-B04 | Health check | `GET /api/health` | `{status:"ok"}` | Smoke |
| TC-B05 | Dev server | `GET http://localhost:4200` | HTTP 200 | Manual |
| TC-B06 | Env validation | Remove `JWT_SECRET` | Server refuses to start | Documented |
| TC-B07 | Mongo connection | Stop MongoDB | Connection error surfaced | Documented |
| TC-B08 | CORS | Wrong origin request | Blocked by CORS | Documented |

### 8.3 Defects & Resolutions

| ID | Severity | Defect | Root cause | Fix | Verification | Status |
| --- | --- | --- | --- | --- | --- | --- |
| DEF-001 | High | Scorecard not centered | Parent transform from page animation broke fixed positioning | Opacity-only page animation; overlay z-index 1800; header-safe top padding | Manual modal check | Resolved |
| DEF-002 | High | Scorecard close button hidden | Overlay z-index/header overlap | Raised overlay and reserved header height | Manual close-button check | Resolved |
| DEF-003 | High | Progress bar fill invisible | `<span>` fill was inline; width ignored | `display:block`, normalized track/fill CSS | Manual Q8/15 check | Resolved |
| DEF-004 | High | Player attempt row name broke mid-word | `overflow-wrap:anywhere` and cramped grid | Player-specific 3-section row with word-boundary wrapping | Manual row check | Resolved |
| DEF-005 | High | Player score pill overlapped badges | Score + breakdown forced into one row | Separate wrapping stats row with pill badges | Manual row check | Resolved |
| DEF-006 | High | Date overlapped category/level | All content crammed in one row | Dedicated date row | Manual row check | Resolved |
| DEF-007 | Medium | Admin Recent Attempts panel clipped | Right column too narrow, border overflow | Widen column to 420px, widen shell, box-sizing, equal padding | Manual panel check | Resolved |
| DEF-008 | Medium | Admin action buttons crowded title | View/Delete side-by-side in top row | Stacked vertically in fixed right block | Manual row check | Resolved |
| DEF-009 | Medium | Admin right panels not visible | Sticky + max-height hid lower panel | Removed sticky/max-height; page scroll used | Manual dashboard check | Resolved |
| DEF-010 | Medium | Quiz Library meta tags wrapped poorly | Too many tags per row | 3 chips per row and compact scoped buttons | Manual library check | Resolved |
| DEF-011 | Medium | Answer-key unlock had vague error | Missing secret case not explicit | Added setup guidance message | Smoke suite | Resolved |
| DEF-012 | Medium | External images blocked | Browser referrer policy | `referrerpolicy="no-referrer"` + meta tag | Image smoke | Resolved |
| DEF-013 | Medium | Unique Attempt index failed on legacy data | Existing duplicate attempts | Documented cleanup step before startup | Documented | Resolved |
| DEF-014 | Medium | Stale orange tokens remained | Rebrand left old CSS variables | Removed unused tokens | Grep + build | Resolved |
| DEF-015 | Low | Quiz editor had extra sticky chrome | Multiple fixed/sticky wrappers | Only `.topbar` sticky | Manual scroll check | Resolved |
| DEF-016 | Low | Old attempts showed blank time | Field absent in legacy records | Fallback `00:00:00` | Manual scorecard check | Resolved |
| DEF-017 | Low | Toast messages missing | No global host | Added ToastService + host | Manual action check | Resolved |
| DEF-018 | Low | Brand inconsistent | Multiple ad-hoc logos | Shared BrandLogoComponent + favicon | Visual check | Resolved |
| DEF-019 | Medium | No automated tests | Test suite not created | Smoke scripts + build used; roadmap added | Documented | Open |
| DEF-020 | Low | No screenshot assets | Images not captured | Capture plan added in 7.1 | Pending capture | Open |

### 8.4 Test Results Summary

#### 8.4.1 Verification Matrix

| Verification | Command / artifact | Result |
| --- | --- | --- |
| Angular production build | `npm --prefix frontend run build` | Application bundle generation complete |
| Backend syntax | `node --check` across 16 JS files | 16 / 16 passed |
| Health endpoint | `GET /api/health` | `status: ok` |
| Secrets smoke | `secrets-smoke.ps1` | Passed |
| Core API smoke | `smoke.ps1` | Passed after retry |
| Update smoke | `update-smoke.ps1` | Passed |
| Scorecard smoke | `scorecard-smoke.ps1` | Passed |
| Image smoke | `image-smoke.ps1` | Passed |
| Time smoke | `time-smoke.ps1` | Passed |
| Leaderboard smoke | `leaderboard-smoke.ps1` | Passed after retry |
| Dev server | `GET http://localhost:4200` | HTTP 200 |
| Automated unit tests | Not configured | Not applicable |

#### 8.4.2 Smoke Suite Descriptions

| Suite | What it proves |
| --- | --- |
| `secrets-smoke.ps1` | Per-quiz secret can be set, wrong secret rejected, correct secret unlocks, lock works. |
| `smoke.ps1` | Registration, login, quiz creation, publish, attempt submit, history. |
| `update-smoke.ps1` | Quiz patch operations preserve data integrity. |
| `scorecard-smoke.ps1` | Scorecard response contains all fields used by UI. |
| `image-smoke.ps1` | Question image field round-trips and renders. |
| `time-smoke.ps1` | `timeTakenSeconds` and duration are stored/returned. |
| `leaderboard-smoke.ps1` | Ranking fields and player details are correct. |

#### 8.4.3 Known Caveats

- Smoke scripts are stored in a local temp workspace, not in the repository.
- Some smoke suites needed a retry because the local server was still starting; this was environmental, not a functional failure.
- Browser extension console errors (`whatsapp-express-fte.js`, `chatgpt-express-fte.js`, `ShowOneChild.js`) are extension noise, not app errors.
- Existing databases with duplicate attempts can block the unique index until duplicates are removed.
- Old attempts without `timeTakenSeconds` display `00:00:00`.

#### 8.4.4 Release Readiness Criteria

| Criterion | Status |
| --- | --- |
| Production build succeeds | Yes |
| Backend starts with valid env | Yes |
| Core API flows smoke-tested | Yes |
| UI defects from review fixed | Yes |
| Documentation complete | Yes |
| Automated test suite in repo | No — future scope |
| Screenshot assets captured | Pending |

---

## 9. Project Conclusion

### 9.1 Implementation Details & Achievements

#### 9.1.1 Frontend Implementation

| Area | Implementation |
| --- | --- |
| App shell | `app.component.ts` with sticky navbar, theme toggle, toast host, brand logo. |
| Routing | `app.routes.ts` with guards for dashboard, explore, profile, quiz, review, editor, leaderboard. |
| State | Angular signals for quizzes, attempts, filters, scorecard, theme, UI flags. |
| Services | `AuthService`, `QuizService`, `ToastService`, `ThemeService`. |
| Models | `User`, `Quiz`, `AttemptHistory`, scorecard data interfaces. |
| Shared components | Brand logo, attempt scorecard, attempt review, toast host. |
| Pages | Home, auth, dashboard, explore, profile, quiz play, quiz editor, review pages, leaderboard. |
| Styling | Global design tokens in `styles.css`; page-scoped CSS for each feature. |

#### 9.1.2 Backend Implementation

| Area | Implementation |
| --- | --- |
| Entry point | `server.js` starts Express after env/db validation. |
| App setup | `app.js` configures CORS, JSON limit 6 MB, Morgan, security headers, routes, error handlers. |
| Auth | `routes/auth.js` register/login/me; bcrypt and JWT utilities. |
| Quizzes | `routes/quizzes.js` CRUD, publish state, answer-key unlock/lock. |
| Attempts | `routes/attempts.js` submit, history, overview, leaderboard, review, delete. |
| Middleware | `requireAuth`, `requireRole`, `optionalAuth`, rate limiter, security headers, error handler. |
| Models | User, Quiz, Attempt with validators, indexes, hooks. |
| Bootstrap | `seedAdmin.js` and environment-based admin creation. |

#### 9.1.3 Key Algorithms

**One-attempt check**

1. Query `Attempt` by `{ user, quiz }`.
2. If found, return conflict.
3. Otherwise evaluate and insert.
4. Unique compound index protects against race conditions.

**Answer-key unlock**

1. Admin sends plaintext secret.
2. Backend loads quiz with `answerKeySecretHash` explicitly selected.
3. bcrypt compares plaintext to hash.
4. On success, set `isAnswerKeyUnlocked=true` and `answerKeyUnlockedAt=now`.

**Snapshot creation**

1. For each quiz question, copy id/text/image/options/correct option/explanation/points/negative points.
2. Store snapshot array in attempt.
3. Review uses snapshot first; legacy attempts fall back to live quiz data.

**Progress percentage**

```ts
progressPercent = total === 0
  ? 0
  : Math.round(((currentIndex + 1) / total) * 100);
```

Used by both text label and bar width.

#### 9.1.4 Achievements

- Complete full-stack assessment lifecycle implemented.
- Secure role-based access on frontend and backend.
- One-attempt rule enforced at database level.
- Answer keys protected with hashed per-quiz secrets.
- Historical reviews stabilized with snapshots.
- Premium responsive UI delivered with dark/light themes.
- Admin analytics and leaderboard delivered.
- All recorded verification checks passed.
- Detailed documentation produced in required order.

### 9.2 Business/Academic Impact

#### 9.2.1 Stakeholder Impact Table

| Stakeholder | Benefit | Evidence in system |
| --- | --- | --- |
| Faculty | Faster quiz setup and grading | Quiz editor, auto-scoring |
| Faculty | Controlled answer release | Secret unlock/lock |
| Student | Immediate result | Scorecard on submit |
| Student | Long-term access to results | Attempt history |
| Student | Better learning | Explanation review after unlock |
| Institution | Central records | MongoDB collections |
| Institution | Performance insight | Admin overview and leaderboard |
| Developer | Maintainable codebase | Modular frontend/backend structure |
| Evaluator | Clear proof of work | Documentation, build, smoke results |

#### 9.2.2 Academic Value

- Supports formative and summative assessment.
- Encourages consistent marking through server-side rules.
- Enables delayed answer-key release for exam integrity.
- Provides review material for classroom discussion.
- Reduces administrative workload.

#### 9.2.3 Business Value

- Open-source stack reduces licensing cost.
- Self-hosting keeps data under institutional control.
- Architecture supports future SaaS expansion.
- Modular design lowers maintenance cost.
- Analytics features increase platform value.

#### 9.2.4 Risk Reduction

| Risk | Reduction mechanism |
| --- | --- |
| Answer leak | Hashed secret and explicit unlock. |
| Duplicate attempts | Unique compound index. |
| Grade disputes | Stored snapshot and evaluated answers. |
| Unauthorized access | Guards and role middleware. |
| Data loss | MongoDB persistence and recommended backups. |
| UI regressions | Regression checklist in testing section. |

### 9.3 Challenges Overcome

| # | Challenge | Difficulty | Solution | Outcome |
| --- | --- | --- | --- | --- |
| 1 | Role separation across two layers | High | Frontend guards + backend middleware | Consistent authorization |
| 2 | Preventing duplicate attempts | High | Unique index `(user, quiz)` | Race-safe enforcement |
| 3 | Hiding answers until release | High | Hashed secret + flag + API gating | Secure answer control |
| 4 | Preserving historical review | High | Question snapshot in attempt | Stable old reviews |
| 5 | Scoring with negative marks | Medium | Server-side algorithm with clamping | Accurate results |
| 6 | Image handling | Medium | URL/base64 + no-referrer policy | Reliable image display |
| 7 | Timer and auto-submit | Medium | Countdown signal + exit guard | No lost attempts |
| 8 | Scorecard centering | Medium | Removed transform; z-index and padding fix | Visible close button |
| 9 | Progress bar visibility | Medium | Block-level fill element | Visual matches percent |
| 10 | Dashboard layout conflicts | Medium | Rebuilt grids and scoped CSS | No clipping/overlap |
| 11 | Admin button crowding | Low | Vertical stacked actions | Full quiz name visible |
| 12 | Legacy session/DB names | Low | Migration and retained DB name | Smooth rebrand continuity |

#### 9.3.1 Technical Trade-offs

| Decision | Trade-off | Reason |
| --- | --- | --- |
| Embed questions in quiz | Larger quiz documents | Fast reads and simple delivery. |
| Embed snapshot in attempt | Duplicate question data | Historical accuracy. |
| In-memory rate limiter | Not multi-instance safe | Simple for current single-server deployment. |
| Signal-based state | Requires Angular 18 | Modern reactive UI with less boilerplate. |
| Global design tokens | Requires disciplined scoping | Consistent theme across pages. |
| Conceptual academic tables not implemented | Index coverage only | Avoids adding unused/fake collections. |

### 9.4 Future Scope

#### 9.4.1 Short-Term Enhancements

| Enhancement | Value | Dependencies |
| --- | --- | --- |
| Add automated unit tests | Catch helper regressions | Jest/Vitest setup |
| Add API integration tests | Verify routes automatically | Supertest |
| Move smoke scripts into repo | Reproducible verification | Test folder + docs |
| Add CI pipeline | Build on every push | GitHub Actions |
| Add environment-based API URL | Easier deployment | Angular runtime config |
| Add pagination | Handles large lists | Backend query params |

#### 9.4.2 Medium-Term Enhancements

| Enhancement | Value |
| --- | --- |
| Question bank | Reuse questions across quizzes. |
| More question types | Better assessment coverage. |
| Question shuffling | Reduced memorisation. |
| Email verification/password reset | Better account security and UX. |
| Refresh tokens | Smoother long sessions. |
| CSV/PDF result export | Reporting for faculty. |
| Advanced charts | Deeper performance analysis. |
| Multi-college model | Implement conceptual tables from 6.3. |

#### 9.4.3 Long-Term Enhancements

| Enhancement | Value |
| --- | --- |
| Native mobile app | Learning on the go. |
| LMS integration | Institution-wide adoption. |
| Proctoring | High-stakes exam support. |
| AI question suggestions | Faster authoring. |
| Multi-language support | Wider accessibility. |
| Redis cache and queue | Higher scale. |
| Microservices | Independent scaling. |
| White-label deployment | Institutional branding. |

#### 9.4.4 Suggested Roadmap

| Phase | Timeline | Focus |
| --- | --- | --- |
| Phase 1 | Next sprint | Tests in repo, CI, env config, pagination. |
| Phase 2 | 1–2 months | Question bank, exports, password reset, charts. |
| Phase 3 | 3–6 months | Multi-college, notifications, shuffling, more question types. |
| Phase 4 | 6–12 months | Mobile app, LMS integration, proctoring, AI assistance. |

### 9.5 Final Recommendations

#### 9.5.1 Deployment Checklist

- [ ] Set strong `JWT_SECRET`.
- [ ] Configure production `MONGODB_URI`.
- [ ] Set `CLIENT_URL` to the deployed frontend origin.
- [ ] Bootstrap admin with a strong password.
- [ ] Use HTTPS.
- [ ] Disable verbose logging in production.
- [ ] Configure database backups.
- [ ] Add monitoring and alerting.
- [ ] Run production frontend build.
- [ ] Verify health endpoint.

#### 9.5.2 Security Checklist

- [ ] Keep `.env` out of version control.
- [ ] Rotate admin password and JWT secret periodically.
- [ ] Move rate limiting to Redis for multi-instance deployment.
- [ ] Add refresh-token rotation.
- [ ] Add email verification.
- [ ] Validate and sanitize all inputs.
- [ ] Keep dependencies updated.
- [ ] Perform periodic security audits.

#### 9.5.3 Scalability Checklist

- [ ] Add indexes for new query patterns.
- [ ] Add pagination to list endpoints.
- [ ] Move base64 images to object storage.
- [ ] Add caching for published quizzes.
- [ ] Use a process manager or container orchestration.
- [ ] Consider read replicas for analytics.

#### 9.5.4 UX Checklist

- [ ] Capture screenshots listed in 7.1.
- [ ] Test on real mobile devices.
- [ ] Add keyboard navigation checks.
- [ ] Add loading and empty states review.
- [ ] Keep progress bar and percent text synchronized.
- [ ] Keep scorecard centered on all pages.
- [ ] Ensure no panel clips card borders.

#### 9.5.5 Development Checklist

- [ ] Add automated test suite.
- [ ] Add ESLint/Prettier.
- [ ] Add OpenAPI documentation.
- [ ] Add contributor guide.
- [ ] Add changelog.
- [ ] Keep documentation updated with each release.

---

## 10. References

### 10.1 Websites

#### 10.1.1 Official Framework and Runtime Documentation

| Resource | URL | Used for |
| --- | --- | --- |
| Node.js | https://nodejs.org/docs/ | Runtime APIs and ES modules. |
| Express | https://expressjs.com/ | Routing and middleware patterns. |
| MongoDB | https://www.mongodb.com/docs/ | Collections, indexes, queries. |
| Mongoose | https://mongoosejs.com/docs/ | Schemas, validators, hooks. |
| Angular | https://angular.dev/ | Components, signals, router, guards. |
| TypeScript | https://www.typescriptlang.org/docs/ | Typing and interfaces. |
| RxJS | https://rxjs.dev/ | Observable patterns. |

#### 10.1.2 Security References

| Resource | URL | Used for |
| --- | --- | --- |
| JWT introduction | https://jwt.io/introduction | Token structure and usage. |
| bcryptjs | https://github.com/dcodeIO/bcrypt.js | Password hashing approach. |
| OWASP Top 10 | https://owasp.org/www-project-top-ten/ | Security checklist. |
| MDN Web Security | https://developer.mozilla.org/en-US/docs/Web/Security | Browser security practices. |

#### 10.1.3 General Learning Resources

| Resource | URL | Used for |
| --- | --- | --- |
| MDN Web Docs | https://developer.mozilla.org/ | Web APIs and CSS behaviour. |
| Stack Overflow | https://stackoverflow.com/ | Debugging references. |
| GitHub Docs | https://docs.github.com/ | Version control workflow. |
| npm Docs | https://docs.npmjs.com/ | Package and script management. |

### 10.2 Tools & Resources

#### 10.2.1 Development Tools

| Tool | Use |
| --- | --- |
| Visual Studio Code | Editing frontend and backend code. |
| Angular CLI | Serve, build, and generate components. |
| Node.js / npm | Runtime and package management. |
| Nodemon | Backend auto-reload. |
| Git / GitHub | Version control and remote push. |
| Postman / PowerShell | API exploration and smoke tests. |
| MongoDB Compass | Data inspection. |

#### 10.2.2 Design and Diagramming Tools

| Tool | Use |
| --- | --- |
| Mermaid | ER, DFD, flow, and state diagrams embedded in Markdown. |
| Draw.io | Alternative diagram authoring. |
| Lucidchart | Alternative academic diagram authoring. |
| Chrome DevTools | Layout measurement, console debugging, viewport testing. |
| Lighthouse | UI performance auditing. |

#### 10.2.3 Testing and Monitoring Tools

| Tool | Use |
| --- | --- |
| PowerShell smoke scripts | API verification. |
| `node --check` | Backend syntax verification. |
| Angular build | Frontend compile verification. |
| Morgan | HTTP request logging. |
| Future: Jest/Vitest | Unit tests. |
| Future: Supertest | API integration tests. |
| Future: Cypress/Playwright | End-to-end tests. |

### 10.3 AI Tools

#### 10.3.1 Tools Used

| Tool | Purpose in this project |
| --- | --- |
| ChatGPT / OpenAI models | Documentation drafting, debugging suggestions, code review guidance. |
| GitHub Copilot | Inline completion and boilerplate assistance. |
| Claude | Reasoning about complex layout/state issues. |
| Gemini | Research support and alternative explanations. |
| OpenCode agent | Repository inspection, implementation, build verification, commit and push. |

#### 10.3.2 Usage Guardrails

- AI suggestions were reviewed against actual repository files.
- No API keys or real credentials were shared with AI tools.
- Generated diagrams and tables were checked against real schemas.
- Conceptual academic tables were explicitly labelled as not implemented.
- No fake test percentages or invented runtime metrics were included.
- Final responsibility for code and content remains with the project author.

#### 10.3.3 Disclosure Statement

AI tools assisted with drafting, debugging, and documentation formatting. All implementation decisions were validated against the running application, backend routes, database models, and build output.

### 10.4 Project Work Declaration

| Field | Value |
| --- | --- |
| Project title | Prashnora — Full-Stack Quiz and Assessment Platform |
| Document title | Detailed Project Documentation |
| Prepared by | `[Student Name]` |
| Enrollment / Roll number | `[Enrollment Number]` |
| Class / Semester | `[Class and Semester]` |
| Guide / Faculty | `[Guide Name]` |
| Institution | `[College Name]` |
| Submission date | 23 November 2026 |

#### 10.4.1 Declaration

I declare that this project and documentation have been prepared by me for academic evaluation. The application was developed using Angular, Node.js, Express, and MongoDB. The architecture, code, workflows, diagrams, test records, and documentation presented here reflect the actual project repository.

I confirm that:

1. The implementation is my own work, supported by the tools listed in sections 10.1–10.3.
2. External libraries and frameworks are properly acknowledged.
3. AI tools were used only for assistance, suggestions, and documentation support.
4. No confidential credentials, real secrets, or personal data are included.
5. Conceptual academic tables that are not implemented are clearly marked as such.
6. Test results reported are based on recorded build, syntax, smoke, and manual verification.
7. No content has been copied from another student project without acknowledgement.

#### 10.4.2 Scope of Personal Work

| Area | Contribution |
| --- | --- |
| Requirement analysis | Identified admin/faculty and student workflows. |
| Frontend | Built Angular pages, routing, guards, dashboards, player, editor, review, theme, toasts. |
| Backend | Built Express APIs, auth, quiz, attempt, admin routes and middleware. |
| Database | Designed User, Quiz, Attempt schemas, indexes, validators, snapshots. |
| UI/UX | Designed dark-theme responsive layout and design tokens. |
| Testing | Performed build, syntax, smoke, and manual UI verification. |
| Documentation | Prepared this detailed document in the required order. |

#### 10.4.3 Authenticity and Integrity Statement

This document is original work created for educational purposes. Where the supplied index required academic entities beyond the implemented system, they are documented transparently as conceptual structures rather than presented as implemented features. The project demonstrates full-stack development capability, secure authentication, role-based access, automated assessment, and maintainable architecture.

| Role | Signature | Date |
| --- | --- | --- |
| Student | ____________________________ | ____________________________ |
| Guide | ____________________________ | ____________________________ |

---

**End of detailed documentation**
