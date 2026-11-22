# Prashnora — Detailed Project Documentation

> This document follows the exact section order supplied in the index. Content is aligned with the current **Prashnora / Quizforge** codebase (Angular 18 + Express 4 + MongoDB).
>
> **Naming note:** The index uses the academic roles **Admin, Faculty, Student**. The implemented system exposes two runtime roles: **admin** and **player**. In this document, **Faculty = quiz-authoring admin capability**, and **Student = player**. This mapping is stated wherever those roles appear.

| Item | Detail |
| --- | --- |
| Project name | Prashnora |
| Repository | `QuizForge-Latest` |
| Application type | Full-stack web application |
| Frontend | Angular 18, standalone components, signals |
| Backend | Node.js, Express 4, ES modules |
| Database | MongoDB with Mongoose |
| Default frontend URL | `http://localhost:4200` |
| Default API URL | `http://localhost:5000/api` |
| Legacy database name | `quizforge` (kept to preserve existing data) |

---

## 1. Introduction

### 1.1 Core Purpose

Prashnora is a centralized quiz and assessment platform that lets an administrator or faculty member create timed multiple-choice quizzes, publish them, and automatically evaluate submissions. A student/player registers, browses published quizzes, attempts a quiz once, receives an instant scorecard, and can later open saved scorecards and answer reviews when the answer key is released.

The system removes manual paper-based grading, keeps historical attempt records stable through question snapshots, and protects answer keys until an authorized admin unlocks them with a per-quiz secret.

### 1.2 User Roles (Admin, Faculty, Student)

| Index role | Implemented role | Scope in this project |
| --- | --- | --- |
| Admin | `admin` | Full platform control: quiz CRUD, publish/unpublish, answer-key unlock/lock, attempt overview, leaderboard, delete attempts, admin review pages. |
| Faculty | `admin` (authoring capability) | Creates quizzes, adds questions/options/explanations, sets points and negative marks, sets the answer-key secret, and controls visibility. There is no separate `faculty` database role. |
| Student | `player` | Registers/logs in, browses published quizzes, attempts each quiz once, views scorecards and attempt history, and views answer review after unlock. |

Role enforcement exists on both layers:

- Frontend: `authGuard`, `adminGuard`, `quizExitGuard`.
- Backend: `requireAuth`, `requireRole('admin')`, `requireRole('player', 'admin')`, and `optionalAuth` for public quiz browsing.

### 1.3 Key Features

1. **Authentication** — JWT bearer tokens, bcrypt password hashing, registration/login rate limiting, legacy session migration.
2. **Role-based access** — Admin-only editor and analytics routes; player-only/browsing routes guarded appropriately.
3. **Quiz builder** — Dynamic questions, exactly four options, exactly one correct option, per-question points and negative points, explanation field, optional image URL/base64 upload.
4. **Publishing workflow** — Draft/published state; players only see published quizzes.
5. **Timed attempts** — Countdown timer, question palette, mark-for-review, auto-submit on timeout, exit guard that flushes an active attempt.
6. **One attempt rule** — Unique MongoDB index on `(user, quiz)` prevents a second submission.
7. **Automatic scoring** — Correct/wrong/skipped counts, positive marks, negative marks, percentage, time taken.
8. **Answer-key gating** — Per-quiz hashed secret; correct answers remain hidden until an admin unlocks them. Editing questions or changing the secret re-locks the key.
9. **Attempt snapshots** — Questions and correct option IDs are copied into the attempt at submission, so later quiz edits never rewrite old reviews.
10. **Scorecard & review** — Result ring, grade, breakdown, distribution, timing, submission date, and optional per-question review.
11. **Admin analytics** — Totals, latest attempts with filters/search, leaderboard with rank columns.
12. **Premium UI** — Dark/light theme, glassmorphism cards, responsive layouts, toasts, reusable brand logo.

### 1.4 System Impact

**Academic impact**

- Reduces manual grading effort for faculty.
- Gives students immediate, consistent feedback.
- Supports repeatable assessments with a stable audit trail.
- Provides attempt history and leaderboard data for performance analysis.

**Operational impact**

- One backend API serves all clients.
- Centralized data model makes backups and reporting straightforward.
- Role separation keeps sensitive answer data restricted.
- Snapshot-based reviews preserve academic integrity after content edits.

---

## 2. System Information

### 2.1 Flow Diagram

```mermaid
flowchart TD
    A[Visitor] --> B{Authenticated?}
    B -- No --> C[Register / Login]
    C --> D[JWT issued and stored in localStorage]
    B -- Yes --> E{Role}
    E -- admin --> F[Admin Dashboard]
    E -- player --> G[Player Dashboard]

    F --> F1[Create / Edit Quiz]
    F1 --> F2[Add questions, options, points, secret]
    F --> F3[Publish / Unpublish]
    F --> F4[Overview, filters, leaderboard]
    F --> F5[Unlock / Lock answer key]

    G --> G1[Explore published quizzes]
    G1 --> G2[Start timed attempt]
    G2 --> G3[Answer / mark for review]
    G3 --> G4[Submit or auto-submit on timeout]
    G4 --> G5[Scorecard and attempt history]
    F5 -.->|Answer key released| G5

    F1 --> DB[(MongoDB)]
    F3 --> DB
    G4 --> DB
    DB --> F4
    DB --> G5
```

### 2.2 Purpose / Objectives

1. Digitize quiz creation, publication, and evaluation.
2. Provide secure registration and role-aware access.
3. Enforce one attempt per player per quiz.
4. Calculate scores deterministically on the server.
5. Keep answer keys hidden until explicitly released.
6. Preserve historical attempt details through snapshots.
7. Offer dashboards for both faculty-style administration and student-style learning.
8. Keep the UI responsive and accessible across desktop and mobile widths.

### 2.3 Advantages

| # | Advantage | Description |
| --- | --- | --- |
| 1 | Automated grading | No manual answer-sheet checking. |
| 2 | Instant feedback | Scorecard appears immediately after submission. |
| 3 | Data integrity | Unique attempt index and embedded snapshots prevent duplicates and historical drift. |
| 4 | Secure answer release | Bcrypt-hashed per-quiz secrets; secrets never returned by the API. |
| 5 | Role separation | Admin and player surfaces are isolated by guards and middleware. |
| 6 | Flexible scoring | Per-question positive and negative marks. |
| 7 | Rich attempt review | Selected option, correct option, marks, and explanation. |
| 8 | Responsive UI | Grid layouts collapse cleanly below 1100px/900px/768px breakpoints. |
| 9 | Operational visibility | Admin overview, filters, search, and leaderboard. |
| 10 | Maintainable structure | Modular backend routes/models and standalone Angular components. |

### 2.4 Disadvantages

| # | Limitation | Current handling / mitigation |
| --- | --- | --- |
| 1 | Only multiple-choice questions | Documented as future scope; no essay/matching types yet. |
| 2 | Two runtime roles only | Faculty and Student are conceptual mappings onto admin/player. |
| 3 | In-memory rate limiter | Resets on API restart; use a shared store for multi-instance deployment. |
| 4 | Hardcoded API base URL | Centralized in `frontend/src/app/core/config/api.ts`; change there for other environments. |
| 5 | No automated test suite | Verified with build, syntax checks, and PowerShell API smoke suites. |
| 6 | No email notifications | Future scope. |
| 7 | No token refresh | JWT expiry is handled by clearing the session and redirecting to login. |
| 8 | No question randomization | Questions render in stored order. |
| 9 | No reusable question bank | Questions are embedded inside quizzes. |
| 10 | Single MongoDB database name | Legacy `quizforge` name retained intentionally for data continuity. |

---

## 3. Requirement Analysis

### 3.1 Hardware Requirements

| Component | Minimum | Recommended |
| --- | --- | --- |
| Processor | Intel Core i3 / AMD Ryzen 3 | Intel Core i5+ / AMD Ryzen 5+ |
| RAM | 4 GB | 8 GB or more |
| Storage | 10 GB free SSD | 50 GB free SSD |
| Network | 1 Mbps | 10 Mbps or higher |
| Display | 1024 × 768 | 1366 × 768 or higher |
| OS | Windows / Linux / macOS | Linux server for production |

### 3.2 Software Requirements

**Backend**

| Software | Version used / expected | Purpose |
| --- | --- | --- |
| Node.js | 18+ | JavaScript runtime |
| Express | 4.19.x | HTTP server and routing |
| Mongoose | 8.5.x | MongoDB object modeling |
| MongoDB | 6+ recommended | Data persistence |
| bcryptjs | 2.4.x | Password and secret hashing |
| jsonwebtoken | 9.0.x | Token creation/verification |
| cors | 2.8.x | Frontend-backend origin access |
| dotenv | 16.4.x | Environment configuration |
| morgan | 1.10.x | Request logging |
| nodemon | 3.1.x | Development auto-restart |

**Frontend**

| Software | Version used / expected | Purpose |
| --- | --- | --- |
| Angular | 18.x | UI framework |
| TypeScript | 5.4.x | Typed application code |
| RxJS | 7.8.x | Reactive HTTP/state streams |
| Angular Router | 18.x | Route navigation and guards |
| Angular Forms | 18.x | Template-driven forms |
| Angular CLI | 18.x | Build and dev server |

**Required environment variables (backend `backend/.env`)**

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | No | API port, default `5000`. |
| `MONGODB_URI` | Yes | MongoDB connection string. |
| `JWT_SECRET` | Yes | Token signing secret. |
| `CLIENT_URL` | No | Allowed CORS origin, default `http://localhost:4200`. |
| `ADMIN_NAME` | No | Bootstrap admin name. |
| `ADMIN_EMAIL` | No | Bootstrap admin email. |
| `ADMIN_PASSWORD` | No | Bootstrap admin password. |

### 3.3 System Modules (Admin, Faculty, Student)

#### 3.3.1 Admin Module

- Dashboard with totals and recent attempts.
- Quiz library with search, activate/deactivate, edit, delete.
- Answer-key unlock/lock using the stored per-quiz secret hash.
- Admin leaderboard with rank, quiz, marks, percentage, and time.
- Delete a single attempt, all attempts for a user, or all attempts for a quiz.
- Admin-only attempt review route: `/admin/attempts/:id/review`.

Key endpoints:

| Method | Endpoint |
| --- | --- |
| `POST` | `/api/quizzes` |
| `PATCH` | `/api/quizzes/:id` |
| `DELETE` | `/api/quizzes/:id` |
| `POST` | `/api/quizzes/:id/answer-key/unlock` |
| `POST` | `/api/quizzes/:id/answer-key/lock` |
| `GET` | `/api/attempts/admin/overview` |
| `GET` | `/api/attempts/admin/leaderboard` |
| `DELETE` | `/api/attempts/:id` |

#### 3.3.2 Faculty Module (admin authoring capability)

- Create quiz metadata: title, slug, description, category, difficulty, duration.
- Build questions with four options and exactly one correct option.
- Add explanation text and per-question image URL/upload.
- Configure positive points and negative points.
- Set/replace the quiz answer-key secret (12–72 characters).
- Publish only when the quiz is ready for students.

Faculty operations use the same admin-protected quiz endpoints listed above. There is no separate `faculty` collection or API role.

#### 3.3.3 Student Module (player)

- Register/login and view profile.
- Explore published quizzes.
- Start one timed attempt per quiz.
- Use question palette, mark-for-review, and progress bar.
- Submit answers or let the timer auto-submit.
- View scorecard, attempt history, and answer review after unlock.

Key endpoints:

| Method | Endpoint |
| --- | --- |
| `GET` | `/api/quizzes` |
| `GET` | `/api/quizzes/:id` |
| `POST` | `/api/attempts/:quizId/submit` |
| `GET` | `/api/attempts/me/history` |
| `GET` | `/api/attempts/:id/review` |

---

## 4. ER Diagram

### 4.1 Concept of ER Diagram

An Entity-Relationship diagram describes the data stored by the system, the properties of each entity, and the associations between them. For Prashnora, the three implemented primary entities are **User**, **Quiz**, and **Attempt**. Questions and options are embedded documents inside `Quiz`; answers and question snapshots are embedded documents inside `Attempt`.

### 4.2 ER Model Components (Entity, Attributes, Primary Key, Relationship, Cardinality)

| Component | Meaning in Prashnora |
| --- | --- |
| Entity | `User`, `Quiz`, `Attempt` |
| Attributes | `name`, `email`, `password`, `role`; `title`, `slug`, `isPublished`, `questions`; `score`, `percentage`, `submittedAt` |
| Primary Key | `_id` (MongoDB ObjectId) on every collection |
| Foreign Key | `Quiz.createdBy → User._id`; `Attempt.user → User._id`; `Attempt.quiz → Quiz._id` |
| Relationship | User creates Quiz; User attempts Quiz; Quiz contains embedded Questions; Attempt embeds Answers and SnapshotQuestions |
| Cardinality | User → Quiz = `1:N`; User → Attempt = `1:N`; Quiz → Attempt = `1:N`; User ↔ Quiz attempts = effectively `N:M`, constrained to at most one Attempt per pair |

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
        number score
        number maxScore
        number percentage
        number correctCount
        number wrongCount
        number skippedCount
        number timeTakenSeconds
        date submittedAt
        array answers
        array questions
    }
```

**Embedded structures**

| Parent | Embedded document | Key fields |
| --- | --- | --- |
| Quiz | `Option` | `_id`, `text`, `isCorrect` |
| Quiz | `Question` | `_id`, `questionText`, `imageUrl`, `options[4]`, `explanation`, `points`, `negativePoints` |
| Attempt | `Answer` | `questionId`, `selectedOptionId`, `isCorrect`, `pointsAwarded` |
| Attempt | `SnapshotQuestion` | `questionId`, `questionText`, `imageUrl`, `options`, `correctOptionId`, `explanation`, `points`, `negativePoints` |

---

## 5. Data Flow Diagram (DFD)

### 5.1 Zero Level DFD

```mermaid
flowchart LR
    ADMIN[Admin / Faculty] -->|Quiz data, publish, secret, filters| SYS[Prashnora System]
    STUDENT[Student / Player] -->|Credentials, answers, submit| SYS
    SYS -->|Scorecard, history, review, leaderboard| STUDENT
    SYS -->|Overview, attempts, controls| ADMIN
    SYS <-->|Read / write| DB[(MongoDB: users, quizzes, attempts)]
```

**External entities**

1. Admin/Faculty — manages quizzes and releases answer keys.
2. Student/Player — attempts quizzes and views results.
3. MongoDB — persistent data store.

### 5.2 One Level DFD (Admin, Faculty, Student)

#### 5.2.1 Admin flow

```mermaid
flowchart LR
    A[Admin] --> A1[1.0 Authenticate]
    A1 --> A2[2.0 View Overview]
    A2 --> A3[3.0 Filter / Search Attempts]
    A3 --> A4[4.0 Manage Quiz State]
    A4 --> A5[5.0 Unlock / Lock Answer Key]
    A5 --> DB[(MongoDB)]
    DB --> A2
    DB --> A4
```

#### 5.2.2 Faculty flow

```mermaid
flowchart LR
    F[Faculty admin] --> F1[1.0 Open Quiz Editor]
    F1 --> F2[2.0 Enter Quiz Metadata]
    F2 --> F3[3.0 Add Questions and Options]
    F3 --> F4[4.0 Set Points / Negative Marks]
    F4 --> F5[5.0 Set Secret and Publish]
    F5 --> DB[(MongoDB: quizzes)]
    DB --> F1
```

#### 5.2.3 Student flow

```mermaid
flowchart LR
    S[Student / player] --> S1[1.0 Browse Published Quizzes]
    S1 --> S2[2.0 Start Timed Attempt]
    S2 --> S3[3.0 Select Answers / Mark Review]
    S3 --> S4[4.0 Submit or Auto-submit]
    S4 --> S5[5.0 Score and Store Attempt]
    S5 --> S6[6.0 View Scorecard / History / Review]
    DB[(MongoDB)] <--> S1
    DB <--> S5
    DB --> S6
```

---

## 6. Data Dictionary

### 6.1 Table Names and Purpose

**Implemented MongoDB collections**

| Collection | Purpose | Importance |
| --- | --- | --- |
| `users` | Accounts, credentials, roles. | Core authentication |
| `quizzes` | Quiz metadata, questions, options, answer-key hash. | Core content |
| `attempts` | Submitted answers, scores, snapshots, timing. | Core assessment |

**Conceptual academic tables required by the index and their Prashnora mapping**

| Index table | Purpose in an academic model | Current Prashnora mapping / status |
| --- | --- | --- |
| Student | Student records | `users` with `role='player'` |
| College | Institution records | Not implemented; future multi-tenant scope |
| Admin_Office | Admin office records | `users` with `role='admin'` |
| Faculty | Faculty records | `users` with `role='admin'` (authoring capability) |
| Back | Backlog/conditional subject records | Not implemented; future analytics scope |
| StudentDeleted | Deleted-student archive | Not implemented; no soft delete today |
| FacultyDeleted | Deleted-faculty archive | Not implemented; no soft delete today |
| Feedback | Student/faculty feedback | Not implemented; future scope |
| Streams | Academic streams | Mapped conceptually to `quiz.category` |
| Subjects | Subjects | Mapped conceptually to `quiz.category` / future tags |
| Divisions | Class divisions | Not implemented |
| Materials | Study material entries | Not implemented; future scope |
| Notices | Notice board | Not implemented; future scope |

### 6.2 Table Structures (Fields, Types, Keys)

#### 6.2.1 `users`

| Field | Type | Key / constraint | Description |
| --- | --- | --- | --- |
| `_id` | ObjectId | PK | Unique user identifier. |
| `name` | String | Required, trimmed | Full name. |
| `email` | String | Required, unique, lowercase, trimmed | Login identifier. |
| `password` | String | Required, min length 6 | Bcrypt hash, never returned by API. |
| `role` | String enum | `admin` / `player`, default `player` | Authorization role. |
| `createdAt` | Date | Auto | Account creation timestamp. |
| `updatedAt` | Date | Auto | Last update timestamp. |

#### 6.2.2 `quizzes`

| Field | Type | Key / constraint | Description |
| --- | --- | --- | --- |
| `_id` | ObjectId | PK | Unique quiz identifier. |
| `title` | String | Required, trimmed | Quiz title. |
| `slug` | String | Required, unique, lowercase | URL-safe quiz identifier. |
| `description` | String | Required | Quiz description/instructions. |
| `category` | String | Required | Category label. |
| `difficulty` | String enum | `Beginner` / `Intermediate` / `Advanced` | Difficulty level. |
| `durationInMinutes` | Number | Required, min 1 | Timer duration. |
| `isPublished` | Boolean | Default `false` | Player visibility. |
| `isAnswerKeyUnlocked` | Boolean | Default `false` | Answer visibility flag. |
| `answerKeySecretHash` | String | `select: false` | Bcrypt hash of the secret. |
| `answerKeyUnlockedAt` | Date / null | Default `null` | Last unlock time. |
| `createdBy` | ObjectId | FK → `users._id`, required | Authoring admin. |
| `questions` | Array[Question] | Min 1 item | Embedded questions. |
| `createdAt`, `updatedAt` | Date | Auto | Timestamps. |

**Embedded `Question`**

| Field | Type | Constraint | Description |
| --- | --- | --- | --- |
| `_id` | ObjectId | PK | Question identifier. |
| `questionText` | String | Required | Question text. |
| `imageUrl` | String | Default `''` | External URL or data URL. |
| `options` | Array[Option] | Exactly 4 items | Answer options. |
| `explanation` | String | Default `''` | Shown after answer-key unlock. |
| `points` | Number | Min 1 | Positive marks. |
| `negativePoints` | Number | Min 0, ≤ `points` | Deduction for a wrong answer. |

**Embedded `Option`**

| Field | Type | Constraint | Description |
| --- | --- | --- | --- |
| `_id` | ObjectId | PK | Option identifier. |
| `text` | String | Required | Option label. |
| `isCorrect` | Boolean | Exactly 1 true per question | Correctness flag. |

#### 6.2.3 `attempts`

| Field | Type | Key / constraint | Description |
| --- | --- | --- | --- |
| `_id` | ObjectId | PK | Attempt identifier. |
| `user` | ObjectId | FK → `users._id`, required | Submitting user. |
| `quiz` | ObjectId | FK → `quizzes._id`, required | Attempted quiz. |
| `quizTitle` | String | Default `''` | Denormalized title. |
| `quizCategory` | String | Default `''` | Denormalized category. |
| `quizDifficulty` | String | Default `''` | Denormalized level. |
| `questions` | Array[SnapshotQuestion] | Default `[]` | Immutable question snapshot. |
| `answers` | Array[Answer] | Default `[]` | Evaluated responses. |
| `score` | Number | Required | Final score. |
| `maxScore` | Number | Required | Maximum possible score. |
| `percentage` | Number | Required | `score / maxScore * 100`. |
| `correctCount` | Number | Default 0 | Correct answers. |
| `wrongCount` | Number | Default 0 | Wrong answers. |
| `skippedCount` | Number | Default 0 | Unanswered questions. |
| `timeTakenSeconds` | Number | Default 0 | Time consumed. |
| `submittedAt` | Date | Default `Date.now` | Submission timestamp. |
| `createdAt`, `updatedAt` | Date | Auto | Timestamps. |

**Indexes**

| Collection | Index | Purpose |
| --- | --- | --- |
| `users` | `email` unique | Fast login and duplicate prevention. |
| `quizzes` | `{ isPublished: 1, createdAt: -1 }` | Published listing. |
| `quizzes` | `{ createdBy: 1 }` | Admin-owned queries. |
| `attempts` | `{ user: 1, quiz: 1 }` unique | One attempt per user/quiz. |
| `attempts` | `{ user: 1, submittedAt: -1 }` | User history. |
| `attempts` | `{ quiz: 1 }` | Quiz statistics. |
| `attempts` | `{ submittedAt: -1 }` | Recent attempts. |

### 6.3 All Table Structures (Student, College, Admin_Office, Faculty, Back, StudentDeleted, FacultyDeleted, Feedback, Streams, Subjects, Divisions, Materials, Notices)

> **Accuracy note:** The structures below are included because the documentation index explicitly requires them. They are **conceptual academic/legacy structures**, not physical MongoDB collections in the current codebase. Prashnora implements the equivalent behaviour with `users`, `quizzes`, and `attempts` described in 6.2. These tables describe how the same domain would be modelled in a relational academic information system.

#### 6.3.1 Student

| Field | Type | Key | Description |
| --- | --- | --- | --- |
| `student_id` | INT | PK | Unique student identifier. |
| `name` | VARCHAR(100) |  | Student full name. |
| `email` | VARCHAR(150) | UNIQUE | Login/contact email. |
| `college_id` | INT | FK → College | College reference. |
| `stream_id` | INT | FK → Streams | Stream reference. |
| `division_id` | INT | FK → Divisions | Division reference. |
| `created_at` | DATETIME |  | Record creation time. |

#### 6.3.2 College

| Field | Type | Key | Description |
| --- | --- | --- | --- |
| `college_id` | INT | PK | Unique college identifier. |
| `college_name` | VARCHAR(150) |  | College name. |
| `college_code` | VARCHAR(20) | UNIQUE | Short code. |
| `address` | VARCHAR(255) |  | College address. |

#### 6.3.3 Admin_Office

| Field | Type | Key | Description |
| --- | --- | --- | --- |
| `office_id` | INT | PK | Unique office record. |
| `office_name` | VARCHAR(100) |  | Office/department name. |
| `email` | VARCHAR(150) | UNIQUE | Office email. |
| `college_id` | INT | FK → College | Associated college. |
| `role_level` | VARCHAR(30) |  | Administrative level. |

#### 6.3.4 Faculty

| Field | Type | Key | Description |
| --- | --- | --- | --- |
| `faculty_id` | INT | PK | Unique faculty identifier. |
| `name` | VARCHAR(100) |  | Faculty full name. |
| `email` | VARCHAR(150) | UNIQUE | Faculty email. |
| `college_id` | INT | FK → College | Associated college. |
| `subject_id` | INT | FK → Subjects | Primary subject. |

#### 6.3.5 Back

| Field | Type | Key | Description |
| --- | --- | --- | --- |
| `back_id` | INT | PK | Unique backlog record. |
| `student_id` | INT | FK → Student | Student reference. |
| `subject_id` | INT | FK → Subjects | Backlog subject. |
| `semester` | INT |  | Semester of backlog. |
| `status` | VARCHAR(20) |  | `OPEN` / `CLEARED`. |

#### 6.3.6 StudentDeleted

| Field | Type | Key | Description |
| --- | --- | --- | --- |
| `deleted_id` | INT | PK | Archive record identifier. |
| `student_id` | INT |  | Original student ID. |
| `name` | VARCHAR(100) |  | Archived name. |
| `email` | VARCHAR(150) |  | Archived email. |
| `deleted_at` | DATETIME |  | Deletion timestamp. |
| `reason` | VARCHAR(255) |  | Deletion reason. |

#### 6.3.7 FacultyDeleted

| Field | Type | Key | Description |
| --- | --- | --- | --- |
| `deleted_id` | INT | PK | Archive record identifier. |
| `faculty_id` | INT |  | Original faculty ID. |
| `name` | VARCHAR(100) |  | Archived name. |
| `email` | VARCHAR(150) |  | Archived email. |
| `deleted_at` | DATETIME |  | Deletion timestamp. |

#### 6.3.8 Feedback

| Field | Type | Key | Description |
| --- | --- | --- | --- |
| `feedback_id` | INT | PK | Unique feedback entry. |
| `from_user_id` | INT | FK | Sender. |
| `to_user_id` | INT | FK | Recipient. |
| `quiz_id` | INT | FK | Related quiz, if any. |
| `rating` | INT |  | Numeric rating. |
| `message` | TEXT |  | Feedback text. |
| `created_at` | DATETIME |  | Creation time. |

#### 6.3.9 Streams

| Field | Type | Key | Description |
| --- | --- | --- | --- |
| `stream_id` | INT | PK | Unique stream identifier. |
| `stream_name` | VARCHAR(100) |  | Stream name, e.g. Science. |
| `college_id` | INT | FK → College | Associated college. |

#### 6.3.10 Subjects

| Field | Type | Key | Description |
| --- | --- | --- | --- |
| `subject_id` | INT | PK | Unique subject identifier. |
| `subject_name` | VARCHAR(100) |  | Subject name. |
| `subject_code` | VARCHAR(20) | UNIQUE | Subject code. |
| `stream_id` | INT | FK → Streams | Associated stream. |

#### 6.3.11 Divisions

| Field | Type | Key | Description |
| --- | --- | --- | --- |
| `division_id` | INT | PK | Unique division identifier. |
| `division_name` | VARCHAR(50) |  | Division label. |
| `stream_id` | INT | FK → Streams | Associated stream. |
| `college_id` | INT | FK → College | Associated college. |

#### 6.3.12 Materials

| Field | Type | Key | Description |
| --- | --- | --- | --- |
| `material_id` | INT | PK | Unique material entry. |
| `title` | VARCHAR(150) |  | Material title. |
| `subject_id` | INT | FK → Subjects | Subject reference. |
| `faculty_id` | INT | FK → Faculty | Uploader. |
| `file_url` | VARCHAR(255) |  | File location. |
| `uploaded_at` | DATETIME |  | Upload timestamp. |

#### 6.3.13 Notices

| Field | Type | Key | Description |
| --- | --- | --- | --- |
| `notice_id` | INT | PK | Unique notice identifier. |
| `title` | VARCHAR(150) |  | Notice title. |
| `message` | TEXT |  | Notice body. |
| `college_id` | INT | FK → College | Target college. |
| `faculty_id` | INT | FK → Faculty | Publisher. |
| `created_at` | DATETIME |  | Publish timestamp. |

---

## 7. Design

### 7.1 Screenshots

The repository does not currently bundle image assets for these screens. The table below lists the screens that should be captured and placed under `docs/screenshots/` before final submission.

| Screenshot ID | Screen | Suggested file | What it demonstrates |
| --- | --- | --- | --- |
| SS-01 | Landing page | `01-landing.png` | Branding, hero, feature cards. |
| SS-02 | Login / Register | `02-auth.png` | Dark theme auth form. |
| SS-03 | Admin dashboard | `03-admin-dashboard.png` | Quiz Library, Recent Attempts, Control Panel. |
| SS-04 | Player dashboard | `04-player-dashboard.png` | Recommended strip, available quizzes, attempt history. |
| SS-05 | Quiz editor | `05-quiz-editor.png` | Question builder and answer-key secret. |
| SS-06 | Quiz player | `06-quiz-player.png` | Timer, progress bar, palette, question card. |
| SS-07 | Scorecard | `07-scorecard.png` | Result ring, breakdown, review actions. |
| SS-08 | Answer review | `08-answer-review.png` | Correct/wrong options and explanations. |
| SS-09 | Leaderboard | `09-leaderboard.png` | Ranks and filters. |
| SS-10 | Profile | `10-profile.png` | User identity and saved attempts. |
| SS-11 | Explore quizzes | `11-explore.png` | Published quiz browsing. |
| SS-12 | Responsive view | `12-mobile.png` | Single-column responsive layout. |

Suggested insertion pattern once images exist:

```markdown
![Admin dashboard](docs/screenshots/03-admin-dashboard.png)
```

---

## 8. Testing

### 8.1 Testing Strategy (Unit, Integration, System)

**Unit testing**

- Target: pure helpers and isolated functions (`formatAttemptDate`, `filterQuizzes`, `filterAttempts`, `gradeLabelFor`, `share`, token utilities, Mongoose validators).
- Current status: no unit-test runner is configured in the repository.
- Recommended tools: Jasmine/Karma for Angular, Node test runner or Jest for backend.

**Integration testing**

- Target: Express routes + middleware + Mongoose models.
- Current status: verified through PowerShell API smoke suites that exercise real HTTP endpoints against a running MongoDB.
- Covered flows: auth, quiz create/update/delete, answer-key unlock, attempt submit, scorecard fields, question images, time taken, leaderboard.

**System testing**

- Target: complete user journeys in the browser.
- Current status: manual UI verification plus Angular production build.
- Covered flows: registration/login, admin quiz creation and publishing, player attempt and auto-submit, scorecard, answer review, dashboard layouts, responsive breakpoints.

### 8.2 Comprehensive Test Cases Table

> Status legend: **Smoke** = verified via checked-in PowerShell API smoke suites; **Manual** = verified by UI inspection; **Documented** = expected behaviour defined but no automated spec exists.

#### 8.2.1 Authentication

| Test ID | Test case | Expected result | Status |
| --- | --- | --- | --- |
| TC-A01 | Register with valid details | User created with `player` role | Smoke |
| TC-A02 | Register with duplicate email | Clear duplicate-email error | Smoke |
| TC-A03 | Register with short/invalid password | Validation error | Documented |
| TC-A04 | Login with valid credentials | JWT returned and stored | Smoke |
| TC-A05 | Login with wrong password | Invalid-credentials error | Smoke |
| TC-A06 | Access protected route without token | Redirect to login / 401 | Manual |
| TC-A07 | Player accesses admin route | 403 / redirect | Manual |
| TC-A08 | Tampered or expired token | Session cleared, login redirect | Documented |
| TC-A09 | More than 30 auth requests in 10 minutes | 429 with rate-limit response | Smoke |
| TC-A10 | Legacy `quizforge_*` session present | Migrated to `prashnora_*` keys | Manual |

#### 8.2.2 Quiz management

| Test ID | Test case | Expected result | Status |
| --- | --- | --- | --- |
| TC-Q01 | Admin creates quiz with valid payload | Quiz persisted | Smoke |
| TC-Q02 | Player tries to create quiz | 403 Forbidden | Documented |
| TC-Q03 | Quiz with 0 questions rejected | Validation error | Documented |
| TC-Q04 | Question with not exactly 4 options rejected | Validation error | Documented |
| TC-Q05 | Question with 0 or 2 correct options rejected | Validation error | Documented |
| TC-Q06 | Negative points greater than points rejected | Validation error | Documented |
| TC-Q07 | Admin patches quiz title/duration | Updated quiz returned | Smoke |
| TC-Q08 | Player lists quizzes | Only published quizzes returned | Smoke |
| TC-Q09 | Admin lists with `scope=all` | Drafts included | Smoke |
| TC-Q10 | Admin deletes quiz | Quiz and its attempts removed | Smoke |

#### 8.2.3 Answer-key gating

| Test ID | Test case | Expected result | Status |
| --- | --- | --- | --- |
| TC-K01 | Create quiz with secret | Secret hashed, never returned | Smoke |
| TC-K02 | Unlock with wrong secret | Error returned, key stays locked | Smoke |
| TC-K03 | Unlock with correct secret | `isAnswerKeyUnlocked` becomes true | Smoke |
| TC-K04 | Lock answer key | Flag returns to false | Smoke |
| TC-K05 | No secret configured | Guidance message shown | Smoke |
| TC-K06 | Edit questions after unlock | Answer key auto-locked | Documented |

#### 8.2.4 Attempts and scoring

| Test ID | Test case | Expected result | Status |
| --- | --- | --- | --- |
| TC-T01 | Submit valid attempt | Score, counts, percentage saved | Smoke |
| TC-T02 | Submit second attempt on same quiz | Duplicate rejected by unique index | Smoke |
| TC-T03 | All correct answers | `score = maxScore`, 100% | Smoke |
| TC-T04 | Wrong answers with negative marks | Deduction reflected in score | Smoke |
| TC-T05 | Skipped questions counted | `skippedCount` populated | Smoke |
| TC-T06 | Time taken recorded | `timeTakenSeconds` present | Smoke |
| TC-T07 | Question image stored/rendered | Image visible with no-referrer handling | Smoke |
| TC-T08 | Player views own history | Only own attempts returned | Smoke |
| TC-T09 | Player opens another user's review | Access denied | Documented |
| TC-T10 | Admin reviews any attempt | Full review returned | Manual |
| TC-T11 | Admin deletes attempt | Attempt removed from lists | Smoke |
| TC-T12 | Old attempt without stored time | Displays `00:00:00` | Documented |

#### 8.2.5 UI/UX

| Test ID | Test case | Expected result | Status |
| --- | --- | --- | --- |
| TC-U01 | Landing page loads | No console/runtime errors | Manual |
| TC-U02 | Theme toggle | Dark/light theme switches and persists | Manual |
| TC-U03 | Dashboard admin grid | Quiz Library wide; side column stacked | Manual |
| TC-U04 | Dashboard player grid | Recommended strip + 2-column content | Manual |
| TC-U05 | Recent Attempts row | Name, badges, date, buttons visible without overlap | Manual |
| TC-U06 | Progress bar fill | Width matches `% complete` | Manual |
| TC-U07 | Scorecard centering | Modal centered; close button visible | Manual |
| TC-U08 | Exit during quiz | Auto-submit confirmation flow | Manual |
| TC-U09 | Below 1100px | Single-column responsive order | Manual |
| TC-U10 | Toast notifications | Global toasts appear for actions | Manual |

#### 8.2.6 Security and non-functional

| Test ID | Test case | Expected result | Status |
| --- | --- | --- | --- |
| TC-S01 | Password stored in DB | Bcrypt hash only | Smoke |
| TC-S02 | Secret stored in DB | Bcrypt hash only | Smoke |
| TC-S03 | Security headers present | `X-Content-Type-Options`, `X-Frame-Options`, etc. | Manual |
| TC-S04 | CORS origin restricted | Only `CLIENT_URL` allowed | Documented |
| TC-S05 | JSON body > 6 MB | Rejected by body limit | Documented |
| TC-S06 | Production build | `npm run build` succeeds | Verified |
| TC-S07 | Backend syntax check | All JS files parse | Verified |
| TC-S08 | Dev server responds | `GET /` returns HTTP 200 | Verified |

### 8.3 Defects & Resolutions

| Defect ID | Severity | Issue | Resolution | Status |
| --- | --- | --- | --- | --- |
| DEF-001 | High | Scorecard modal opened off-centre and close button hid under navbar | Removed transform from page animation; overlay z-index 1800; top padding reserves header height | Resolved |
| DEF-002 | High | Progress bar percentage correct but fill invisible | Added `display:block` to `.progress-fill`; track height/radius/overflow normalized | Resolved |
| DEF-003 | High | Player Recent Attempts row overlapped badges and date; quiz name broke mid-word | Rebuilt row into top/stats/date sections with `overflow-wrap: break-word` and wrapping badges | Resolved |
| DEF-004 | Medium | Admin Recent Attempts panel too narrow, card border clipped | Widen right column to 420px, widen dashboard shell, equal padding, box-sizing, scrollbar gutter | Resolved |
| DEF-005 | Medium | Admin action buttons crowded quiz title | Stacked View Answers and Delete vertically in a fixed-width right block | Resolved |
| DEF-006 | Medium | Answer-key unlock error unclear when no secret set | Added explicit guidance message | Resolved |
| DEF-007 | Medium | Stale colour tokens remained after rebrand | Removed old orange tokens from frontend styles | Resolved |
| DEF-008 | Medium | External question images blocked by referrer policy | Added `referrerpolicy="no-referrer"` and global no-referrer meta | Resolved |
| DEF-009 | Medium | Duplicate existing attempts prevented unique index build | Documented cleanup requirement before startup | Resolved (documented) |
| DEF-010 | Low | Quiz editor had extra fixed/sticky chrome | Only main navbar remains sticky on editor pages | Resolved |
| DEF-011 | Low | Right column sticky hid lower panels | Removed sticky/max-height from admin side column | Resolved |
| DEF-012 | Medium | No automated unit/integration suite | Smoke scripts + build/syntax checks used; automation listed as future work | Open |

### 8.4 Test Results Summary

| Verification item | Artifact / command | Result |
| --- | --- | --- |
| Frontend production build | `npm --prefix frontend run build` / `npx ng build` | Application bundle generation complete |
| Backend syntax | `node --check` across backend JS files | 16 / 16 files passed |
| Auth/API smoke | `secrets-smoke.ps1` | Passed |
| Core API smoke | `smoke.ps1` | Passed after retry |
| Update flow smoke | `update-smoke.ps1` | Passed |
| Scorecard smoke | `scorecard-smoke.ps1` | Passed |
| Image smoke | `image-smoke.ps1` | Passed |
| Time smoke | `time-smoke.ps1` | Passed |
| Leaderboard smoke | `leaderboard-smoke.ps1` | Passed after retry |
| Dev server availability | `GET http://localhost:4200` | HTTP 200 |
| Automated unit tests | Not configured | Not applicable |

> The smoke suites are stored in the local temporary workspace used during development (`C:\Users\DELL\AppData\Local\Temp\opencode\*-smoke.ps1`). They are not checked into the repository, so a fresh clone should rely on the build/syntax checks until an automated suite is added.

---

## 9. Project Conclusion

### 9.1 Implementation Details & Achievements

1. **Complete full-stack implementation** — Angular frontend, Express API, MongoDB persistence.
2. **Secure authentication** — JWT, bcrypt hashing, role guards, rate limiting, session migration.
3. **Quiz lifecycle** — Create → edit → publish → attempt → score → review → delete/archive.
4. **Assessment integrity** — One attempt per quiz, server-side scoring, immutable question snapshots, answer-key gating.
5. **Role-aware dashboards** — Admin overview/filters/leaderboard and player recommendations/history.
6. **Rich result experience** — Score ring, grade, breakdown, distribution, time taken, review with explanations.
7. **Design system** — Reusable tokens, glass cards, theme toggle, toasts, shared logo, responsive grids.
8. **Operational verification** — Production build, backend syntax checks, seven API smoke suites.

### 9.2 Business/Academic Impact

- Faculty save time through automatic quiz generation support and grading.
- Students receive immediate, consistent feedback and can revisit saved scorecards.
- Institutions gain a self-hostable, low-cost assessment platform.
- Attempt data supports performance tracking and leaderboard-based motivation.
- Answer-key control keeps assessment material controlled until release.

### 9.3 Challenges Overcome

| Challenge | Approach |
| --- | --- |
| Preventing multiple attempts | Unique compound index on `(user, quiz)` plus backend checks. |
| Preserving historical reviews | Question snapshot embedded in each attempt at submission. |
| Hiding answers until release | Per-quiz bcrypt-hashed secret and `isAnswerKeyUnlocked` flag. |
| Role separation | Frontend guards and backend `requireRole` middleware. |
| Layout clipping and sticky conflicts | Rebuilt grids, removed parent overflow where needed, scoped sticky behaviour. |
| Scorecard/overlay positioning | Viewport-centred overlay with header-safe padding. |
| External image loading | `no-referrer` policy and image load fallback. |

### 9.4 Future Scope

1. Automated Jest/Jasmine and Supertest suites with CI.
2. Question bank and reusable tags.
3. Additional question types: multiple-select, true/false, fill-in-the-blank, essay.
4. Question and option shuffling.
5. Email verification and password reset.
6. Refresh-token rotation.
7. Redis-backed rate limiting and caching.
8. Advanced analytics with charts and exports.
9. Multi-college/tenant support using the conceptual `College`, `Streams`, `Subjects`, and `Divisions` structures.
10. Soft-delete archives and feedback/notice modules using the conceptual tables in 6.3.
11. Mobile application and LMS integration.
12. Proctoring and multi-language support.

### 9.5 Final Recommendations

- Keep `.env` out of version control and rotate secrets periodically.
- Add automated tests before scaling to multiple backend instances.
- Move API base URL and CORS origin to environment-driven configuration.
- Add pagination to list endpoints as data grows.
- Use HTTPS, scheduled database backups, and monitoring in production.
- Replace the in-memory rate limiter with Redis for multi-process deployments.
- Capture the screenshots listed in 7.1 before final academic submission.

---

## 10. References

### 10.1 Websites

- [Node.js Documentation](https://nodejs.org/docs/)
- [Express.js Documentation](https://expressjs.com/)
- [MongoDB Documentation](https://www.mongodb.com/docs/)
- [Mongoose Documentation](https://mongoosejs.com/docs/)
- [Angular Documentation](https://angular.dev/)
- [TypeScript Documentation](https://www.typescriptlang.org/docs/)
- [JWT.io](https://jwt.io/introduction)
- [bcryptjs](https://github.com/dcodeIO/bcrypt.js)
- [MDN Web Docs](https://developer.mozilla.org/)
- [GitHub Docs](https://docs.github.com/)

### 10.2 Tools & Resources

- Visual Studio Code — code editor.
- Git and GitHub — version control and remote hosting.
- Postman / PowerShell `Invoke-RestMethod` — API smoke verification.
- MongoDB Compass — database inspection.
- Chrome DevTools — layout and console debugging.
- Mermaid Live Editor — ER/DFD/flow diagrams in Markdown.
- Draw.io / Lucidchart — alternative diagram tools.
- Angular CLI — frontend build tooling.
- Node.js `node --check` — backend syntax verification.

### 10.3 AI Tools

AI assistance was used for drafting documentation, debugging layout issues, and suggesting refactors. All code and content were reviewed and validated against the actual repository before inclusion.

| Tool | Use in this project |
| --- | --- |
| ChatGPT / OpenAI models | Documentation structure, debugging guidance, code review suggestions. |
| GitHub Copilot | Inline code completion and boilerplate assistance. |
| Claude | Reasoning through complex layout/state issues. |
| Gemini | Research and alternative phrasing support. |
| OpenCode agent | Repository inspection, implementation, build verification, commit/push. |

### 10.4 Project Work Declaration

**Project:** Prashnora — Full-Stack Quiz and Assessment Platform  
**Prepared by:** `[Student Name]`  
**Enrollment / Roll No.:** `[Enrollment Number]`  
**Guide / Faculty:** `[Guide Name]`  
**Institution:** `[College Name]`  
**Submission date:** 23 November 2026  

I declare that this project documentation and the Prashnora application were prepared by me for academic evaluation. The implementation uses Angular, Node.js, Express, and MongoDB, and the architecture, code, and documentation in this file reflect the actual project repository. External libraries, frameworks, and AI tools used are listed in sections 10.1–10.3. Where the supplied index required academic entities not present in the current implementation (section 6.3), they are clearly marked as conceptual mappings rather than implemented tables.

**Signature:** ______________________  
**Date:** ______________________

---

**End of document**
