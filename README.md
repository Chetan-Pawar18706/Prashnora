# Prashnora

Full-stack quiz and exam platform built with Angular, Node.js, Express, and MongoDB.
Admins build timed quizzes; players take them once, get instant scoring with optional
negative marking, and review their answers after the admin releases the answer key.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Angular 18 (standalone components, signals, reactive forms) |
| Backend | Node.js, Express 4 (ES modules) |
| Database | MongoDB with Mongoose |
| Auth | JWT bearer tokens, bcryptjs password hashing |

## Features

- Registration and login with JWT authentication
- Admin and player roles with route guards
- Admin quiz builder with dynamic questions and four options per question
- Optional question images: paste an http(s) URL or upload a PNG/JPG/GIF/WebP (up to 3 MB, stored as a data URL)
- Players see the final image above the options; hovering enlarges it to a full-screen preview
- Publish/unpublish workflow, plus delete that also removes the quiz's attempts
- Timed attempts with question palette, mark-for-review, and auto-submit on timeout
- One attempt per player per quiz, enforced by a unique database index
- Automatic scoring with per-question points and negative marking
- Per-quiz answer-key secret; correct answers stay hidden until an admin unlocks it
- Detailed answer review with the player's answer, correct answer, marks, and explanation
- Question snapshots on submission, so editing a quiz never rewrites past reviews
- Admin overview with totals and the latest 50 attempts, with filters and search
- Basic security headers and login/registration rate limiting

## Project Structure

```text
backend/            Express API
  src/config/       Environment loading and MongoDB connection
  src/middleware/   Auth, roles, error handling, rate limiting, headers
  src/models/       User, Quiz, Attempt
  src/routes/       auth, quizzes, attempts
  src/scripts/      Admin seeding
frontend/           Angular application
  src/app/core/     Services, models, API configuration
  src/app/pages/    Home, auth, dashboard, quiz play, quiz editor
  src/app/shared/   Attempt review and grading helpers
```

## Prerequisites

- Node.js 18 or newer
- npm
- MongoDB 6 or newer running locally, or a connection string to a hosted cluster

## Backend Setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env`:

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | No | API port, defaults to `5000` |
| `MONGODB_URI` | Yes | MongoDB connection string |
| `JWT_SECRET` | Yes | Token signing secret; use 32+ random characters |
| `CLIENT_URL` | No | Allowed CORS origin, defaults to `http://localhost:4200` |
| `ADMIN_NAME` | No | Admin bootstrapped on first start |
| `ADMIN_EMAIL` | No | Admin email for bootstrap |
| `ADMIN_PASSWORD` | No | Admin password for bootstrap |

Start the API:

```bash
npm run dev     # nodemon, reloads on change
npm start       # plain Node process
```

The server validates `MONGODB_URI` and `JWT_SECRET`, connects to MongoDB, and
bootstraps the admin user when the `ADMIN_*` variables are set. To create the
admin manually instead:

```bash
npm run seed:admin
```

The API runs at `http://localhost:5000`. Health check: `GET /api/health`.

## Frontend Setup

```bash
cd frontend
npm install
npm start
```

The app runs at `http://localhost:4200`.

Build for production:

```bash
npm run build
```

The API base URL lives in `frontend/src/app/core/config/api.ts`. Change it there
when the backend is not on `http://localhost:5000/api`.

## API Reference

All routes are prefixed with `/api`. Protected routes expect
`Authorization: Bearer <token>`.

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/register` | Public | Create a player account |
| POST | `/auth/login` | Public | Sign in and receive a JWT |
| GET | `/quizzes` | Public | Published quizzes (`?scope=all` for admins) |
| GET | `/quizzes/:id` | Public | Quiz details; admins can read drafts |
| POST | `/quizzes` | Admin | Create a quiz |
| PATCH | `/quizzes/:id` | Admin | Update a quiz |
| DELETE | `/quizzes/:id` | Admin | Delete a quiz and its attempts |
| POST | `/quizzes/:id/answer-key/unlock` | Admin | Unlock answers with the quiz secret |
| POST | `/quizzes/:id/answer-key/lock` | Admin | Hide answers again |
| POST | `/attempts/:quizId/submit` | Player/Admin | Submit the single allowed attempt |
| GET | `/attempts/me/history` | Player/Admin | Own attempt history |
| GET | `/attempts/:id/review` | Owner/Admin | Detailed answer review |
| GET | `/attempts/admin/overview` | Admin | Totals and recent attempts |
| DELETE | `/attempts/:id` | Admin | Delete one attempt |
| DELETE | `/attempts/user/:userId` | Admin | Delete all attempts for a player |
| DELETE | `/attempts/quiz/:quizId` | Admin | Delete all attempts for a quiz |

## Data Model Notes

- **User** — name, unique email, bcrypt password hash, role (`admin` or `player`).
- **Quiz** — metadata, questions, per-quiz answer-key hash, publish state.
- **Attempt** — one per user/quiz pair (unique index), score summary, evaluated
  answers, and a snapshot of the quiz questions as they looked at submission.

Attempt snapshots are why historical reviews remain stable after a quiz is edited.
Legacy attempts created before snapshots fall back to the live quiz data.

## Answer-Key Release

Each quiz gets its own answer-key secret (12–72 characters) when it is created.
It can be replaced later in **Edit Quiz**; leaving that field blank keeps the
current secret. The secret is hashed with bcrypt and never returned by the API.
An admin enters that quiz's secret on its dashboard card to reveal correct
answers and explanations; **Lock Answers** hides them again. Changing the secret
or editing the questions automatically locks the answer key. Secrets are only
set on the create/edit form — never on the dashboard — and are never shared
between quizzes.

## Player Scorecards

Every attempt stays in **Your Attempt History** permanently, so a player can open
an old scorecard days or months later. Locked rows have a **Scorecard** button
that opens the same result layout shown right after submitting — score ring,
grade, breakdown, distribution, marks, duration, and submission date — without
revealing correct answers. Once the admin unlocks that quiz's answer key, the row shows
**View Answer**, which opens that same detailed scorecard with the per-question
answer review (correct options, marks, and explanations) added below it. The same controls appear on the quiz page
after submitting or when revisiting an already-attempted quiz.

## Security Notes

- Passwords are hashed with bcrypt; registration rejects passwords over 72 bytes.
- `optionalAuth` lets public quiz routes work with or without a valid token.
- Login and registration are rate limited in memory (30 requests per 10 minutes
  per IP). This is single-process only; use a shared store for multiple instances.
- Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
  `Permissions-Policy`) are set without extra dependencies.
- The API disables `x-powered-by` and accepts JSON bodies up to 6 MB so admins can upload base64 question images.

## Testing Status

There is no automated test suite or CI configuration in this repository. Verify
changes with:

```bash
cd backend
node --check src/server.js

cd ../frontend
npx ng build
```

## Branding and Storage

The product is branded **Prashnora** throughout the UI, documentation, database,
and local storage.

- The MongoDB database is named `prashnora`.
- `localStorage` keys are `prashnora_token` and `prashnora_user`. Pre-rebrand
  sessions are no longer migrated; users sign in again after the update.

## Notes

- `.env` is git-ignored; never commit real secrets.
- The rate limiter is in-memory, so limits reset when the API restarts.
- If a pre-existing database already contains duplicate attempts for the same
  user and quiz, the unique index will fail to build. Remove the duplicates
  before starting the updated server.
