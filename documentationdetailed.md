# Prashnora — Detailed Project Documentation

## Document Control

| Field | Value |
| --- | --- |
| Project | Prashnora — Quiz and Assessment Platform |
| Repository folder | `prashnora` |
| Remote | `QuizForge-Latest` |
| Document file | `documentationdetailed.md` |
| Document version | 4.0 — Full source-audited edition |
| Prepared on | 4 December 2026 |
| Last source audit | 4 December 2026 |
| Status | Source-audited against the current backend/frontend; no runtime/build/test evidence is bundled in the repository |
| Scope | Frontend, backend, database, design, verification checklists, conclusion, references |
| Intended audience | Admin, academic evaluator, developer, maintainer |
| Frontend | Angular 18, TypeScript 5.4, RxJS 7.8, standalone components |
| Backend | Node.js 18+, Express 4, ES modules |
| Database | MongoDB with Mongoose 8 |
| Authentication | JWT bearer tokens and bcryptjs hashing |
| Frontend dev URL | `http://localhost:4200` |
| API base URL | `http://localhost:5000/api` — hardcoded in `frontend/src/app/core/config/api.ts` |
| Database name | `prashnora` |
| Frontend routes | 12 functional routes plus a wildcard redirect; all page components are eagerly imported |
| API endpoints | 19 HTTP endpoints under `/api` |
| Collections | 3: `users`, `quizzes`, `attempts` |

## Accuracy Note

This document was rewritten after a full source audit on 4 December 2026. Only the implemented runtime roles, features, APIs, schemas, and screens are described as implemented. Where the supplied academic index names structures that do not exist in the application, they are explicitly marked **conceptual / index-only** and are not presented as project features. The audit covered `backend/src`, `frontend/src`, both dependency manifests, the route table, the schema definitions, and the existing project documentation.

## Current System Snapshot

| Area | Verified implementation |
| --- | --- |
| Runtime roles | Exactly 2: `admin` and `player`. Registration always creates `player`. |
| Frontend routes | 12 functional Angular routes plus a `**` redirect to `/`; all page components are eagerly imported. |
| API endpoints | 19 HTTP endpoints under `/api` (health, auth, quizzes, attempts). |
| Collections | 3: `users`, `quizzes`, `attempts`. Questions/options are embedded in quizzes; answers/snapshots are embedded in attempts. |
| Authentication | JWT bearer token with 7-day expiry; bcrypt cost 10 for passwords and cost 12 for per-quiz answer-key secrets. |
| Attempt policy | One attempt per user/quiz, enforced by a backend pre-check and a unique compound index. |
| Answer review | Gated per quiz: correct answers, correctness, marks, and explanations are omitted until an admin unlocks that quiz's answer key. |
| Admin visibility | Overview metrics, latest 50 attempts, client-side filters, attempt review, leaderboard, and a leaderboard scorecard with full answers. |
| Rate limiting | In-memory, login/register only: 30 requests per 10 minutes per IP, `429` with `Retry-After`. |
| Request limit | 6 MB JSON body, raised to support base64 question images. |
| Screenshot assets | Not included in the repository; the recommended full coverage inventory is in section 7.1. |
| Automated tests / CI | Not present. |

## Runtime Roles

The application has exactly two runtime roles:

| Runtime role | Description |
| --- | --- |
| `admin` | Creates and manages quizzes, controls answer-key release, reviews attempts, and views the leaderboard. |
| `player` | Registers, browses published quizzes, attempts once, and views own results. |

There is no third runtime role, no user-management role, and no institution hierarchy in code. Quiz management is an `admin` capability, not a separate role.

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
| bcrypt | BCrypt password hashing algorithm |
| CORS | Cross-Origin Resource Sharing |
| CRUD | Create, Read, Update, Delete |
| DFD | Data Flow Diagram |
| ER | Entity-Relationship |
| FK | Foreign Key |
| JWT | JSON Web Token |
| PK | Primary Key |
| UI | User Interface |
| UX | User Experience |

---

## 1. Introduction

### 1.1 Core Purpose

#### 1.1.1 Problem Statement

Manual MCQ assessment has several practical problems:

- Question papers are prepared, printed, and distributed repeatedly.
- Answer sheets must be collected and graded by hand.
- Manual grading is slow and can be inconsistent.
- Players receive feedback late, often after the next class.
- Answer keys may leak before the assessment window closes.
- Historical attempts are difficult to search and review.
- There is no automatic one-attempt rule, scorecard, or leaderboard.

#### 1.1.2 Proposed Solution

Prashnora digitizes the core MCQ quiz lifecycle:

1. An `admin` user creates a quiz with metadata, questions, four options per question, one correct option, marks, and an answer-key secret.
2. The quiz is stored in MongoDB with embedded questions and options.
3. The admin publishes the quiz so `player` users can see it.
4. A player registers, logs in, opens a published quiz, and answers within a timer.
5. On submission, the backend validates answers, evaluates marks, stores an attempt with a question snapshot, and returns the result summary.
6. The player immediately sees a scorecard with score, percentage, counts, accuracy, time taken, and submission date.
7. Correct answers and explanations remain hidden until the admin unlocks that quiz’s answer key with its secret.
8. The admin can view recent attempts, review attempts, delete records, and view a leaderboard.

#### 1.1.3 Scope

**Implemented**

- Registration and login.
- Exactly two runtime roles: `admin` and `player`.
- Quiz create, edit, publish state, and delete.
- Embedded MCQ questions with exactly four options and one correct option.
- Optional question image by URL or base64 upload.
- Per-question points, negative marks, and explanation.
- Per-quiz hashed answer-key secret with unlock and lock.
- Timed quiz play with palette, mark-for-review, progress bar, and auto-submit.
- One attempt per user per quiz.
- Server-side scoring, snapshots, scorecards, and gated answer review.
- Admin recent-attempt filters, single-attempt delete, and leaderboard.
- Theme toggle and toast notifications.
- Responsive layouts for dashboard and quiz screens.

**Not implemented**

- Any runtime role beyond `admin` and `player`.
- User management, role assignment, system settings, or admin user list.
- Essay, matching, coding, or true/false question types.
- Reusable question bank or question shuffling.
- Untimed quizzes.
- Server-authoritative timer or offline attempt sync.
- Live score calculation while answering.
- Email verification, password reset, OAuth, or profile editing.
- CSV/PDF export, pagination, proctoring, native mobile app, or LMS integration.
- Automated test suite, screenshot assets, or CI configuration in the repository.

#### 1.1.4 Stakeholders

| Stakeholder | Need fulfilled |
| --- | --- |
| Admin | Build quizzes, set scoring, publish, unlock answers, review attempts. |
| Player | Browse quizzes, attempt once, see result, reopen scorecard, review after unlock. |
| Academic evaluator | Evidence of full-stack design, secure flows, and source-audited documentation. |
| Developer / maintainer | Modular structure, documented APIs, clear data model, reproducible setup steps. |

#### 1.1.5 Success Criteria

| ID | Criterion | Verification method |
| --- | --- | --- |
| SC-1 | A new player can register and log in. | Manual API/UI check. |
| SC-2 | An admin can create and publish a valid quiz. | Manual API/UI check. |
| SC-3 | A player sees only published quizzes. | API/UI observation. |
| SC-4 | A user can submit only one attempt per quiz. | Duplicate-submission check. |
| SC-5 | Score equals the sum of awarded positive and negative marks. | Manual scoring check. |
| SC-6 | Answer review is hidden until the quiz key is unlocked. | Manual gating check. |
| SC-7 | Historical question content remains stable through snapshots. | Review-after-edit check. |
| SC-8 | Frontend production build command completes. | `npm --prefix frontend run build`. |
| SC-9 | Backend starts with valid environment and MongoDB. | `npm start` in `backend/`. |

No test logs, coverage percentages, or performance measurements are bundled with the repository.

### 1.2 User Roles

#### 1.2.1 Role Definitions

| Role | Database value | Capabilities |
| --- | --- | --- |
| Admin | `admin` | Quiz library, editor, publish state, answer-key unlock/lock, attempt review, single-attempt delete, overview, leaderboard. |
| Player | `player` | Published quiz browsing, one attempt per quiz, scorecard, own history, gated answer review. |

Registration always creates `player`. Role cannot be chosen during registration. Admin accounts are created by the bootstrap logic in `backend/src/server.js` or by `npm run seed:admin`.

#### 1.2.2 Permission Matrix

| Capability | Admin | Player | Enforcement |
| --- | --- | --- | --- |
| Register account | — | Yes | Public API creates `player`. |
| Login | Yes | Yes | Public API. |
| View own auth profile | Yes | Yes | `requireAuth`. |
| Browse published quizzes | Yes | Yes | `GET /api/quizzes`. |
| Browse all quizzes | Yes | No | `scope=all` honoured for admins only. |
| Create quiz | Yes | No | `requireRole('admin')`. |
| Edit quiz | Yes | No | `requireRole('admin')`. |
| Delete quiz and its attempts | Yes | No | `requireRole('admin')`. |
| Publish / unpublish | Yes | No | `requireRole('admin')`. |
| Set answer-key secret | Yes | No | Quiz editor and admin API. |
| Unlock / lock answer key | Yes | No | `requireRole('admin')`. |
| Start attempt | API allows | Yes | `requireRole('player','admin')`. |
| Submit one attempt | API allows | Yes | Unique index `{user, quiz}`. |
| View own history | Yes | Yes | `requireAuth`. |
| View own scorecard | Yes | Yes | Owner check. |
| View detailed review | Yes; correct fields only when key unlocked | Own review; correct fields only when key unlocked | Owner/admin check plus review API gating. |
| View admin overview | Yes | No | `requireRole('admin')`. |
| View leaderboard | Yes | No | `authGuard` + `adminGuard` + API role check. |
| Delete single attempt | Yes | No | Dashboard control + API. |
| Delete attempts by user/quiz | API exists | No | API exists, no dashboard control. |

#### 1.2.3 Role Resolution Flow

1. User logs in through `POST /api/auth/login`.
2. Backend verifies the bcrypt password hash.
3. Backend signs a JWT containing `userId` and `role`; it expires in 7 days and is validated locally before first use.
4. Frontend stores `prashnora_token` and `prashnora_user`.
5. `AuthService` exposes signals for token, current user, authentication, and admin state.
6. `authGuard` protects authenticated routes.
7. `adminGuard` protects admin routes on the client.
8. Backend middleware re-resolves the user from MongoDB and checks the database role on every protected request.

#### 1.2.4 Admin Journey

1. Log in as `admin`.
2. Open **Create Quiz** or edit an existing quiz.
3. Enter title, slug, description, category, difficulty, and duration.
4. Add one or more MCQ questions.
5. For each question, add text, optional image, four options, one correct option, explanation, points, and negative marks.
6. Set an answer-key secret of at least 12 characters and at most 72 UTF-8 bytes.
7. Save with the desired publish state.
8. Monitor attempts from the dashboard.
9. Unlock answers with the quiz secret when ready.

#### 1.2.5 Player Journey

1. Register or log in as `player`.
2. Open dashboard or Explore.
3. Select a published quiz.
4. Start the timer and answer questions.
5. Use the palette, clear response, save and next, or mark for review.
6. Submit manually or wait for auto-submit at timeout.
7. Read the result screen and scorecard.
8. Reopen saved scorecard from history/profile.
9. Open detailed answer review only after the admin unlocks that quiz.

### 1.3 Key Features

#### 1.3.1 Secure Authentication

- Registration creates `player` and enforces 6–72 byte passwords.
- Passwords are hashed with bcryptjs cost 10 in a Mongoose pre-save hook.
- Login returns a JWT signed with `JWT_SECRET`; the token expires in 7 days.
- Login and register are rate limited in memory to 30 requests per 10 minutes per IP. The limiter is scoped to those two routes only and uses `trust proxy=1` for client IP resolution behind a proxy.
- CORS allows one configured origin (`CLIENT_URL`, default `http://localhost:4200`); `x-powered-by` is disabled and JSON bodies are limited to 6 MB for base64 question images.
- Security headers set `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and a restrictive `Permissions-Policy`.
- Invalid or expired tokens clear the session and redirect to login.
- A 401 from `/answer-key/unlock` is deliberately excluded from session clearing so the admin sees the wrong-secret error.
- Stored user objects are validated before use; sessions use only `prashnora_token` and `prashnora_user`. Pre-rebrand sessions are not migrated, so users sign in again once after the update.

#### 1.3.2 Role-Based Access Control

- Frontend guards: `authGuard`, `adminGuard`, `quizExitGuard`.
- Backend middleware: `requireAuth`, `requireRole`, `optionalAuth`.
- `optionalAuth` ignores invalid tokens on public quiz routes instead of failing the request.
- Admin-only pages: editor, admin review, leaderboard, and admin dashboard controls.
- Player pages: dashboard, explore, profile, quiz play, own review.

#### 1.3.3 Quiz Builder

- Reactive form with a `FormArray` of questions.
- New quizzes default to published, difficulty `Beginner`, 15 minutes, and one blank question.
- Exactly four non-empty options and exactly one correct option per question.
- Question text, optional image URL/upload, explanation, points, and negative points.
- Image upload accepts PNG/JPG/GIF/WebP up to about 3 MB and stores a base64 data URL.
- The file input is reset after selection, preview uses `no-referrer`, and the image can be cleared.
- A live completion bar counts title, slug, description, category, secret readiness, and fully completed questions.
- Secret is required on create and optional on edit; blank edit keeps the existing secret.
- Server rule: minimum 12 characters and maximum 72 UTF-8 bytes; editor validates 12–72 characters.

#### 1.3.4 Publishing Workflow

- `isPublished` controls player visibility.
- Player quiz APIs return only published quizzes.
- Admin can request `scope=all` to include unpublished quizzes.
- Publishing does not unlock answers.
- A new secret, or any submitted `questions` array, re-locks the answer key and clears the unlock timestamp.

#### 1.3.5 Timed Attempt Interface

- Countdown timer derived from required `durationInMinutes`; urgency styling changes at 20% remaining and at 60 seconds.
- Progress bar and `Question N of M` label reflect position, not answer completion.
- Palette states are marked, answered, unvisited, not-answered, and visited; forward jumps are disabled until preceding questions are visited.
- Clear response, save and next, previous, mark/unmark for review, palette toggle, and submit controls.
- Manual submit opens a confirmation modal with answered/remaining counts; backdrop click or Escape cancels.
- Auto-submit at zero, route-exit flush via `quizExitGuard`, and logout flush via `AuthService`.
- Logout from a quiz page waits for the flush with an 8-second fallback; `beforeunload` only warns and does not flush asynchronously.
- If an exit/logout submit fails, navigation still proceeds; the submit error is not a blocking guard.
- Timer and elapsed time are client-reported; backend clamps elapsed seconds to quiz duration.
- Reopening a submitted quiz shows the **Quiz Already Attempted** panel instead of the exam. The panel blocks retakes and offers **Scorecard** when the answer key is locked, or **View Answer** when it is unlocked, plus **Return to Dashboard**.
- The already-attempted state is reached from Explore, the player dashboard, or a direct `/quiz/:id` visit. The same attempt remains available from dashboard/profile history.

#### 1.3.6 One-Attempt Enforcement

- Unique compound index on `{user: 1, quiz: 1}`.
- Backend pre-check returns HTTP 403 with `attemptedAt` when a record already exists.
- A duplicate-key race also returns 403, but without `attemptedAt`.
- No cleanup script is bundled; duplicate legacy records must be removed manually before the unique index can build.

#### 1.3.7 Server-Side Scoring

- Correct answer: award `points`.
- Wrong answer: deduct `negativePoints`.
- Skipped answer: zero.
- Per-question rule: `pointsAwarded = isCorrect ? points : attempted ? -negativePoints : 0`.
- `score = Σ pointsAwarded`; `maxScore = Σ question.points`.
- `percentage = maxScore === 0 ? 0 : round2((score / maxScore) * 100)`.
- `accuracy = attemptedCount === 0 ? 0 : round2((correctCount / attemptedCount) * 100)`.
- `attemptedCount = correctCount + wrongCount`; skipped questions are counted in `skippedCount` but are not stored as answer rows.
- `timeTakenSeconds` is clamped to `[0, durationInMinutes * 60]`; invalid or missing time becomes `0`.
- The final score is the raw sum of awarded marks; negative totals are possible.
- `maxScore`, `percentage`, `accuracy`, marks from correct answers, and negative marks lost are stored or derived.

#### 1.3.8 Answer-Key Gating

- Per-quiz secret is bcrypt-hashed with cost 12 in `answerKeySecretHash`.
- The hash field is `select: false` and never returned by normal queries.
- Admin unlocks with the plaintext secret; wrong secret returns 400 and missing hash returns 409.
- Lock hides answers again.
- Quiz list responses strip correct-answer flags and explanations for players.
- Review API hides correct option, explanation, and marks until the quiz key is unlocked.

#### 1.3.9 Attempt Snapshots

- At submission, question text, image, options, correct option ID, explanation, points, and negative points are copied into the attempt.
- Review prefers snapshot question content.
- Legacy attempts without snapshots fall back to live quiz data where possible.
- Live quiz metadata such as title/category may still be preferred in history, overview, and leaderboard responses.

#### 1.3.10 Scorecard and Review

- Shared scorecard modal used in quiz result, already-attempted screen, dashboard, profile, and leaderboard.
- Score ring, grade label, grade remark, breakdown, distribution, totals, marks, duration, time taken, and submitted date.
- Scorecard can optionally show player initials/email and rank chips; it closes via X, footer button, backdrop, or Escape.
- Scorecard and review dates use Angular `date: 'medium'`; dashboard attempt rows use `dd MMM yyyy`; profile rows use `en-IN` `dd Mon yyyy`.
- While locked, review still shows the player's selected answers but hides correct option, correctness, marks, and explanation; a **Check again** button reloads unlock state.
- Review requests use `Cache-Control: no-cache` and a cache-buster; the API returns `no-store` headers.
- Question images have hover/full-screen preview and a fallback when the image fails to load.
- Shared review component shows question image, selected answer, correct answer, explanation, and marks when unlocked.

#### 1.3.11 Admin Overview and Leaderboard

- Admin overview API returns total quizzes, total attempts, and latest 50 attempts.
- Dashboard derives published and draft counts from loaded quizzes.
- Quiz search requires Apply/Clear; recent attempts filter immediately by player name, quiz title, category, level, and date.
- Publish, lock/unlock, quiz delete, and attempt delete use confirmation dialogs and toast feedback.
- Leaderboard filters by text, quiz, category, level, duration, question count, marks, and result type; sorting follows rank, percentage, and submission time.
- Podium uses the top three by overall rank; badges mark **You**, **Winner**, **Best Player**, and per-quiz rank.
- Overall rank order is percentage → score → faster time → earlier submission; per-quiz rank is grouped by quiz key. Ranks are sequential integers with no shared ranks; missing time is ranked last.
- `GET /api/attempts/admin/leaderboard` returns ranked attempts across all users and quizzes; the dashboard's recent-attempt list is separately capped at 50 rows.
- The leaderboard **View Answers** action opens the shared scorecard with the full per-question review and is available only when that quiz's answer key is unlocked.
- Single-attempt delete has a dashboard control. Per-user and per-quiz delete APIs exist but have no UI control.

#### 1.3.12 Theme, Branding, and Toasts

- Theme follows saved preference; otherwise it follows `prefers-color-scheme`.
- Toggle is available in the top bar and profile page.
- `BrandLogoComponent` is used in navbar, auth, home, and dashboard.
- Favicon is a static asset linked from `index.html`.
- `ToastService` supports success/info/error with 3500/5000 ms durations, icons, `aria-live`, and manual dismissal; it is used by dashboard mutation actions.
- The shell has role-aware nav, mobile hamburger, initials avatar, sticky glass topbar, and a global toast host.
- Global tokens, skeleton cards, empty states, Retry actions, reduced-motion support, and breakpoints at 1080/820/560 make layouts responsive.

#### 1.3.13 Explore, Profile, Home, and Auth Pages

- Explore shows published count, category count, and attempted-by-you count; it supports search, category chips, difficulty filter, sort by featured/title/duration/questions, clear filters, skeleton cards, and distinct empty states.
- Profile shows attempts, best/average/latest percentage, real-history achievements (First Steps, Sharpshooter, Explorer, Consistency), theme toggle, and history with scorecard/gated review.
- Home shows a published-quiz count chip that hides on API failure, role-aware CTAs, a three-step explanation, feature cards, and a CSS product mockup.
- Auth uses one component for login/register with floating labels, inline errors, spinner state, trimmed inputs, and masked password fields without a visibility toggle.

### 1.4 System Impact

| Area | Before | With Prashnora |
| --- | --- | --- |
| Quiz creation | Manual paper or spreadsheet work | Digital quiz editor. |
| Grading | Manual and slow | Server-side scoring on submit. |
| Feedback | Delayed | Immediate result and scorecard. |
| Answer review | Paper discussion | Gated digital review with explanations. |
| Attempt history | Physical files | MongoDB attempt records. |
| Performance view | Manual registers | Admin overview and leaderboard. |

These are design-level benefits, not measured institutional outcomes.

---

## 2. System Information

### 2.1 Flow Diagram

#### 2.1.1 High-Level Flow

```mermaid
flowchart TD
    V[Visitor] --> H[Home Page]
    H --> A{Authenticated?}
    A -- No --> L[Login / Register]
    A -- Yes --> R{Role}
    L --> T[JWT generated and stored]
    T --> R

    R -- admin --> AD[Admin Dashboard]
    R -- player --> PD[Player Dashboard]

    AD --> AD1[Quiz Editor]
    AD1 --> AD2[Questions + Options + Marks + Secret]
    AD2 --> AD3[Save / Publish]
    AD --> AD4[Recent Attempts + Filters]
    AD --> AD5[Unlock / Lock Answer Key]
    AD --> AD6[Attempt Review]
    AD --> AD7[Leaderboard]

    PD --> PD1[Recommended / Explore Quiz]
    PD1 --> PD1A{Already attempted?}
    PD1A -- No --> PD2[Timed Quiz Player]
    PD1A -- Yes --> PD4[Result + Scorecard]
    PD2 --> PD3[Submit / Auto-submit]
    PD3 --> PD4
    PD4 --> PD5[Own History]
    AD5 -->|Unlocked quiz| PD5

    AD3 --> DB[(MongoDB)]
    AD4 --> DB
    AD6 --> DB
    PD3 --> DB
    DB --> AD4
    DB --> PD5
```

#### 2.1.2 Detailed Flow

| Step | Actor | Action | System response |
| --- | --- | --- | --- |
| 1 | Visitor | Opens home page | Landing content and published quiz count rendered. |
| 2 | User | Registers or logs in | JWT and safe user object returned. |
| 3 | Frontend | Stores token/user | Auth signals and role-aware navigation update. |
| 4 | Admin | Opens editor | Quiz form rendered. |
| 5 | Admin | Saves quiz | Mongoose validation, optional secret hashing, DB write. |
| 6 | Admin | Publishes quiz | `isPublished` updated; players can see it. |
| 7 | Player | Opens quiz | Published quiz fetched without correct answers. |
| 8 | Player | Answers and submits | Backend validates, scores, snapshots, and inserts attempt. |
| 8a | Player | Reopens an attempted quiz | Already-attempted panel appears; retake blocked; scorecard or gated answer review offered. |
| 9 | Frontend | Receives result | Result screen and scorecard rendered. |
| 10 | Admin | Unlocks answer key | Secret compared; unlock flag set. |
| 11 | Player | Opens review | Correct answers shown only if that quiz is unlocked. |

#### 2.1.3 Attempt State Machine

```mermaid
stateDiagram-v2
    [*] --> NotStarted
    NotStarted --> InProgress: start quiz
    InProgress --> InProgress: answer / clear / mark / navigate
    InProgress --> Submitted: submit
    InProgress --> Submitted: timer expiry auto-submit
    InProgress --> Submitted: exit or logout flush
    Submitted --> ResultShown
    Submitted --> AlreadyAttempted: reopen quiz
    AlreadyAttempted --> ResultShown: open scorecard
    AlreadyAttempted --> ReviewLocked: answer key locked
    AlreadyAttempted --> ReviewUnlocked: answer key unlocked
    ResultShown --> ReviewLocked: answer key locked
    ResultShown --> ReviewUnlocked: answer key unlocked
    ReviewLocked --> ReviewUnlocked: admin unlocks
    ReviewUnlocked --> ReviewLocked: admin locks
```

#### 2.1.4 Error Paths

| Condition | Handling |
| --- | --- |
| Invalid credentials | 401 and no token. |
| Missing/expired token | Frontend clears session and redirects to login. |
| Wrong role | Backend returns 403; admin routes redirect on client. |
| Duplicate attempt | 403; pre-check includes `attemptedAt`, duplicate-key race does not. |
| Invalid quiz payload | Validation error; quiz not saved. |
| Invalid answer payload | Validation error; attempt not saved. |
| Wrong answer-key secret | Error; key remains locked. |
| Quiz without stored secret | Unlock returns setup guidance error. |
| Image load failure | Frontend fallback UI. |

### 2.2 Purpose / Objectives

#### 2.2.1 Primary Objectives

1. Automate MCQ quiz creation and grading.
2. Enforce role separation and answer-key confidentiality.
3. Preserve one attempt per user per quiz.
4. Provide immediate scorecards and controlled answer review.
5. Keep historical question content stable with snapshots.
6. Provide admin visibility through overview and leaderboard.
7. Keep the codebase modular and maintainable.

#### 2.2.2 Design Principles

| Principle | Application |
| --- | --- |
| Server-side authority | Scoring, attempt uniqueness, and role checks are enforced by backend/database. |
| Least privilege | Players cannot reach authoring, overview, unlock, or leaderboard functions. |
| Explicit state | Publish and answer-key flags are stored fields. |
| Snapshot integrity | Attempts carry question content at submission time. |
| Modern Angular | Signals, standalone components, guards, interceptors. |
| Responsive UI | Grids collapse at defined breakpoints. |

#### 2.2.3 Acceptance Criteria

| ID | Criterion | Check |
| --- | --- | --- |
| AC-1 | Register and login work. | Manual API/UI check. |
| AC-2 | Valid quiz can be created and published. | Manual API/UI check. |
| AC-3 | Players see published quizzes only. | API/UI observation. |
| AC-4 | Duplicate attempts are rejected. | Duplicate submit check. |
| AC-5 | Score matches configured marks. | Manual scoring check. |
| AC-6 | Review is hidden while locked. | Manual gating check. |
| AC-7 | Snapshot preserves historical question content. | Review after quiz edit. |
| AC-8 | Frontend build command completes. | Run build command. |
| AC-9 | Backend starts with valid env and MongoDB. | Run backend. |
| AC-10 | Reopening an attempted quiz blocks a retake and offers the saved scorecard. | Reopen quiz after submit. |
| AC-11 | Admin leaderboard exposes full player answers after unlock. | Open View Answers from leaderboard. |

### 2.3 Advantages

| # | Advantage | Explanation |
| --- | --- | --- |
| 1 | Automated grading | Backend evaluates every answer on submit. |
| 2 | Immediate feedback | Result screen and scorecard appear immediately. |
| 3 | One-attempt integrity | Unique index prevents duplicate submissions. |
| 4 | Snapshot stability | Historical question content survives quiz edits. |
| 5 | Secure answer release | Per-quiz hashed secret and explicit unlock. |
| 6 | Role isolation | Guards and middleware separate admin/player access. |
| 7 | Flexible scoring | Each question has its own positive and negative marks. |
| 8 | Visual questions | Optional URL or base64 images. |
| 9 | Rich review | Correct option, marks, and explanation after unlock. |
| 10 | Admin visibility | Recent attempts, filters, overview, leaderboard. |
| 11 | Consistent UI | Shared design tokens and components. |
| 12 | Responsive layout | Dashboard and player grids collapse on smaller screens. |
| 13 | Theme support | Saved preference or OS preference with toggle. |
| 14 | Maintainable API | Auth, quiz, and attempt routes are separated. |
| 15 | Self-hostable | Open-source stack without per-user licence cost. |

### 2.4 Limitations

| # | Limitation | Impact | Possible future action |
| --- | --- | --- | --- |
| 1 | MCQ only | Cannot assess essays or code. | Add new question types. |
| 2 | Two roles only | No third runtime role. | Add role if institution requires it. |
| 3 | No question bank | Questions cannot be reused. | Add reusable question collection. |
| 4 | No shuffling | Question order is fixed. | Add seeded random order. |
| 5 | No email or password reset | Recovery needs manual help. | Add mail-based reset. |
| 6 | No refresh token | Re-login after expiry. | Add rotating refresh tokens. |
| 7 | In-memory rate limiter | Resets on restart; single-process only. | Use Redis-backed limiter. |
| 8 | Hardcoded API URL | Deployment needs code edit. | Add runtime config. |
| 9 | No automated tests | Regressions rely on manual checks. | Add Jest/Vitest/Supertest/Cypress. |
| 10 | Base64 images in MongoDB | Large quiz documents can grow. | Use object storage. |
| 11 | No pagination | Large lists may slow pages. | Add server-side pagination. |
| 12 | No export | Results cannot be exported directly. | Add CSV/PDF export. |
| 13 | No offline mode | Attempts require connectivity. | Add local draft sync. |
| 14 | No proctoring | Not suitable for high-stakes remote exams. | Add auditing/proctoring. |
| 15 | No user management UI | Role/user administration is absent. | Add admin user module. |
| 16 | Conceptual academic tables not implemented | Index-only structures remain conceptual. | Implement phased academic model. |

---

## 3. Requirement Analysis

### 3.1 Hardware Requirements

These are recommended guidelines, not measured requirements.

| Environment | CPU | RAM | Storage | Notes |
| --- | --- | --- | --- | --- |
| Development | Dual-core 1.8 GHz | 4 GB minimum, 8 GB recommended | 10 GB free | Angular builds, MongoDB, browser DevTools. |
| Server | 2 vCPU | 2 GB minimum, 4 GB recommended | 20 GB minimum | SSD preferred; grow with attempts and images. |
| Client | Modern device | 2 GB | Minimal | Modern browser with ES2020+ and localStorage. |

### 3.2 Software Requirements

#### 3.2.1 Backend Dependencies

| Package | Version | Type | Purpose |
| --- | --- | --- | --- |
| `express` | `^4.19.2` | dependency | HTTP routing and middleware. |
| `mongoose` | `^8.5.1` | dependency | Schema validation and MongoDB access. |
| `bcryptjs` | `^2.4.3` | dependency | Password and secret hashing. |
| `jsonwebtoken` | `^9.0.2` | dependency | JWT signing and verification. |
| `cors` | `^2.8.5` | dependency | Cross-origin access. |
| `dotenv` | `^16.4.5` | dependency | Environment loading. |
| `morgan` | `^1.10.0` | dependency | Request logging. |
| `nodemon` | `^3.1.4` | devDependency | Development auto-restart. |

Backend scripts: `dev`, `start`, `seed:admin`. No test script exists.

#### 3.2.2 Frontend Dependencies

| Package | Version | Type | Purpose |
| --- | --- | --- | --- |
| `@angular/core` | `^18.0.0` | dependency | Component and signal runtime. |
| `@angular/common` | `^18.0.0` | dependency | Directives and pipes. |
| `@angular/router` | `^18.0.0` | dependency | Routing and guards. |
| `@angular/forms` | `^18.0.0` | dependency | Reactive forms and template-driven filters. |
| `@angular/platform-browser` | `^18.0.0` | dependency | Browser rendering. |
| `@angular/animations` | `^18.0.0` | dependency | Animation support. |
| `@angular/compiler` | `^18.0.0` | dependency | Template compilation. |
| `@angular/platform-browser-dynamic` | `^18.0.0` | dependency | Bootstrap compatibility. |
| `rxjs` | `^7.8.1` | dependency | HTTP observable streams. |
| `tslib` | `^2.6.3` | dependency | TypeScript runtime helpers. |
| `zone.js` | `^0.14.7` | dependency | Angular change detection. |
| `@angular/cli` | `^18.0.1` | devDependency | Build and serve tooling. |
| `@angular-devkit/build-angular` | `^18.0.1` | devDependency | Angular build pipeline. |
| `@angular/compiler-cli` | `^18.0.0` | devDependency | AOT compilation. |
| `typescript` | `^5.4.5` | devDependency | Type checking. |
| `@types/node` | `^20.14.9` | devDependency | Node typings for tooling. |

Frontend scripts: `start`, `build`, `watch`. No test script exists.

#### 3.2.3 Environment Variables

| Variable | Required | Example | Notes |
| --- | --- | --- | --- |
| `PORT` | No | `5000` | API port. |
| `MONGODB_URI` | Yes | `mongodb://127.0.0.1:27017/prashnora` | MongoDB connection. |
| `JWT_SECRET` | Yes | long random string | Warns if under 32 characters. |
| `CLIENT_URL` | No | `http://localhost:4200` | CORS origin. |
| `ADMIN_NAME` | No | `Admin User` | Bootstrap admin name. |
| `ADMIN_EMAIL` | No | `admin@prashnora.com` | Bootstrap admin email. |
| `ADMIN_PASSWORD` | No | strong password | Bootstrap admin password. |

#### 3.2.4 Setup Commands

```bash
# Backend
cd backend
npm install
copy .env.example .env    # Windows PowerShell
# edit .env
npm run dev
npm run seed:admin        # optional manual bootstrap
```

```bash
# Frontend
cd frontend
npm install
npm start
npm run build
```

#### 3.2.5 Project Structure

```text
prashnora/
├── backend/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── app.js                  Express app, CORS, JSON limit, routes, error handlers
│       ├── server.js               Env validation, MongoDB connection, admin bootstrap
│       ├── config/
│       │   ├── db.js
│       │   └── env.js
│       ├── middleware/
│       │   ├── auth.js             optionalAuth, requireAuth, requireRole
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
│   ├── angular.json
│   ├── package.json
│   ├── public/
│   └── src/
│       ├── index.html
│       ├── main.ts
│       ├── styles.css
│       └── app/
│           ├── app.component.ts     Topbar, role-aware nav, theme toggle, logout
│           ├── app.config.ts
│           ├── app.routes.ts        12 functional routes + wildcard redirect
│           ├── core/
│           │   ├── config/api.ts
│           │   ├── guards/
│           │   │   ├── auth.guard.ts
│           │   │   ├── admin.guard.ts
│           │   │   └── quiz-exit.guard.ts
│           │   ├── interceptors/auth.interceptor.ts
│           │   ├── models/
│           │   │   ├── auth.model.ts
│           │   │   └── quiz.model.ts
│           │   └── services/
│           │       ├── auth.service.ts
│           │       ├── quiz.service.ts
│           │       ├── theme.service.ts
│           │       └── toast.service.ts
│           ├── pages/
│           │   ├── home-page/
│           │   ├── auth-page/
│           │   ├── dashboard-page/
│           │   ├── explore-page/
│           │   ├── profile-page/
│           │   ├── quiz-play-page/
│           │   ├── quiz-editor-page/
│           │   ├── attempt-review-page/
│           │   ├── admin-attempt-review-page/
│           │   └── admin-leaderboard-page/
│           └── shared/
│               ├── grading.ts
│               ├── attempt-review/
│               ├── attempt-scorecard/
│               ├── brand-logo/
│               └── toast-host/
├── README.md
├── DOCUMENTATION.md
└── documentationdetailed.md
```

### 3.3 System Modules

#### 3.3.1 Admin Module

| Sub-function | UI | API / data |
| --- | --- | --- |
| Overview metrics | Dashboard stat cards | `GET /api/attempts/admin/overview` + loaded quizzes. |
| Quiz library | Dashboard | `GET /api/quizzes?scope=all`. |
| Search quizzes | Dashboard quiz library | Client-side filter. |
| Publish toggle | Quiz card | `PATCH /api/quizzes/:id`. |
| Edit quiz | Quiz editor | `PATCH /api/quizzes/:id`. |
| Delete quiz | Quiz card | `DELETE /api/quizzes/:id`. |
| Unlock/lock answers | Quiz card | `POST /api/quizzes/:id/answer-key/unlock` or `.../lock`. |
| Recent attempts | Dashboard activity panel | `GET /api/attempts/admin/overview`. |
| Filter attempts | Dashboard activity filter | Client-side filters by player name, quiz title, category, level, date. |
| Review attempt | `/admin/attempts/:id/review` | `GET /api/attempts/:id/review`. |
| Delete attempt | Dashboard attempt row | `DELETE /api/attempts/:id`. |
| Leaderboard | `/admin/leaderboard` | `GET /api/attempts/admin/leaderboard`. |

Rules: only `admin` can perform these actions. Per-user and per-quiz attempt deletion APIs exist but are not wired to dashboard buttons.

#### 3.3.2 Quiz Management (Admin Capability)

| Sub-function | Validation |
| --- | --- |
| Quiz title | Required, trimmed. |
| Slug | Required, lowercase, unique. |
| Description/category | Required. |
| Difficulty | `Beginner`, `Intermediate`, `Advanced`. |
| Duration | Required, minimum 1 minute. |
| Questions | At least one. |
| Options | Exactly four non-empty options. |
| Correct option | Exactly one per question. |
| Points | Minimum 1. |
| Negative points | 0 to `points`. |
| Secret | Server: at least 12 characters and at most 72 UTF-8 bytes; editor: 12–72 characters. |
| Image | Blank, HTTP(S) URL up to 2048 chars, or allowed base64 image up to 4.5M chars. |

#### 3.3.3 Player Module

| Sub-function | UI | API / state |
| --- | --- | --- |
| Browse quizzes | Dashboard / Explore | `GET /api/quizzes`. |
| Start quiz | Quiz play page | Existing-attempt check. |
| Answer question | Question card | Local component state. |
| Mark for review | Palette | Local component state. |
| Timer/progress | Quiz header | Countdown signal and computed percent. |
| Submit | Submit button / timeout | `POST /api/attempts/:quizId/submit`. |
| Result/scorecard | Result view | Submission response. |
| History | Dashboard / Profile | `GET /api/attempts/me/history`. |
| Review | Review route or scorecard | `GET /api/attempts/:id/review`. |

#### 3.3.4 Module Interaction Matrix

| From / To | Admin | Player | Database |
| --- | --- | --- | --- |
| Admin | — | Publishes quizzes and unlocks answers | Reads/writes quizzes and attempts; reads users. |
| Player | Attempts appear in admin overview | — | Reads quizzes; writes own attempt. |
| Database | Supplies metrics and review data | Supplies quiz and result data | — |

#### 3.3.5 API Endpoint Reference

Base path: `/api`. Auth is required except for health, register, login, and public quiz reads.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{ status: 'ok', timestamp }`. |
| `POST` | `/api/auth/register` | Public, rate limited | Creates a `player` and returns token/user. |
| `POST` | `/api/auth/login` | Public, rate limited | Authenticates and returns token/user. |
| `GET` | `/api/auth/me` | Auth | Returns the current DB user without password. |
| `GET` | `/api/quizzes` | Optional auth | Published quizzes; `scope=all` for admins. |
| `GET` | `/api/quizzes/:id` | Optional auth | One published quiz, or any quiz for admin. |
| `POST` | `/api/quizzes` | Admin | Creates a quiz. |
| `PATCH` | `/api/quizzes/:id` | Admin | Updates quiz metadata/questions/state. |
| `POST` | `/api/quizzes/:id/answer-key/unlock` | Admin | Unlocks answers with the quiz secret. |
| `POST` | `/api/quizzes/:id/answer-key/lock` | Admin | Locks answers again. |
| `DELETE` | `/api/quizzes/:id` | Admin | Deletes quiz and its attempts. |
| `POST` | `/api/attempts/:quizId/submit` | Auth, player/admin | Scores and stores one attempt. |
| `GET` | `/api/attempts/me/history` | Auth | Current user's attempt history. |
| `GET` | `/api/attempts/admin/overview` | Admin | Latest 50 attempts and totals. |
| `GET` | `/api/attempts/admin/leaderboard` | Admin | Ranked attempts with winner/best flags. |
| `GET` | `/api/attempts/:id/review` | Owner or admin | Gated detailed review; `no-store` response. |
| `DELETE` | `/api/attempts/user/:userId` | Admin | Deletes all attempts for a user; no UI caller. |
| `DELETE` | `/api/attempts/quiz/:quizId` | Admin | Deletes all attempts for a quiz; no UI caller. |
| `DELETE` | `/api/attempts/:id` | Admin | Deletes one attempt. |

Unknown routes return 404. Validation/Cast errors return 400, duplicate keys 409, oversized bodies 413, and unauthorised/forbidden requests 401/403.

#### 3.3.6 API Contracts and Validation

| Endpoint | Request body / parameters | Success response |
| --- | --- | --- |
| `POST /api/auth/register` | `{name, email, password}` | `201 {token, user:{id, name, email, role}}` |
| `POST /api/auth/login` | `{email, password}` | `200 {token, user:{id, name, email, role}}` |
| `GET /api/auth/me` | Bearer token | `200 {user}` without the password |
| `GET /api/quizzes?scope=all` | Bearer token optional | `200 {quizzes:[...]}`; admin-only `scope=all` includes drafts |
| `POST /api/quizzes` | Quiz metadata, questions, `answerKeySecret` | `201 {quiz}` in admin-safe form |
| `PATCH /api/quizzes/:id` | Partial quiz fields; optional `answerKeySecret` | `200 {quiz}`; secret/question changes re-lock answers |
| `POST /api/attempts/:quizId/submit` | `{answers:[{questionId, selectedOptionId or null}], timeTakenSeconds}` | `201 {attempt:{id, score, maxScore, percentage, correctCount, wrongCount, skippedCount, totalQuestions, attemptedCount, accuracy, marksFromCorrect, negativeMarksLost, timeTakenSeconds, submittedAt}}` |
| `GET /api/attempts/me/history` | Bearer token | `200 {attempts:[...]}` with quiz unlock state and snapshot-derived totals |
| `GET /api/attempts/admin/overview` | Bearer token, admin | `200 {metrics:{totalAttempts, totalQuizzes}, recentAttempts:[...latest 50...]}` |
| `GET /api/attempts/admin/leaderboard` | Bearer token, admin | `200 {attempts:[...]}` with rank, winner, and best-player metadata |
| `GET /api/attempts/:id/review` | Bearer token, owner or admin | `200 {attempt, quiz, player, viewerIsAdmin, answerKeyUnlocked, questions:[...]}` |
| `DELETE /api/attempts/:id` | Bearer token, admin | `200 {message:'Attempt deleted successfully.'}` |
| `DELETE /api/attempts/user/:userId` | Bearer token, admin | `200 {message, deletedCount}`; backend-only, no dashboard button |
| `DELETE /api/attempts/quiz/:quizId` | Bearer token, admin | `200 {message, deletedCount}`; backend-only, no dashboard button |

Validation and response rules verified in source:

- Quiz secret: trimmed, at least 12 characters, at most 72 UTF-8 bytes. A blank secret on edit keeps the existing hash.
- Question: non-empty text, exactly four non-empty options, exactly one correct option, points `>= 1`, negative points `>= 0` and `<= points`.
- Image: blank, an `http(s)` URL up to 2048 characters, or a base64 data URL for PNG/JPG/GIF/WebP up to 4.5 million characters.
- Submit: rejects unknown questions, duplicate question ids, and options that do not belong to the question. A second attempt returns `403`; a duplicate-key race also returns `403`.
- Review: returns `403` for a non-owner/non-admin, `404` when the attempt or quiz cannot be resolved, and omits correct answers/explanations while the key is locked.
- Error handler: validation/cast errors `400`, missing/invalid token `401`, forbidden `403`, missing resources `404`, duplicate slug/email `409`, oversized JSON `413`, rate limit `429`, and default `500`.

---

## 4. ER Diagram

### 4.1 Concept of ER Diagram

An ER diagram models entities, attributes, keys, and relationships. Prashnora uses a hybrid model:

- `User`, `Quiz`, and `Attempt` are MongoDB collections.
- Questions and options are embedded in `Quiz`.
- Answers and snapshot questions are embedded in `Attempt`.

Embedded documents are used because they are always read with their parent and do not need standalone queries.

### 4.2 ER Model Components

#### 4.2.1 Entities

| Entity | Collection / path | Description |
| --- | --- | --- |
| User | `users` | Account with credentials and role. |
| Quiz | `quizzes` | Quiz metadata and embedded questions. |
| Attempt | `attempts` | Submitted attempt with answers and snapshot. |
| Question | `quizzes.questions` | Embedded MCQ question. |
| Option | `quizzes.questions.options` | Embedded answer choice. |
| Answer | `attempts.answers` | Evaluated response. |
| SnapshotQuestion | `attempts.questions` | Immutable question copy at submission. |

#### 4.2.2 Keys

| Collection | PK | FK | Unique |
| --- | --- | --- | --- |
| `users` | `_id` | — | `email` |
| `quizzes` | `_id` | `createdBy → users._id` | `slug` |
| `attempts` | `_id` | `user → users._id`, `quiz → quizzes._id` | `(user, quiz)` |

#### 4.2.3 Relationships

| Relationship | Cardinality | Description |
| --- | --- | --- |
| User creates Quiz | 1:N | One admin creates many quizzes. |
| User submits Attempt | 1:N | One user has many attempts across quizzes. |
| Quiz receives Attempt | 1:N | One quiz has many attempts from different users. |
| User–Quiz pair | 0..1 | A user can attempt a quiz at most once. |
| Quiz contains Question | 1:N | Embedded question array. |
| Question contains Option | 1:4 | Exactly four embedded options. |
| Attempt contains Answer | 1:N | Embedded evaluated answers. |
| Attempt contains SnapshotQuestion | 1:N | Embedded immutable question copies. |

#### 4.2.4 Mermaid ER Diagram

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

#### 4.2.5 Embedded Document Detail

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
    SNAPSHOT_OPTION {
        ObjectId _id
        string text
    }
```

#### 4.2.6 Indexes

| Collection | Index | Purpose |
| --- | --- | --- |
| `users` | `email` unique | Login lookup and duplicate prevention. |
| `quizzes` | `slug` unique | Stable unique slug. |
| `quizzes` | `{isPublished, createdAt}` | Published listing. |
| `quizzes` | `{createdBy}` | Admin-owned quizzes. |
| `attempts` | `{user, quiz}` unique | One attempt per pair. |
| `attempts` | `{user, submittedAt}` | Player history. |
| `attempts` | `{quiz}` | Quiz attempt lookup. |
| `attempts` | `{submittedAt}` | Recent attempts. |

---

## 5. Data Flow Diagram (DFD)

### 5.1 Zero Level DFD

```mermaid
flowchart LR
    VISITOR[Visitor] --> SYS[Prashnora System]
    ADMIN[Admin] --> SYS
    PLAYER[Player] --> SYS
    SYS --> VISITOR[Landing and auth responses]
    SYS --> ADMIN[Overview, quizzes, reviews, leaderboard]
    SYS --> PLAYER[Quizzes, results, scorecards, gated review]
    SYS <--> DB[(MongoDB: users, quizzes, attempts)]
```

#### 5.1.1 External Entities

| Entity | Sends | Receives |
| --- | --- | --- |
| Visitor | Registration/login credentials | JWT, landing content, auth errors. |
| Admin | Quiz data, publish commands, secrets, filters | Dashboard metrics, attempt lists, review data, leaderboard. |
| Player | Credentials, answers, submit commands | Questions, result, scorecard, history, gated review. |
| MongoDB | Stored records | Read/write requests. |

#### 5.1.2 Major Data Flows

| Flow | Data |
| --- | --- |
| Credentials → System | Email and password. |
| System → User | JWT and safe user object. |
| Quiz definition → System | Metadata, questions, options, marks, secret. |
| Published quiz → Player | Quiz questions without correct flags or explanations. |
| Answers → System | Selected option IDs and elapsed seconds. |
| Result → Player | Score, percentage, counts, accuracy, time. |
| Attempt → Database | Snapshot, answers, score, and metadata. |
| Unlock command → System | Plaintext answer-key secret. |
| Review → Player | Correct option/explanation only when unlocked. |

### 5.2 One Level DFD

#### 5.2.1 Admin DFD

```mermaid
flowchart LR
    A[Admin] --> A1[Authenticate]
    A1 --> A2[Dashboard Overview]
    A2 --> A3[Filter Attempts]
    A3 --> A4[Manage Quiz State]
    A4 --> A5[Manage Answer Key]
    A5 --> A6[Review / Leaderboard]
    D1[(users)] <--> A1
    D2[(quizzes)] <--> A4
    D2 <--> A5
    D3[(attempts)] <--> A2
    D3 <--> A3
    D3 <--> A6
```

#### 5.2.2 Quiz Management DFD (Admin Capability)

```mermaid
flowchart LR
    A[Admin] --> Q1[Open Editor]
    Q1 --> Q2[Enter Metadata]
    Q2 --> Q3[Build Questions]
    Q3 --> Q4[Configure Marks + Secret]
    Q4 --> Q5[Save / Publish]
    D2[(quizzes)] <--> Q5
    D2 --> Q1
```

#### 5.2.3 Player DFD

```mermaid
flowchart LR
    P[Player] --> P1[Browse Quizzes]
    P1 --> P2[Start Attempt]
    P2 --> P3[Answer / Mark / Navigate]
    P3 --> P4[Submit / Timeout]
    P4 --> P5[Evaluate and Store]
    P5 --> P6[Result / Scorecard / Review]
    D1[(quizzes)] <--> P1
    D1 <--> P2
    D2[(attempts)] <--> P2
    D2 <--> P5
    D2 --> P6
```

#### 5.2.4 Scoring Sub-Process

```text
For each submitted answer:
  Find the corresponding question in the published quiz fetched at submit time.
  If selectedOptionId equals correctOptionId:
      pointsAwarded = question.points
      correctCount += 1
  Else if selectedOptionId is present and wrong:
      pointsAwarded = -question.negativePoints
      wrongCount += 1
  Else:
      pointsAwarded = 0
      skippedCount += 1

  maxScore += question.points
  score += pointsAwarded

percentage = maxScore === 0 ? 0 : round(score / maxScore * 100, 2)
```

There is no zero clamp. A quiz with heavy negative marking can produce a negative score and percentage.

#### 5.2.5 Exception Flows

| Exception | Handling |
| --- | --- |
| Duplicate attempt | 403 with duplicate-attempt message. |
| Invalid option | Validation error; attempt not stored. |
| Missing token | 401 and frontend session clear. |
| Wrong role | 403. |
| Locked answer key | Review data hides correct answers. |
| Image load failure | Frontend fallback UI. |

---

## 6. Data Dictionary

### 6.1 Table Names and Purpose

#### 6.1.1 Implemented Collections

| Collection | Records | Sensitivity | Written by | Read by |
| --- | --- | --- | --- | --- |
| `users` | Accounts, hashed passwords, role | High | Registration, bootstrap | Auth, overview, review. |
| `quizzes` | Quiz metadata, questions, hashed secret | High | Quiz editor/admin routes | Public quiz routes, dashboard, review. |
| `attempts` | Scores, answers, snapshots, timing | Medium | Submit flow, admin deletes | Player history, scorecard, review, admin overview, leaderboard. |

Only these three MongoDB collections are implemented.

#### 6.1.2 Unimplemented Academic Names

The academic table names from the original index are not implemented and are deliberately omitted. The only runtime collections are `users`, `quizzes`, and `attempts`. Any institution-specific tables must be added as a future phase before they are documented.

### 6.2 Implemented Table Structures

#### 6.2.1 `users`

| Field | Type | Required | Default | Key | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `_id` | ObjectId | Auto | Generated | PK | Unique user id. |
| `name` | String | Yes | — | — | Trimmed. |
| `email` | String | Yes | — | UNIQUE | Lowercase, trimmed, route-validated. |
| `password` | String | Yes | — | — | 6–72 bytes at route level; bcrypt cost 10 pre-save. |
| `role` | String enum | No | `player` | — | `admin` or `player`. |
| `createdAt` | Date | Auto | Now | — | Timestamp. |
| `updatedAt` | Date | Auto | Now | — | Timestamp. |

#### 6.2.2 `quizzes`

| Field | Type | Required | Default | Key | Validation / notes |
| --- | --- | --- | --- | --- | --- |
| `_id` | ObjectId | Auto | Generated | PK | Unique quiz id. |
| `title` | String | Yes | — | — | Trimmed. |
| `slug` | String | Yes | — | UNIQUE | Lowercase, trimmed. |
| `description` | String | Yes | — | — | Required. |
| `category` | String | Yes | — | — | Required. |
| `difficulty` | String enum | No | `Beginner` | — | Beginner/Intermediate/Advanced. |
| `durationInMinutes` | Number | Yes | — | — | Minimum 1. |
| `isPublished` | Boolean | No | `false` | — | Player visibility. |
| `isAnswerKeyUnlocked` | Boolean | No | `false` | — | Answer visibility. |
| `answerKeySecretHash` | String | No | — | — | `select: false`; bcrypt cost 12. |
| `answerKeyUnlockedAt` | Date/null | No | `null` | — | Last unlock time. |
| `createdBy` | ObjectId | Yes | — | FK | Ref `User`. |
| `questions` | Array | Yes | — | — | At least one embedded question. |
| `createdAt` | Date | Auto | Now | — | Timestamp. |
| `updatedAt` | Date | Auto | Now | — | Timestamp. |

**Embedded Option**

| Field | Type | Required | Default | Validation |
| --- | --- | --- | --- | --- |
| `_id` | ObjectId | Auto | Generated | — |
| `text` | String | Yes | — | Trimmed, non-empty. |
| `isCorrect` | Boolean | No | `false` | Exactly one true per question. |

**Embedded Question**

| Field | Type | Required | Default | Validation |
| --- | --- | --- | --- | --- |
| `_id` | ObjectId | Auto | Generated | — |
| `questionText` | String | Yes | — | Trimmed. |
| `imageUrl` | String | No | `''` | Blank, HTTP(S) URL, or base64 image. |
| `options` | Array[Option] | Yes | — | Exactly four. |
| `explanation` | String | No | `''` | Gated in player responses. |
| `points` | Number | No | `1` | Minimum 1. |
| `negativePoints` | Number | No | `0` | 0 to `points`. |

#### 6.2.3 `attempts`

| Field | Type | Required | Default | Key | Notes |
| --- | --- | --- | --- | --- | --- |
| `_id` | ObjectId | Auto | Generated | PK | Unique attempt id. |
| `user` | ObjectId | Yes | — | FK | Submitting user. |
| `quiz` | ObjectId | Yes | — | FK | Attempted quiz. |
| `quizTitle` | String | No | `''` | — | Denormalized fallback. |
| `quizCategory` | String | No | `''` | — | Denormalized fallback. |
| `quizDifficulty` | String | No | `''` | — | Denormalized fallback. |
| `questions` | Array | No | `[]` | — | Snapshot questions. |
| `answers` | Array | No | `[]` | — | Evaluated answers. |
| `score` | Number | Yes | — | — | Raw sum; can be negative. |
| `maxScore` | Number | Yes | — | — | Sum of question points. |
| `percentage` | Number | Yes | — | — | Score percentage; can be negative. |
| `correctCount` | Number | No | `0` | — | Correct count. |
| `wrongCount` | Number | No | `0` | — | Wrong count. |
| `skippedCount` | Number | No | `0` | — | Skipped count. |
| `timeTakenSeconds` | Number | No | `0` | — | Clamped client-reported seconds. |
| `submittedAt` | Date | No | Now | — | Submission time. |
| `createdAt` | Date | Auto | Now | — | Timestamp. |
| `updatedAt` | Date | Auto | Now | — | Timestamp. |

**Embedded Answer**

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `questionId` | ObjectId | Yes | Question answered. |
| `selectedOptionId` | ObjectId | Yes | Option chosen. |
| `isCorrect` | Boolean | Yes | Evaluation result. |
| `pointsAwarded` | Number | Yes | Positive or negative marks. |

Only answered questions are stored in `answers`. Skipped questions are counted in `skippedCount` and represented in the frozen `questions` snapshot, but no answer row is created for them.

**Embedded SnapshotQuestion**

| Field | Type | Required | Default | Notes |
| --- | --- | --- | --- | --- |
| `questionId` | ObjectId | Yes | — | Original question id. |
| `questionText` | String | Yes | — | Frozen text. |
| `imageUrl` | String | No | `''` | Frozen image reference. |
| `options` | Array | No | `[]` | Frozen `_id`/`text` pairs. |
| `correctOptionId` | ObjectId | Yes | — | Frozen correct answer. |
| `explanation` | String | No | `''` | Frozen explanation. |
| `points` | Number | Yes | — | Frozen positive marks. |
| `negativePoints` | Number | No | `0` | Frozen negative marks. |

#### 6.2.4 Constraints Summary

| Rule | Enforced by |
| --- | --- |
| Unique email | Mongoose unique index. |
| Password minimum length | Mongoose validator + route validation. |
| Unique slug | Mongoose unique index. |
| At least one question | Quiz validator. |
| Exactly four options | Quiz validator. |
| Exactly one correct option | Quiz validator. |
| Negative ≤ points | Question validator. |
| One attempt per user/quiz | Unique compound index and backend pre-check. |
| Secret hashed | Password uses pre-save hook; secret is hashed in quiz routes. |
| Secret hidden | `answerKeySecretHash` uses `select: false`. |

---

## 7. Design

### 7.1 Screenshots

No screenshot image files are currently included in the repository. The inventory below is the recommended full coverage for an automated Selenium capture; it is a plan, not evidence. Theme variants and responsive layouts are design checks and are not counted as separate screenshot entries.

#### 7.1.1 Recommended Screenshot Inventory

| ID | Section | Screen / state | Suggested file | What to capture |
| --- | --- | --- | --- | --- |
| SS-01 | Public | Home / landing | `01_home.png` | Brand, hero, role-aware CTA, feature cards, published-quiz count. |
| SS-02 | Public | Registration | `02_register.png` | Registration form and masked password field. |
| SS-03 | Public | Login | `03_login.png` | Login form and masked password field. |
| SS-04 | Admin | Admin dashboard | `04_admin_dashboard.png` | Metrics, quiz library, recent attempts, control panel. |
| SS-05 | Admin | Quiz create | `05_quiz_create.png` | Create form, question builder, image and secret fields. |
| SS-06 | Admin | Quiz edit | `06_quiz_edit.png` | Edit form with existing quiz data and secret status. |
| SS-07 | Admin | Admin attempt review | `07_admin_attempt_review.png` | Admin-only review with player identity and answer details. |
| SS-08 | Admin | Admin leaderboard | `08_leaderboard.png` | Podium, filters, full ranking table. |
| SS-09 | Admin | Leaderboard scorecard with answers | `09_admin_leaderboard_scorecard.png` | Full scorecard modal with per-question answers and explanations. |
| SS-10 | Admin | Delete attempt confirmation | `10_delete_attempt_confirmation.png` | Native confirmation for deleting one attempt. |
| SS-11 | Admin | Lock answers confirmation | `11_lock_answers_confirmation.png` | Native confirmation for locking an unlocked answer key. |
| SS-12 | Admin | Delete quiz confirmation | `12_delete_quiz_confirmation.png` | Native confirmation warning that quiz attempts are deleted too. |
| SS-13 | Player | Explore quizzes | `13_explore.png` | Published catalog, filters, attempted badges. |
| SS-14 | Player | Player dashboard | `14_player_dashboard.png` | Recommended quiz, available quizzes, attempt history. |
| SS-15 | Player | Quiz attempt | `15_quiz_attempt.png` | Timer, progress, palette, question, options, controls. |
| SS-16 | Player | Quiz submission confirmation | `16_quiz_submission.png` | Submission modal with answered/remaining counts. |
| SS-17 | Player | Attempt scorecard | `17_scorecard.png` | Complete scorecard modal with marks, counts, timing, distribution. |
| SS-18 | Player | Player profile | `18_player_profile.png` | Profile hero, statistics, achievements, history. |
| SS-19 | Player | Player answer review | `19_answer_review.png` | Unlocked answers, correct-answer badges, explanations. |
| SS-20 | Player | Quiz already attempted | `20_already_attempted.png` | Already-attempted panel with scorecard/answer action and return link. |

The registry total is 21 entries: 20 screenshot entries plus one `NOT IMPLEMENTED` quiz-details entry. The application has no separate quiz-details route; `/quiz/:id` is the attempt/play page, and the already-attempted state is captured in `20_already_attempted.png`.

#### 7.1.2 Capture Checklist

1. Start MongoDB, backend, and frontend before the run.
2. Use dedicated test accounts and test quizzes only.
3. Capture admin screens while logged in as the admin, and player screens as a single documented demo player.
4. Use a desktop viewport; do not cap full-page height. Capture pages from the top with CDP full-page mode.
5. Capture scorecard modals as complete modal elements, not as page composites that cut off internally scrolled answers.
6. Capture native confirmation dialogs from the browser content area only; do not include the address bar, taskbar, extensions, or DevTools.
7. Mask passwords, answer-key secrets, and any other credentials before capture. Never put real secrets in a screenshot or log.
8. Store files under `docs/screenshots/` (or the documented automation output folder) using the exact names above.
9. Run a verification pass that checks each PNG for dimensions, capture mode, and real status (`CAPTURED`, `NOT IMPLEMENTED`, `BLOCKED`, `FAILED`, `NOT YET CAPTURED`).

#### 7.1.3 Wireframe — Admin Dashboard

```text
+--------------------------------------------------------------+
| Navbar: Logo | Home | Explore | Dashboard | Leaderboard      |
+------------------+-------------------------------------------+
| Sidebar          | Stat cards                                |
| - Overview       +-------------------------------------------+
| - Explore        | Quiz Library (wide) | Recent Attempts     |
| - Profile        | - Search            | - Filters           |
|                  | - Quiz cards        | - Scrollable list   |
|                  |                     +---------------------+
|                  |                     | Admin Control Panel |
+------------------+-------------------------------------------+
```

#### 7.1.4 Wireframe — Admin Attempt Row

```text
+--------------------------------------------------------------+
| Java Basics Quiz                       [ View Answers ]       |
| ragh                                   [ Delete ]            |
| [0%] [✓ 0] [✕ 0] [Skipped 15]                                |
| 19 Nov 2026                                                   |
+--------------------------------------------------------------+
```

When the quiz answer key is locked, View Answers is not rendered.

#### 7.1.5 Wireframe — Quiz Player

```text
+--------------------------------------------------------------+
| Candidate | Quiz | Timer | Palette toggle                    |
| NOW ANSWERING        Question 8 of 15        53% complete     |
| Progress track [################--------------]               |
+-------------------+------------------------------------------+
| Palette           | Question text + optional image           |
| 1 2 3 ... 15      | Options A-D                              |
| Legend            | [Clear] [Save & Next] [Mark] [Submit]    |
+-------------------+------------------------------------------+
```

#### 7.1.6 Wireframe — Scorecard

```text
+--------------------------------------------------------------+
|                              [X]                             |
|                       Grade badge                            |
|                    Score ring: 8 / 30                        |
|                    26.67%                                    |
| Correct | Wrong | Skipped | Accuracy | Time taken            |
| Marks from correct | Negative marks lost                     |
+--------------------------------------------------------------+
```

---

## 8. Testing

### 8.1 Testing Strategy

The repository contains no automated test suite, no test script, no CI configuration, and no bundled test logs. The items below are source-supported expectations and manual verification checklists, not recorded results.

#### 8.1.1 Levels

| Level | Current status | Recommended tool |
| --- | --- | --- |
| Unit | Not configured | Jest or Vitest for helpers/validators. |
| Integration | No scripts in repository | Supertest + Jest. |
| System | Manual checklist only | Manual browser/API verification. |
| Regression | Manual checklist only | Playwright or Cypress later. |
| Performance | No measurements recorded | Lighthouse/Artillery later. |
| Security | Checklist only | OWASP ZAP/dependency audit later. |

#### 8.1.2 Suggested Unit Targets

- `gradeLabel`, `gradeRemark`, `gradeClass`, `distributionShare`, `formatDuration`.
- `filterQuizzes`, `filterAttempts`, `filterRecentAttempts`.
- `getTotalMarks`, `hasNegativeMarking`.
- Quiz/question validators and attempt scoring helpers.
- JWT `generateToken` and middleware verification paths.

#### 8.1.3 Suggested Integration Targets

- Register → login → protected route.
- Create quiz → publish → player fetch sanitization.
- Wrong and correct answer-key unlock.
- Submit → history → review → delete.
- Duplicate attempt rejection.
- Admin overview and leaderboard.

#### 8.1.4 Verification Commands

```bash
npm --prefix frontend run build
node --check backend/src/app.js
npm --prefix backend start
```

No pass/fail result is claimed here.

### 8.2 Test Cases

Status legend:

- **Implemented** — behaviour exists in source.
- **Manual checklist** — should be checked manually; no recorded result.
- **Not automated** — no automated test currently exists.

Execution evidence: no automated test run, screenshot pass, or manual test log is bundled in the repository. Therefore the **Actual Result** and **Pass/Fail** columns record the current evidence state (`Not run` / `N/A`) rather than claiming execution.

#### 8.2.1 Authentication

| ID | Scenario | Expected | Status | Actual Result | Pass/Fail |
| --- | --- | --- | --- | --- | --- |
| TC-A01 | Register valid user | `player` created | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-A02 | Register duplicate email | 409 duplicate error | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-A03 | Register short password | Validation error | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-A04 | Login valid credentials | JWT returned | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-A05 | Login wrong password | 401 | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-A06 | Call protected route without token | 401 | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-A07 | Call admin route as player | 403 | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-A08 | Use expired token | Session cleared, login redirect | Manual checklist | Not executed; no recorded runtime evidence | Not run |
| TC-A09 | Exceed 30 auth requests in 10 minutes | 429 | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-A10 | Password field on auth page | Masked; no visibility toggle | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-A11 | Call `/api/auth/me` with a token | Sanitized current user returned; no password | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |

#### 8.2.2 Quiz Creation

| ID | Scenario | Expected | Status | Actual Result | Pass/Fail |
| --- | --- | --- | --- | --- | --- |
| TC-Q01 | Create valid quiz | Quiz saved | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-Q02 | Create quiz as player | 403 | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-Q03 | Empty title | Validation error | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-Q04 | Duplicate slug | 409 | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-Q05 | Zero questions | Validation error | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-Q06 | Not exactly four options | Validation error | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-Q07 | Zero or multiple correct options | Validation error | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-Q08 | Negative points greater than points | Validation error | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-Q09 | Duration below 1 | Validation error | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-Q10 | Edit quiz | Updated quiz returned | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-Q11 | Publish/unpublish | `isPublished` toggles | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-Q12 | Delete quiz | Quiz and its attempts deleted | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-Q13 | Add valid image URL | Image stored | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-Q14 | Upload allowed base64 image | Image stored | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-Q15 | Upload oversized image | Rejected | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |

#### 8.2.3 Answer-Key Gating

| ID | Scenario | Expected | Status | Actual Result | Pass/Fail |
| --- | --- | --- | --- | --- | --- |
| TC-K01 | Inspect player quiz response | No correct flags or explanations | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-K02 | Unlock with wrong secret | Key remains locked | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-K03 | Unlock with correct secret | Unlock flag set | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-K04 | Lock answers | Unlock flag cleared | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-K05 | Unlock quiz without stored secret | Setup error | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-K06 | Secret under 12 chars | Validation error | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-K07 | Secret over 72 UTF-8 bytes | Validation error | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-K08 | Edit with blank secret | Existing secret retained | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-K09 | Submit a questions array on edit | Answer key re-locked | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-K10 | Player opens review while locked | Correct answers hidden | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-K11 | Player opens review after unlock | Correct answers and explanations shown | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-K12 | Admin opens review while locked | Access allowed; correct fields hidden | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |

#### 8.2.4 Attempts and Scoring

| ID | Scenario | Expected | Status | Actual Result | Pass/Fail |
| --- | --- | --- | --- | --- | --- |
| TC-T01 | Submit valid answers | Attempt stored | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T02 | Submit same quiz again | 403 duplicate | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T03 | All correct | Score equals max score | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T04 | Wrong answers with negative marks | Score may become negative | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T05 | Mixed answers | Counts and marks match rules | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T06 | Skipped questions | Skipped count correct | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T07 | Invalid question id | Validation error | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T08 | Invalid option id | Validation error | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T09 | Unauthenticated submit | 401 | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T10 | Submit unpublished quiz | Not available | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T11 | Read history | Attempt visible | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T12 | Open own review | Allowed with gating | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T13 | Open another user’s review | 403 | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T14 | Timeout | Client auto-submit | Manual checklist | Not executed; no recorded runtime evidence | Not run |
| TC-T15 | Exit during active quiz | Guard/logout flush | Manual checklist | Not executed; no recorded runtime evidence | Not run |
| TC-T16 | Edit quiz after attempt | Snapshot review stable | Manual checklist | Not executed; no recorded runtime evidence | Not run |
| TC-T17 | Legacy attempt without time | Empty/fallback time display | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T18 | Review after unlock changes | Check again reloads gated data | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T19 | Reopen an already-attempted quiz | Already-attempted panel shown; retake blocked | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T20 | Open scorecard from history while locked | Scorecard shown without correct answers | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T21 | Open View Answer after admin unlock | Full per-question review with explanations | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-T22 | Open leaderboard scorecard with answers | Full admin-visible answer review | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |

#### 8.2.5 Admin Dashboard

| ID | Scenario | Expected | Status | Actual Result | Pass/Fail |
| --- | --- | --- | --- | --- | --- |
| TC-D01 | Open admin dashboard | Admin cards and panels visible | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-D02 | Filter by player name | Matching rows | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-D03 | Filter by quiz title | Matching rows | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-D04 | Filter by category/level | Matching rows | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-D05 | Filter by date | Matching rows | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-D06 | Clear filters | All rows restored | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-D07 | Search quizzes | Matching cards | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-D08 | Toggle publish | Status changes | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-D09 | Unlock/lock from quiz card | Flag changes | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-D10 | Delete attempt | Row removed | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-D11 | Open leaderboard | Ranks displayed | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-D12 | Delete attempts by user/quiz | API works; no dashboard button | Implemented API | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-D13 | Leaderboard → View Answers | Full scorecard with answers when unlocked | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-D14 | Delete/lock/delete-quiz confirmations | Native confirmation appears and cancel/confirm work | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |

#### 8.2.6 UI/UX

| ID | Scenario | Expected | Status | Actual Result | Pass/Fail |
| --- | --- | --- | --- | --- | --- |
| TC-U01 | Load app | No source-level runtime blocker | Manual checklist | Not executed; no recorded runtime evidence | Not run |
| TC-U02 | Toggle theme | Preference persists | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U03 | Quiz progress at Q8/15 | Bar and text near 53% | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U04 | Move between questions | Bar updates | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U05 | Open scorecard | Modal centered | Manual checklist | Not executed; no recorded runtime evidence | Not run |
| TC-U06 | Close scorecard | Close button works | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U07 | Admin row actions | View Answers only when unlocked; Delete below | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U08 | Long quiz title | Wraps without mid-word break | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U09 | Attempt list overflow | Scrolls inside panel | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U10 | Dashboard below 1100px | Single-column order | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U11 | Narrow attempt card | Actions share one row | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U12 | Click future palette item | Disabled until prior questions visited | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U13 | Click Submit | Confirmation modal with counts | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U14 | Hover/click question image | Full-screen preview opens | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U15 | Admin publish/unlock action | Toast appears with success/error | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U16 | Editor completion bar | Updates as basics/questions complete | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U17 | Upload wrong image type or image over 3 MB | Editor rejects with a clear validation message | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U18 | Close scorecard via X, footer, backdrop, Escape | Modal closes without submitting | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-U19 | Reopen quiz after submission | Already-attempted panel replaces the exam | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |

#### 8.2.7 Security

| ID | Scenario | Expected | Status | Actual Result | Pass/Fail |
| --- | --- | --- | --- | --- | --- |
| TC-S01 | Inspect stored password | bcrypt hash | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-S02 | Inspect stored secret | bcrypt hash or absent | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-S03 | Tampered JWT | 401 | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-S04 | Wrong-role API call | 403 | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-S05 | Check security headers | Headers present | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-S06 | CORS wrong origin | Browser blocks response; direct clients are not rejected | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-S07 | Large JSON body over 6 MB | 413 | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-S08 | XSS-like quiz text | Rendered as text | Manual checklist | Not executed; no recorded runtime evidence | Not run |
| TC-S09 | 31st login/register request in 10 minutes | 429 with `Retry-After` | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-S10 | Inspect review response headers | `Cache-Control: no-store` and gated answer fields | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-S11 | Invalid token on public quiz route | `optionalAuth` ignores it; public data still loads | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |

#### 8.2.8 Build and Environment

| ID | Check | Expected | Status | Actual Result | Pass/Fail |
| --- | --- | --- | --- | --- | --- |
| TC-B01 | `npm --prefix frontend run build` | Build command available | Not automated here | Not executed; no automated test configured | Not run |
| TC-B02 | `node --check` on backend files | Syntax command available | Not automated here | Not executed; no automated test configured | Not run |
| TC-B03 | Backend start | Listens on configured port | Manual checklist | Not executed; no recorded runtime evidence | Not run |
| TC-B04 | `GET /api/health` | `{status:'ok', timestamp}` | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-B05 | Frontend dev server | HTTP 200 | Manual checklist | Not executed; no recorded runtime evidence | Not run |
| TC-B06 | Missing `JWT_SECRET` | Startup refuses/warns | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |
| TC-B07 | MongoDB unavailable | Connection error surfaced | Implemented | Matches expected behaviour in source review; not executed at runtime | Not run |

### 8.3 Defects and Source-Level Fixes

These entries describe fixes visible in source. They are not backed by bundled screenshots or test logs.

| ID | Issue | Source-level fix | Verification status |
| --- | --- | --- | --- |
| DEF-001 | Scorecard overlay/close button visibility | Raised overlay z-index and reserved header-safe padding | Source-fixed; visual evidence not bundled |
| DEF-002 | Progress fill invisible | Made `.progress-fill` block-level and normalized track/fill CSS | Source-fixed |
| DEF-003 | Admin attempt row cramped | Rebuilt into top/stats/date sections | Source-fixed |
| DEF-004 | Admin actions inconsistent | Ghost View Answers plus red Delete, stacked top-right | Source-fixed |
| DEF-005 | Attempt list spilled below panel | Scoped scroll container with max-height and thin scrollbar | Source-fixed |
| DEF-006 | Admin Control Panel overlapped list | Right column kept in normal flow with static positioning | Source-fixed |
| DEF-007 | Quiz metadata wrapped poorly | Reduced chips and scoped compact buttons | Source-fixed |
| DEF-008 | Answer-key unlock error unclear | Explicit no-secret setup message | Source-fixed |
| DEF-009 | External question images blocked | `no-referrer` policy and error fallback | Source-fixed |
| DEF-010 | Duplicate attempts block index | Cleanup documented; unique index retained | Source-supported |

### 8.4 Verification Summary

| Item | Repository state |
| --- | --- |
| Source audit | Completed on 4 December 2026 against the current backend/frontend. |
| Automated unit tests | Not configured. |
| Automated API tests | Not configured. |
| Smoke scripts | No project smoke scripts are checked in. |
| Screenshot assets | Not included; 20-screenshot recommended inventory in section 7.1 (plus 1 not-implemented entry). |
| CI configuration | Not included. |
| Build command | Available as `npm --prefix frontend run build`. |
| Backend syntax check | `node --check` available; no bundled log. |
| Health route | Implemented. |
| Security headers | Implemented. |
| Rate limiting | Implemented in memory on login/register only. |

No pass percentages, response-time numbers, coverage numbers, or “all tests passed” claims are made in this document.

---

## 9. Project Conclusion

### 9.1 Implementation Details and Achievements

#### 9.1.1 Frontend

| Area | Implementation |
| --- | --- |
| Shell | Topbar, role-aware nav, theme toggle, toast host, router outlet. |
| Routing | 12 functional routes plus wildcard redirect, all eagerly imported, with auth/admin/exit guards. |
| State | Angular signals for quizzes, attempts, filters, auth, theme, scorecard. |
| Services | Auth, Quiz, Theme, Toast. |
| Pages | Home, auth, dashboard, explore, profile, quiz play, editor, review pages, leaderboard. |
| Shared | Brand logo, scorecard, attempt review, toast host, grading helpers. |
| Styling | Global tokens and page-scoped CSS. |

#### 9.1.2 Backend

| Area | Implementation |
| --- | --- |
| Entry | `server.js` validates env, connects MongoDB, bootstraps admin. |
| App | CORS, 6 MB JSON limit, Morgan, security headers, routes, error handlers. |
| Auth | Register, login, me; bcrypt and JWT. |
| Quizzes | CRUD, publish state, sanitized player responses, answer-key unlock/lock. |
| Attempts | Submit, history, overview, leaderboard, review, deletes. |
| Middleware | Auth, role, optional auth, rate limit, security headers, error handling. |
| Models | User, Quiz, Attempt with validators, indexes. |

#### 9.1.3 Key Algorithms

**One-attempt check**

1. Query attempt by `{user, quiz}`.
2. If found, return 403 with `attemptedAt`.
3. Otherwise evaluate and insert.
4. A duplicate-key race returns 403 without `attemptedAt` because the unique index wins.

**Answer-key unlock**

1. Admin sends plaintext secret.
2. Backend loads quiz with `+answerKeySecretHash`.
3. bcrypt compares plaintext with hash.
4. On success, set unlock flag and timestamp.

**Snapshot creation**

1. Copy question content at submission time.
2. Store snapshot array in attempt.
3. Review prefers snapshot content; legacy attempts fall back to live quiz.

**Progress percentage**

```ts
progressPercent = total === 0
  ? 0
  : Math.round(((currentIndex + 1) / total) * 100);
```

**Scoring**

1. Iterate the quiz questions, not the submitted answer array.
2. Add each question's `points` to `maxScore`.
3. Resolve the selected option and the single correct option.
4. Award `points` for correct, deduct `negativePoints` for attempted/wrong, and award `0` for skipped.
5. Sum awarded marks, count correct/wrong/skipped, and round percentage/accuracy to two decimals.

**Leaderboard ranking**

1. Build one row per attempt with player, quiz, percentage, score, time, and submission date.
2. Sort overall by percentage descending, score descending, time ascending, then earlier submission.
3. Group rows by quiz for per-quiz ranks.
4. Assign sequential integer ranks with no shared ranks; attempts without a time sort last within their tie group.
5. Mark the overall top player as winner and the best row per quiz as best player.

**Already-attempted gate**

1. Quiz play loads the quiz and the current player's history in parallel.
2. If a matching attempt exists, render the already-attempted panel instead of the exam.
3. Show **View Answer** only when the quiz answer key is unlocked; otherwise show **Scorecard**.
4. Opening either action uses the shared scorecard/review modal; retake and submit controls are not rendered.

#### 9.1.4 Achievements

- Core MCQ assessment lifecycle implemented.
- Two-role authentication and authorization.
- One attempt per user per quiz.
- Hashed, per-quiz answer-key release.
- Snapshot-based historical review.
- Server-side scoring with positive and negative marks.
- Admin overview, filters, and leaderboard.
- Responsive theme-aware UI.

### 9.2 Business / Academic Impact

| Stakeholder | Benefit | Evidence |
| --- | --- | --- |
| Admin | Faster quiz setup and controlled answer release | Editor and unlock/lock APIs. |
| Player | Immediate result and saved scorecard | Result screen and history. |
| Evaluator | Clear full-stack evidence | Source structure, schemas, APIs, documentation. |
| Maintainer | Modular codebase | Separated routes, services, pages, shared components. |

These are design-level benefits. No measured institutional or business outcomes are claimed.

### 9.3 Challenges Overcome

| # | Challenge | Solution |
| --- | --- | --- |
| 1 | Role separation | Frontend guards plus backend middleware. |
| 2 | Duplicate attempts | Unique compound index and pre-check. |
| 3 | Answer secrecy | Hashed secret and explicit unlock. |
| 4 | Historical review | Snapshot questions in attempts. |
| 5 | Negative marking | Server-side scoring without zero clamp. |
| 6 | Image handling | URL/base64 validation and no-referrer. |
| 7 | Timer and auto-submit | Countdown, guard flush, backend clamp. |
| 8 | Progress bar | Computed percent bound to bar width. |
| 9 | Scorecard overlay | Z-index and layout corrections. |
| 10 | Attempt list overflow | Scoped scroll container. |
| 11 | Legacy session cleanup | Pre-rebrand storage keys removed; users sign in again after update. |

### 9.4 Future Scope

| Phase | Enhancement |
| --- | --- |
| Short term | Add automated unit/integration tests, move verification scripts into repo, add CI, add runtime API config, add pagination. |
| Medium term | Question bank, shuffling, more question types, password reset, refresh tokens, CSV/PDF export, better charts. |
| Long term | Multi-institution model, notifications, proctoring, mobile app, LMS integration, AI-assisted authoring. |

### 9.5 Final Recommendations

#### Deployment Checklist

- [ ] Set strong `JWT_SECRET`.
- [ ] Configure production `MONGODB_URI`.
- [ ] Set `CLIENT_URL` to deployed frontend origin.
- [ ] Bootstrap admin with a strong password.
- [ ] Use HTTPS.
- [ ] Configure backups.
- [ ] Run production frontend build.
- [ ] Verify health endpoint.

#### Security Checklist

- [ ] Keep `.env` out of version control.
- [ ] Rotate JWT secret and admin password periodically.
- [ ] Move rate limiting to Redis for multi-instance deployment.
- [ ] Add refresh-token rotation.
- [ ] Add email verification and password reset.
- [ ] Keep dependencies updated.

#### Scalability Checklist

- [ ] Add indexes for new query patterns.
- [ ] Add pagination to list endpoints.
- [ ] Move base64 images to object storage.
- [ ] Cache published quizzes.
- [ ] Use a process manager or container orchestration.

#### UX Checklist

- [ ] Capture the recommended 20-screenshot inventory and the single not-implemented quiz-details entry.
- [ ] Test on real mobile devices.
- [ ] Keep progress text and bar synchronized.
- [ ] Keep scorecard centered.
- [ ] Keep answer-key gating visible and consistent.
- [ ] Ensure attempt list scrolls inside its panel.

#### Development Checklist

- [ ] Add automated tests.
- [ ] Add ESLint/Prettier.
- [ ] Add OpenAPI documentation.
- [ ] Add changelog and contributor guide.
- [ ] Update this document with every release.

---

## 10. References

### 10.1 Websites

| Resource | URL | Use |
| --- | --- | --- |
| Node.js | https://nodejs.org/docs/ | Runtime APIs. |
| Express | https://expressjs.com/ | Routing and middleware. |
| MongoDB | https://www.mongodb.com/docs/ | Collections and indexes. |
| Mongoose | https://mongoosejs.com/docs/ | Schemas and validation. |
| Angular | https://angular.dev/ | Components, signals, router, guards. |
| TypeScript | https://www.typescriptlang.org/docs/ | Type system. |
| RxJS | https://rxjs.dev/ | Observable streams. |
| JWT | https://jwt.io/introduction | Token structure. |
| OWASP Top 10 | https://owasp.org/www-project-top-ten/ | Security checklist. |
| MDN Web Docs | https://developer.mozilla.org/ | Web platform references. |

### 10.2 Tools and Resources

| Tool | Use |
| --- | --- |
| Visual Studio Code | Source editing. |
| Angular CLI | Serve and build frontend. |
| Nodemon | Backend auto-reload. |
| MongoDB Compass | Data inspection. |
| Git / GitHub | Version control. |
| Postman | Manual API exploration. |
| Mermaid | Diagrams embedded in Markdown. |
| Chrome DevTools | Layout, console, and viewport checks. |
| Lighthouse | Future performance auditing. |

### 10.3 AI Tools

AI tools assisted with documentation drafting, source review, and debugging suggestions. Suggestions were checked against repository source where possible. This revised document makes no coverage, performance, or test-pass claims. Conceptual index-only structures are explicitly marked as not implemented.

### 10.4 Project Work Declaration

| Field | Value |
| --- | --- |
| Project title | Prashnora — Full-Stack Quiz and Assessment Platform |
| Document title | Detailed Project Documentation |
| Prepared by | `[Candidate Name]` |
| Enrollment / Roll number | `[Enrollment Number]` |
| Class / Semester | `[Class and Semester]` |
| Guide | `[Guide Name]` |
| Institution | `[College Name]` |
| Submission date | 25 November 2026 |

#### Declaration

I declare that this project and documentation were prepared for academic evaluation. The implementation uses Angular, Node.js, Express, and MongoDB. The architecture, APIs, schemas, workflows, diagrams, and documentation presented here reflect the actual repository source.

I confirm that:

1. The runtime roles documented are only `admin` and `player`.
2. No unimplemented feature is presented as implemented.
3. Index-only academic structures are clearly marked as conceptual.
4. No automated test results, coverage percentages, or performance measurements are claimed.
5. External libraries and tools are acknowledged.
6. No real credentials or secrets are included.
7. The work is original and prepared for educational purposes.

| Role | Signature | Date |
| --- | --- | --- |
| Candidate | ____________________________ | ____________________________ |
| Guide | ____________________________ | ____________________________ |

---

**End of detailed documentation**
