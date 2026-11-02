# Prashnora

Full-stack quiz and exam platform built with Angular, Node.js, Express, and MongoDB.

## Features
- User registration and login with JWT authentication
- Admin and player roles
- Admin quiz builder with dynamic questions and options
- Published quiz listing and timed quiz attempt flow
- Automatic scoring with negative marking support
- Admin overview with recent attempts
- Admin-controlled answer-key release with a secret key
- Admin-only candidate answer review from Recent Attempts: selected answer, correct answer, marks, and explanation
- Detailed post-exam answer review: player answer, correct answer, marks, and explanation
- Detailed score card with grade, accuracy, marks breakdown, and distribution
- Attempt history with "View Answers" access

## Project Structure
- `backend/` Express API with MongoDB models and auth middleware
- `frontend/` Angular standalone app with routing, guards, and dashboard pages

## Backend Setup
1. Open `backend/`
2. Install packages: `npm install`
3. Copy `.env.example` to `.env`
4. Update `MONGODB_URI`, `JWT_SECRET`, and admin credentials
5. Create admin user: `npm run seed:admin`
6. Start server: `npm run dev`

Server runs on `http://localhost:5000`

## Frontend Setup
1. Open `frontend/`
2. Install packages: `npm install`
3. Start Angular app: `npm start`

Frontend runs on `http://localhost:4200`

## API Highlights
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/quizzes`
- `POST /api/quizzes` admin only
- `POST /api/attempts/:quizId/submit`
- `GET /api/attempts/me/history`
- `GET /api/attempts/:id/review`
- `POST /api/quizzes/:id/answer-key/unlock` admin only
- `POST /api/quizzes/:id/answer-key/lock` admin only
- `GET /api/attempts/admin/overview` admin only

## Admin Answer-Key Release
Set a unique answer-key secret (at least 12 characters) for each quiz when creating it. The secret is stored as a hash and is never returned by the API. Enter that quiz's secret on its dashboard card to unlock correct answers and explanations for players. Changing a quiz's secret locks its answer key again. Older quizzes need a unique secret set once from **Edit Quiz** before they can be unlocked. Use **Lock Answers** to hide answers again.

## Notes
- Frontend API base URL is currently hardcoded to `http://localhost:5000/api`
- MongoDB must be running locally or accessible via the URI in `.env`
- `.env` is git-ignored; never commit real secrets
