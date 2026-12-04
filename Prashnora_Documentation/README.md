# Prashnora – Desktop UI Documentation

Automated Selenium walkthrough of the existing Prashnora application. The
pipeline exercises the implemented admin and Rahul Sharma player workflows,
captures **one complete screenshot per unique web page/view plus every
implemented modal or native confirmation**, verifies the images, and generates
an A4 Word report plus machine-readable manifests. Scorecard modals are captured
as complete elements, so internally scrolled content is never cut off.

The run is fully automated: forms are filled, buttons are clicked, screenshots
are captured and the browser is closed without manual intervention.

## What is produced

Output root:

```
Prashnora_Documentation/
├── screenshots/
│   ├── public/
│   ├── admin/
│   ├── player/
│   ├── themes/        # kept as an empty required output folder
│   └── ui_states/     # kept as an empty required output folder
├── Prashnora_Documentation.docx
├── capture_log.txt
├── screenshot_manifest.json
├── coverage_report.json
├── capture_screenshots.py
├── generate_doc.py
├── verify_screenshots.py
├── main.py
├── requirements.txt
├── README.md
└── automation.env      # local test configuration, not part of the report
```

`screenshots/errors/` is created only when a step fails; those images are
diagnostic artefacts and are not documentation pages.

## Prerequisites

- Windows with Google Chrome installed.
- Python 3.10 or newer.
- MongoDB running locally on port `27017`.
- Node.js and npm.
- The Prashnora backend and frontend dependencies already installed.
- The backend admin account seeded (`npm run seed:admin` in `backend/` if needed).

The pipeline checks MongoDB, the backend and the frontend. If the backend or
frontend is down it starts it automatically in a new console window:

- backend: `npm run dev` in `backend/`
- frontend: `npm start -- --port 4200` in `frontend/`

Set `PRASHNORA_NO_AUTOSTART=1` to disable automatic server startup.

## Install dependencies

```powershell
pip install -r Prashnora_Documentation\requirements.txt
```

## Configure credentials (never hard-coded)

Credentials are read from the process environment first, then from
`Prashnora_Documentation/automation.env`, then from `backend/.env` for the
admin account.

Supported variables:

```powershell
$env:PRASHNORA_ADMIN_EMAIL     = "admin@example.com"
$env:PRASHNORA_ADMIN_PASSWORD  = "your-admin-password"
$env:PRASHNORA_PLAYER_EMAIL    = "rahul.sharma2004@gmail.com"
$env:PRASHNORA_PLAYER_PASSWORD = "your-test-player-password"
```

Quiz answer-key secrets also live in `automation.env` or the environment:

- `PRASHNORA_QUIZ_DS_SECRET`
- `PRASHNORA_QUIZ_DBMS_SECRET`
- `PRASHNORA_QUIZ_OS_SECRET`

Run `npm run seed:admin` once in `backend/` if the admin account does not exist.
Passwords, JWT tokens and quiz secrets are never written to the report, the
capture log or the manifest. Password fields are masked in every screenshot.

The automation uses one dedicated player account (Rahul Sharma) and three demo
quizzes. It deletes only the three demo quizzes it owns (and their
cascade-deleted attempts) before recreating them. It does not delete other
quizzes, users or real data.

## Run

From the project root:

```powershell
python Prashnora_Documentation\main.py
```

Or from inside the folder:

```powershell
python main.py
```

The pipeline performs a reset, captures, verifies and generates the report in
one run. The browser is always closed at the end.

### Individual components

```powershell
python capture_screenshots.py   # capture only
python verify_screenshots.py    # verify + coverage_report.json
python generate_doc.py          # build the DOCX from the manifest
```

## Screenshot rules

- Desktop only. Mobile/tablet layouts, hover states, transient loading
  skeletons, toasts and theme variants are not captured separately.
- Exactly one screenshot per unique web page/view, plus the implemented states:
  quiz submission confirmation, player attempt scorecard, admin leaderboard
  scorecard with answers, the already-attempted quiz page, and the three native
  confirmations (delete attempt, lock answers, delete quiz).
- The shared `/dashboard` route is captured twice, once as the admin dashboard
  and once as the player dashboard, because the two role-specific views show
  different content.
- Player-side screenshots use **Rahul Sharma only**. Priya, Aman and Neha are
  not screenshotted. Before the leaderboard is captured, the pipeline checks the
  DS attempts and seeds any missing Priya/Aman/Neha attempt, so the podium,
  best-player highlight and table always contain all four players.
- Admin pages and the admin scorecard are captured while logged in as the admin.
  Player answer review is captured after the admin releases the answer key.
- Every page screenshot is a full-page CDP capture with **no height cap**, taken
  from the top of the page before any interaction scrolling. Scorecard modals
  are expanded and captured completely as modal elements, so no internal scroll
  content is missing.
- Native confirmation screenshots use the browser content area only. No address
  bar, taskbar, extensions or DevTools are part of the images.

## How coverage is decided

`PAGE_REGISTRY` in `capture_screenshots.py` is built from the actual Angular
routes. It records for every entry:

page name, route, category, role, auth requirement, navigation path, test data,
form fields, actions, modals/states, filename and capture status.

Source routes that are counted: 12 implemented routes. The wildcard redirect and
API endpoints are intentionally excluded. `/quiz/:id` is the attempt/play page;
there is no separate quiz-details route, so that entry is reported as
`NOT IMPLEMENTED`.

The registry has 21 entries: 20 screenshot entries (the 12 implemented route
views, the role-specific player `/dashboard` view, the player scorecard and quiz
submission modals, the admin leaderboard scorecard, the already-attempted quiz
state, and three native confirmations) plus the single `NOT IMPLEMENTED`
quiz-details entry. The DOCX sections are Public Pages (3), Admin Pages (9) and
Player Pages (9, including the not-implemented entry). The leaderboard is
captured with four real demo attempts so the podium, best-player highlight and
full table are populated.

Statuses written to the manifest and coverage report:

- `CAPTURED` – file exists and passed verification.
- `NOT IMPLEMENTED` – route/feature does not exist in the app.
- `BLOCKED – AUTHENTICATION CONFIGURATION` – credentials/config missing or rejected.
- `BLOCKED – HUMAN VERIFICATION` – a CAPTCHA/challenge needs manual completion.
- `FAILED` – the step or verification failed; see the error screenshot and log.
- `NOT YET CAPTURED` – the flow stopped before reaching the page.

The final coverage table in the DOCX is generated from the actual manifest, not
from a hard-coded count.

## Output details

- `capture_log.txt` – timestamped step-by-step log, including every captured
  file, URL and error. It never contains passwords, tokens or quiz secrets.
- `screenshot_manifest.json` – registry, actual status, dimensions, URL, capture
  mode and verification details for every entry. `full_page_max_height` is
  `"unlimited"`.
- `coverage_report.json` – implemented routes, per-section coverage, status
  counts, missing files and verification failures.
- `Prashnora_Documentation.docx` – A4, 0.7in margins, Times New Roman. Each
  entry has a 16pt bold heading, 14pt navigation path, centered image
  max 6.8in x 8.7in (aspect ratio preserved), 12pt description, filename and a
  page break. The final table lists every registered entry with its real status.

## Resolving blocked or failed captures

1. Read `capture_log.txt` and open the latest `screenshots/errors/*.png`.
2. Read `coverage_report.json` → `verification_failures` and
   `missing_file_details`.
3. Common fixes:
   - **BLOCKED – AUTHENTICATION CONFIGURATION**: set the admin/player variables
     above. Ensure the admin exists (`npm run seed:admin`). If the auth rate
     limit (30 requests / 10 minutes / IP) was hit, wait for the window to reset.
     The pipeline deliberately keeps logins to a minimum.
   - **BLOCKED – HUMAN VERIFICATION**: complete the challenge once in the opened
     browser. The automation never bypasses a human-verification challenge.
   - **FAILED**: inspect the error screenshot. The most common cause is a
     frontend compile error or a backend that is not healthy. Fix the app, then
     rerun. Existing screenshots are regenerated from scratch.
   - **NOT IMPLEMENTED**: not an error. The route or feature does not exist and is
     documented honestly.
4. Rerun `python Prashnora_Documentation\main.py`.

No manual form filling, clicking, submitting, navigation or dialog handling is
required at any point.
