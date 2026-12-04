#!/usr/bin/env python3
"""
Prashnora desktop UI capture engine.

Runs the complete existing Prashnora UI as admin and player, captures every
implemented page / meaningful state, and writes:
  screenshots/{public,admin,player,themes,ui_states}/*.png
  capture_log.txt
  screenshot_manifest.json

Run directly:
    python capture_screenshots.py

or through the one-command entry point:
    python main.py
"""

from __future__ import annotations

import base64
import json
import math
import os
import random
import re
import shutil
import socket
import subprocess
import time
import traceback
import urllib.request
from datetime import datetime
from pathlib import Path
from typing import Any, Callable

import requests
from PIL import Image, ImageGrab
from selenium import webdriver
from selenium.common.exceptions import (
    ElementClickInterceptedException,
    NoSuchElementException,
    TimeoutException,
    WebDriverException,
)
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
BACKEND_DIR = PROJECT_ROOT / "backend"
FRONTEND_DIR = PROJECT_ROOT / "frontend"

SCREENSHOT_ROOT = BASE_DIR / "screenshots"
PUBLIC_DIR = SCREENSHOT_ROOT / "public"
ADMIN_DIR = SCREENSHOT_ROOT / "admin"
PLAYER_DIR = SCREENSHOT_ROOT / "player"
THEMES_DIR = SCREENSHOT_ROOT / "themes"
UI_DIR = SCREENSHOT_ROOT / "ui_states"
ERROR_DIR = SCREENSHOT_ROOT / "errors"

LOG_FILE = BASE_DIR / "capture_log.txt"
MANIFEST_PATH = BASE_DIR / "screenshot_manifest.json"
COVERAGE_PATH = BASE_DIR / "coverage_report.json"
DOCX_PATH = BASE_DIR / "Prashnora_Documentation.docx"

FRONTEND_URL = os.environ.get("PRASHNORA_FRONTEND_URL", "http://localhost:4200").rstrip("/")
API_URL = os.environ.get("PRASHNORA_API_URL", "http://localhost:5000/api").rstrip("/")
WINDOW_WIDTH = 1440
WINDOW_HEIGHT = 900
MAX_FULL_PAGE_HEIGHT: int | None = None  # None = capture the entire page, no height cap.
AUTO_START_SERVICES = os.environ.get("PRASHNORA_NO_AUTOSTART", "").strip().lower() not in {"1", "true", "yes"}
AUTH_GAP = 1.0
QUIZ_READ_DELAY = (0.7, 1.4)
SUBMIT_DELAY = (4.2, 7.8)

STATUS_CAPTURED = "CAPTURED"
STATUS_NOT_IMPLEMENTED = "NOT IMPLEMENTED"
STATUS_BLOCKED_AUTH = "BLOCKED – AUTHENTICATION CONFIGURATION"
STATUS_BLOCKED_HUMAN = "BLOCKED – HUMAN VERIFICATION"
STATUS_FAILED = "FAILED"
STATUS_NOT_YET = "NOT YET CAPTURED"


# ---------------------------------------------------------------------------
# Credentials / local configuration
# ---------------------------------------------------------------------------

def load_env_file(path: Path) -> None:
    """Load KEY=VALUE pairs without overwriting variables already in the OS env."""
    if not path.exists():
        return
    try:
        lines = path.read_text(encoding="utf-8", errors="ignore").splitlines()
    except OSError:
        return
    for raw in lines:
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        if key and key not in os.environ:
            os.environ[key] = value


# Load backend/.env first (ADMIN_* fallback), then the local automation config.
load_env_file(PROJECT_ROOT / "backend" / ".env")
load_env_file(BASE_DIR / "automation.env")


def env(name: str, default: str | None = None) -> str | None:
    value = os.environ.get(name)
    return value if value not in (None, "") else default


class ConfigError(RuntimeError):
    """The script cannot authenticate or build the required fixture data."""


class HumanVerificationError(RuntimeError):
    """A CAPTCHA / human-verification challenge was found."""


class RateLimitError(RuntimeError):
    """The backend auth rate limit was reached."""


ADMIN_NAME = env("PRASHNORA_ADMIN_NAME") or env("ADMIN_NAME") or "Prof. Meera Joshi"
ADMIN_EMAIL = env("PRASHNORA_ADMIN_EMAIL") or env("ADMIN_EMAIL") or ""
ADMIN_PASSWORD = env("PRASHNORA_ADMIN_PASSWORD") or env("ADMIN_PASSWORD") or ""

PLAYER_DEFS: list[dict[str, Any]] = [
    {"key": "rahul", "name": "Rahul Sharma", "email": "rahul.sharma2004@gmail.com", "number": 1},
    {"key": "priya", "name": "Priya Patel", "email": "priya.patel.0306@gmail.com", "number": 2},
    {"key": "aman", "name": "Aman Verma", "email": "amanverma.cse@outlook.com", "number": 3},
    {"key": "neha", "name": "Neha Desai", "email": "neha.desai22@gmail.com", "number": 4},
]

PLAYERS: list[dict[str, Any]] = []
for _entry in PLAYER_DEFS:
    _player = dict(_entry)
    number = int(_player["number"])
    if number == 1:
        _player["email"] = (
            env("PRASHNORA_PLAYER_EMAIL")
            or env("PRASHNORA_PLAYER_1_EMAIL")
            or _player["email"]
        )
        _player["password"] = env("PRASHNORA_PLAYER_PASSWORD") or env("PRASHNORA_PLAYER_1_PASSWORD")
    else:
        _player["email"] = env(f"PRASHNORA_PLAYER_{number}_EMAIL") or _player["email"]
        _player["password"] = env(f"PRASHNORA_PLAYER_{number}_PASSWORD")
    PLAYERS.append(_player)

PLAYERS_BY_KEY = {player["key"]: player for player in PLAYERS}

QUIZ_SECRET_KEYS = {
    "ds": "PRASHNORA_QUIZ_DS_SECRET",
    "dbms": "PRASHNORA_QUIZ_DBMS_SECRET",
    "os": "PRASHNORA_QUIZ_OS_SECRET",
}
QUIZ_SECRETS = {key: env(env_name) for key, env_name in QUIZ_SECRET_KEYS.items()}

# The demo fixture text comes from the existing, proven Prashnora dataset.
QUIZZES: dict[str, dict[str, Any]] = {
    "ds": {
        "title": "Data Structures - Unit 2 Assessment",
        "slug": "ds-unit2-assessment",
        "description": (
            "Covers stacks, queues, linked lists and basic complexity analysis. "
            "Attempt once, no negative marking beyond 0.25 per wrong answer."
        ),
        "category": "Computer Science",
        "difficulty": "Intermediate",
        "duration": 12,
        "published": True,
        "questions": [
            {
                "text": "Which data structure follows the LIFO principle?",
                "options": ["Queue", "Stack", "Linked List", "Binary Tree"],
                "correct": 1,
                "explanation": "A stack removes the most recently inserted element first.",
            },
            {
                "text": (
                    "What is the worst-case time complexity of searching an element "
                    "in an unsorted array of n elements?"
                ),
                "options": ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
                "correct": 2,
                "explanation": "In the worst case every element has to be checked once.",
            },
            {
                "text": (
                    "In a singly linked list, which operation takes O(1) time if the "
                    "head pointer is known?"
                ),
                "options": [
                    "Insertion at the beginning",
                    "Deletion of the last node",
                    "Searching a value",
                    "Reversing the list",
                ],
                "correct": 0,
                "explanation": "Only the head pointer needs to change, no traversal is required.",
            },
            {
                "text": "Which of the following is used to implement a circular queue efficiently?",
                "options": [
                    "Array with modulo operator",
                    "Stack of integers",
                    "Binary search tree",
                    "Hash table",
                ],
                "correct": 0,
                "explanation": "The modulo operator wraps the rear and front indices back to the start.",
            },
            {
                "text": "What will be the postfix form of the expression (A + B) * C?",
                "options": ["AB+C*", "ABC+*", "A+BC*", "*+ABC"],
                "correct": 0,
                "explanation": (
                    "Operands come first, then the operator, so A and B are added "
                    "before multiplying with C."
                ),
            },
        ],
    },
    "dbms": {
        "title": "Database Management Systems - Normalization",
        "slug": "dbms-normalization-quiz",
        "description": "Functional dependencies and normal forms up to BCNF.",
        "category": "Computer Science",
        "difficulty": "Advanced",
        "duration": 15,
        "published": True,
        "questions": [
            {
                "text": (
                    "A relation R(A, B, C) has functional dependencies A -> B and "
                    "B -> C. Which normal form does R violate?"
                ),
                "options": ["1NF", "2NF", "3NF", "BCNF"],
                "correct": 2,
                "explanation": "B -> C is a transitive dependency through A, so R is in 2NF but not in 3NF.",
            },
            {
                "text": "Which condition causes a relation to violate BCNF?",
                "options": [
                    "A non-trivial functional dependency X -> Y where X is not a superkey.",
                    "Every determinant is a candidate key.",
                    "The relation has no multi-valued attributes.",
                    "Every non-key attribute depends on the full primary key.",
                ],
                "correct": 0,
                "explanation": "BCNF requires every determinant to be a superkey.",
            },
            {
                "text": (
                    "A relation Enroll(StudentID, CourseID, Instructor) has "
                    "CourseID -> Instructor. How should it be decomposed?"
                ),
                "options": [
                    "(StudentID, CourseID) and (CourseID, Instructor)",
                    "(StudentID, Instructor) and (CourseID, Instructor)",
                    "(StudentID) and (CourseID, Instructor)",
                    "(StudentID, CourseID, Instructor) and (StudentID, CourseID)",
                ],
                "correct": 0,
                "explanation": "Instructor depends on CourseID, so moving it to a separate relation removes the partial dependency.",
            },
        ],
    },
    "os": {
        "title": "Operating Systems - Process Scheduling",
        "slug": "os-process-scheduling",
        "description": "CPU scheduling algorithms and basic Gantt chart problems.",
        "category": "Computer Science",
        "difficulty": "Beginner",
        "duration": 10,
        "published": False,
        "questions": [
            {
                "text": (
                    "Which CPU scheduling algorithm gives the minimum average "
                    "waiting time for a fixed set of processes?"
                ),
                "options": [
                    "First Come First Serve",
                    "Shortest Job First",
                    "Round Robin",
                    "Priority Scheduling",
                ],
                "correct": 1,
                "explanation": "SJF always runs the shortest ready job first, which minimises the average waiting time.",
            },
            {
                "text": (
                    "In Round Robin scheduling, what happens when a process uses "
                    "its full time quantum?"
                ),
                "options": [
                    "It is terminated.",
                    "It moves to the back of the ready queue.",
                    "It gets the CPU again immediately.",
                    "It is moved to the waiting queue for I/O.",
                ],
                "correct": 1,
                "explanation": "Round Robin preempts the process and puts it at the end of the ready queue.",
            },
            {
                "text": "How is turnaround time calculated for a process?",
                "options": [
                    "Completion time - arrival time",
                    "Burst time - arrival time",
                    "Completion time + waiting time",
                    "Arrival time - burst time",
                ],
                "correct": 0,
                "explanation": "Turnaround time is the total time from arrival to completion.",
            },
        ],
    },
}

for _quiz_key, _quiz in QUIZZES.items():
    _quiz["secret"] = QUIZ_SECRETS.get(_quiz_key) or ""

QUIZ_CREATE_ORDER = ["dbms", "os", "ds"]  # DS last so it leads the dashboard
TARGET_SLUGS = {quiz["slug"] for quiz in QUIZZES.values()}

# Rahul: Q1 correct, Q2 wrong + marked for review, Q3 skipped, Q4 skipped, Q5 correct.
# With 2 points per question and -0.25 negative marking this is 3.75 / 10.
ATTEMPT_PLANS: dict[str, dict[str, Any]] = {
    # Rahul is the only player whose UI is screenshotted.
    "rahul": {"answers": [1, 1, None, None, 0], "capture": True},
    # Silent attempts populate a proper multi-player leaderboard without
    # taking any extra screenshots.
    "priya": {"answers": [1, 2, 0, 0, 0], "capture": False},
    "aman": {"answers": [1, 2, 1, 0, 1], "capture": False},
    "neha": {"answers": [1, 2, 0, 0, 1], "capture": False},
}


# ---------------------------------------------------------------------------
# Source route inventory (wildcard redirects and API routes intentionally excluded)
# ---------------------------------------------------------------------------

SOURCE_ROUTES: list[dict[str, Any]] = [
    {"path": "/", "component": "HomePageComponent", "category": "Public Pages", "auth_required": False},
    {"path": "/login", "component": "LoginPageComponent", "category": "Public Pages", "auth_required": False},
    {"path": "/register", "component": "RegisterPageComponent", "category": "Public Pages", "auth_required": False},
    {"path": "/dashboard", "component": "DashboardPageComponent", "category": "Admin/Player Pages", "auth_required": True},
    {"path": "/explore", "component": "ExplorePageComponent", "category": "Player Pages", "auth_required": True},
    {"path": "/profile", "component": "ProfilePageComponent", "category": "Player Pages", "auth_required": True},
    {"path": "/quiz/:id", "component": "QuizPlayPageComponent", "category": "Player Pages", "auth_required": True},
    {"path": "/attempts/:id/review", "component": "AttemptReviewPageComponent", "category": "Player Pages", "auth_required": True},
    {"path": "/admin/attempts/:id/review", "component": "AdminAttemptReviewPageComponent", "category": "Admin Pages", "auth_required": True},
    {"path": "/admin/leaderboard", "component": "AdminLeaderboardPageComponent", "category": "Admin Pages", "auth_required": True},
    {"path": "/admin/quizzes/new", "component": "QuizEditorPageComponent", "category": "Admin Pages", "auth_required": True},
    {"path": "/admin/quizzes/:id/edit", "component": "QuizEditorPageComponent", "category": "Admin Pages", "auth_required": True},
]


# ---------------------------------------------------------------------------
# Dynamic page registry (doc order)
# ---------------------------------------------------------------------------

def _page(
    key: str,
    name: str,
    route: str,
    category: str,
    folder: str,
    role: str,
    auth_required: bool,
    navigation_path: str,
    test_data: str,
    form_fields: list[str],
    actions: list[str],
    modals_states: list[str],
    filename: str | None,
    description: str,
    full_page: bool = False,
    status: str | None = None,
) -> dict[str, Any]:
    return {
        "key": key,
        "name": name,
        "route": route,
        "category": category,
        "folder": folder,
        "role": role,
        "auth_required": auth_required,
        "navigation_path": navigation_path,
        "test_data": test_data,
        "form_fields": form_fields,
        "actions": actions,
        "modals_states": modals_states,
        "filename": filename,
        "description": description,
        "full_page": full_page,
        "status": status or STATUS_NOT_YET,
        "capture": key,
    }


PAGE_REGISTRY: list[dict[str, Any]] = [
    # ---------------------------- Public Pages ----------------------------
    _page(
        "home", "Home / Landing Page", "/", "Public Pages", "public", "public", False,
        "Home", "Two published demo quizzes", [],
        ["Browse landing hero", "Open Login", "Open Register"],
        ["Logged-out landing", "Live published-quiz count"],
        "01_home.png",
        "Logged-out landing page showing the published quiz count and entry points.",
    ),
    _page(
        "register", "Player Registration Page", "/register", "Public Pages", "public", "public", False,
        "Home → Register", "Rahul Sharma, test email, masked password",
        ["name", "email", "password"],
        ["Fill name/email/password"],
        ["Registration form"],
        "02_register.png",
        "Registration form filled with the dedicated Rahul Sharma test account.",
    ),
    _page(
        "login", "Login Page", "/login", "Public Pages", "public", "admin/player", False,
        "Home → Login", "Admin email, masked password",
        ["email", "password"],
        ["Fill email/password", "Click Login"],
        ["Password visibility toggle", "Inline error state"],
        "03_login.png",
        "Login form filled with the configured admin account before submitting.",
    ),

    # ---------------------------- Admin Pages ----------------------------
    _page(
        "admin_dashboard", "Admin Dashboard Page", "/dashboard", "Admin Pages", "admin", "admin", True,
        "Admin login → Dashboard", "3 demo quizzes, 4 DS attempts",
        [],
        ["View stats", "View quiz library", "View recent attempts"],
        ["Full dashboard", "Control panel"],
        "04_admin_dashboard.png",
        "Admin dashboard with quiz inventory, recent attempts and publishing controls.",
        full_page=True,
    ),
    _page(
        "quiz_create", "Quiz Create Page", "/admin/quizzes/new", "Admin Pages", "admin", "admin", True,
        "Admin Dashboard → Create Quiz", "Data Structures quiz basics + Q1 + secret",
        ["title", "slug", "category", "difficulty", "durationInMinutes", "isPublished", "description", "answerKeySecret", "questionText", "options[4]", "correctOption", "points", "negativePoints", "explanation"],
        ["Fill basics", "Add questions", "Set correct answer", "Set secret", "Save Quiz"],
        ["Filled form", "Question builder", "Sticky Save bar"],
        "05_quiz_create.png",
        "Quiz Create form with basics, answer-key secret and the first question filled.",
        full_page=True,
    ),
    _page(
        "quiz_edit", "Quiz Edit Page", "/admin/quizzes/:id/edit", "Admin Pages", "admin", "admin", True,
        "Admin Dashboard → Quiz Library → Edit Quiz", "Operating Systems quiz (draft)",
        ["title", "slug", "category", "difficulty", "durationInMinutes", "isPublished", "description", "answerKeySecret"],
        ["Load existing quiz", "Inspect prefilled fields"],
        ["Prefilled form", "Draft status"],
        "06_quiz_edit.png",
        "Quiz Edit page loading the existing draft quiz with its prefilled form.",
    ),
    _page(
        "admin_attempt_review", "Admin Attempt Review", "/admin/attempts/:id/review", "Admin Pages", "admin", "admin", True,
        "Admin Dashboard → Recent Attempts → View Answers", "Rahul Sharma DS attempt, unlocked",
        [],
        ["Inspect every player answer", "Inspect correct answers", "Inspect explanations"],
        ["Correct/wrong/skipped badges", "Player selections", "Explanations", "Admin-only view"],
        "07_admin_attempt_review.png",
        "Full admin answer review for Rahul's attempt, including player answers and explanations.",
    ),
    _page(
        "leaderboard", "Admin Leaderboard", "/admin/leaderboard", "Admin Pages", "admin", "admin", True,
        "Admin Dashboard → Leaderboard", "4 DS attempts (Rahul, Priya, Aman, Neha)",
        [],
        ["View podium", "View best player", "View scorecard table"],
        ["Top-three podium", "Best player highlight", "Scorecard table"],
        "08_leaderboard.png",
        "Admin leaderboard with podium, best-player highlight and all four player scorecards.",
        full_page=True,
    ),
    _page(
        "admin_leaderboard_scorecard", "Leaderboard Scorecard with Answers", "/admin/leaderboard", "Admin Pages", "admin", "admin", True,
        "Admin Leaderboard → View Answers", "Rahul Sharma DS attempt, answer key unlocked",
        [],
        ["Open scorecard", "Inspect player answers and released answer key"],
        ["Scorecard modal", "Compact answer review"],
        "09_admin_leaderboard_scorecard.png",
        "Leaderboard scorecard modal opened with View Answers, showing the full player answer review.",
    ),
    _page(
        "delete_attempt_confirmation", "Delete Attempt Confirmation", "/dashboard", "Admin Pages", "admin", "admin", True,
        "Admin Dashboard → Recent Attempts → Delete", "Rahul Sharma attempt",
        [],
        ["Open native confirmation", "Dismiss without deleting"],
        ["Native delete confirmation"],
        "10_delete_attempt_confirmation.png",
        "Native confirmation shown before deleting an attempt, dismissed without deleting data.",
    ),
    _page(
        "lock_answers_confirmation", "Lock Answers Confirmation", "/dashboard", "Admin Pages", "admin", "admin", True,
        "Admin Dashboard → DS quiz → Lock Answers", "Unlocked DS answer key",
        [],
        ["Open native confirmation", "Dismiss without locking"],
        ["Native lock confirmation"],
        "11_lock_answers_confirmation.png",
        "Native confirmation shown before hiding the released DS answer key, dismissed safely.",
    ),
    _page(
        "delete_quiz_confirmation", "Delete Quiz Confirmation", "/dashboard", "Admin Pages", "admin", "admin", True,
        "Admin Dashboard → OS quiz → Delete", "Operating Systems draft quiz",
        [],
        ["Open native confirmation", "Dismiss without deleting"],
        ["Native quiz delete confirmation"],
        "12_delete_quiz_confirmation.png",
        "Native confirmation shown before deleting a demo quiz, dismissed without deleting data.",
    ),

    # ---------------------------- Player Pages ----------------------------
    _page(
        "explore", "Explore Quizzes Page", "/explore", "Player Pages", "player", "player", True,
        "Player Dashboard → Explore", "2 published quizzes",
        ["search", "difficulty", "sort"],
        ["Search", "Filter difficulty", "Sort", "Start Quiz"],
        ["Quiz cards", "Attempted badges"],
        "13_explore.png",
        "Explore page listing the published quizzes with filters and Start Quiz actions.",
    ),
    _page(
        "quiz_details", "Quiz Details Page", "(no separate route)", "Player Pages", "player", "player", True,
        "Explore → quiz card", "-", [], [], [],
        None,
        "Not implemented as a separate route; quiz cards open the quiz play page.",
        status=STATUS_NOT_IMPLEMENTED,
    ),
    _page(
        "player_dashboard", "Player Dashboard Page", "/dashboard", "Player Pages", "player", "player", True,
        "Player login → Dashboard", "Rahul, 1 DS attempt",
        [],
        ["View stats", "View available quizzes", "View attempt history"],
        ["Player hero", "Stat cards", "Available quizzes"],
        "14_player_dashboard.png",
        "Player dashboard after an attempt showing stats, quizzes and history.",
    ),
    _page(
        "quiz_attempt", "Quiz Attempt Page", "/quiz/:id", "Player Pages", "player", "player", True,
        "Explore → Data Structures quiz → Start Quiz", "DS Q1, Stack selected",
        [],
        ["Read question", "Select option", "Save & Next", "Mark for Review", "Submit Exam"],
        ["Exam topbar", "Timer", "Palette", "Question card"],
        "15_quiz_attempt.png",
        "Quiz attempt screen with selected answer, timer, palette and navigation controls.",
    ),
    _page(
        "quiz_submission", "Quiz Submission Confirmation", "/quiz/:id", "Player Pages", "player", "player", True,
        "Quiz Play → Submit Exam", "3 answered, 2 remaining",
        [],
        ["Review answered/remaining counts", "Confirm submit"],
        ["Submission confirmation modal"],
        "16_quiz_submission.png",
        "Submission confirmation modal shown before finalizing the attempt.",
    ),
    _page(
        "scorecard", "Attempt Scorecard", "/quiz/:id", "Player Pages", "player", "player", True,
        "Quiz Result → Scorecard", "Rahul DS attempt breakdown",
        [],
        ["Inspect per-question breakdown", "Close"],
        ["Scorecard modal"],
        "17_scorecard.png",
        "Saved-result scorecard modal with marks, correct/wrong/skipped counts and timing.",
    ),
    _page(
        "player_profile", "Player Profile Page", "/profile", "Player Pages", "player", "player", True,
        "Player Dashboard → Profile", "Rahul profile + stats",
        [],
        ["View profile hero", "View stats"],
        ["Profile hero", "Metric cards"],
        "18_player_profile.png",
        "Player profile hero and performance statistics after an attempt.",
    ),
    _page(
        "answer_review_unlocked", "Player Answer Review", "/attempts/:id/review", "Player Pages", "player", "player", True,
        "Profile → Attempt History → Review Answers", "Rahul DS attempt, answer key unlocked",
        [],
        ["See correct answers and explanations"],
        ["Unlocked review status", "Correct answer badges", "Explanations"],
        "19_answer_review.png",
        "Player answer review after admin unlock showing correct answers and explanations.",
    ),
    _page(
        "already_attempted", "Quiz Already Attempted Page", "/quiz/:id", "Player Pages", "player", "player", True,
        "Explore → Data Structures quiz (already attempted)", "Rahul DS attempt",
        [],
        ["Open the quiz again", "See the single-attempt restriction", "Open scorecard or answer review"],
        ["Already-attempted panel", "Attempted-quiz actions"],
        "20_already_attempted.png",
        "Already-attempted state shown when Rahul reopens a quiz he has already submitted.",
    ),
]

PAGES_BY_KEY: dict[str, dict[str, Any]] = {page["key"]: page for page in PAGE_REGISTRY}

EXPECTED_CAPTURE_KEYS = [page["key"] for page in PAGE_REGISTRY if page["filename"]]
ALL_KEYS = [page["key"] for page in PAGE_REGISTRY]


# ---------------------------------------------------------------------------
# Small utilities
# ---------------------------------------------------------------------------

def port_open(host: str, port: int, timeout: float = 1.0) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(timeout)
        return sock.connect_ex((host, port)) == 0


def http_ok(url: str, timeout: float = 5.0) -> bool:
    try:
        response = requests.get(url, timeout=timeout)
        return 200 <= response.status_code < 500
    except requests.RequestException:
        return False


def safe_text(value: Any) -> str:
    return str(value or "").strip()


# ---------------------------------------------------------------------------
# Capture engine
# ---------------------------------------------------------------------------

class PrashnoraCapture:
    def __init__(self, clean: bool = True) -> None:
        self.driver: webdriver.Chrome | None = None
        self.started_at = datetime.now().astimezone()
        self.finished_at: datetime | None = None
        self.statuses: dict[str, str] = {}
        self.details: dict[str, dict[str, Any]] = {}
        self.errors: list[dict[str, str]] = []
        self.tokens: dict[str, str] = {}
        self.quiz_ids: dict[str, str] = {}
        self.attempt_ids: dict[str, str] = {}
        self.auth_blocked = False
        self.player_auth_blocked = False
        self._alert_rect: dict[str, float] | None = None
        self.window_label = f"{WINDOW_WIDTH}x{WINDOW_HEIGHT}"

        self._prepare_directories(clean=clean)
        if clean:
            LOG_FILE.write_text("", encoding="utf-8")

        for page in PAGE_REGISTRY:
            self.statuses[page["key"]] = page.get("status", STATUS_NOT_YET)
            self.details[page["key"]] = {}

        self.log("=" * 78)
        self.log(
            "Prashnora desktop UI capture starting."
            if clean
            else "Prashnora targeted screenshot recapture starting."
        )
        self.log(f"Output root: {BASE_DIR}")
        self.log(f"Frontend: {FRONTEND_URL} | API: {API_URL}")
        self.log(f"Registered page/state entries: {len(PAGE_REGISTRY)} "
                 f"({len(EXPECTED_CAPTURE_KEYS)} screenshot files expected).")
        self.log("=" * 78)

    # ------------------------------------------------------------------ setup

    def _prepare_directories(self, clean: bool = True) -> None:
        for folder in (PUBLIC_DIR, ADMIN_DIR, PLAYER_DIR, THEMES_DIR, UI_DIR, ERROR_DIR):
            folder.mkdir(parents=True, exist_ok=True)
        if clean:
            # Remove only generated screenshots from the previous run.
            for folder in (PUBLIC_DIR, ADMIN_DIR, PLAYER_DIR, THEMES_DIR, UI_DIR, ERROR_DIR):
                for path in folder.glob("*.png"):
                    try:
                        path.unlink()
                    except OSError:
                        pass

    def log(self, message: str) -> None:
        stamp = datetime.now().strftime("%H:%M:%S")
        line = f"[{stamp}] {message}"
        print(line, flush=True)
        with LOG_FILE.open("a", encoding="utf-8") as handle:
            handle.write(line + "\n")

    def validate_config(self) -> None:
        missing: list[str] = []
        if not ADMIN_EMAIL:
            missing.append("PRASHNORA_ADMIN_EMAIL (or ADMIN_EMAIL in backend/.env)")
        if not ADMIN_PASSWORD:
            missing.append("PRASHNORA_ADMIN_PASSWORD (or ADMIN_PASSWORD in backend/.env)")
        for player in PLAYERS:
            if not player.get("password"):
                missing.append(
                    f"PRASHNORA_PLAYER_PASSWORD for {player['name']} "
                    f"(or PRASHNORA_PLAYER_{player['number']}_PASSWORD)"
                )
        for key, env_name in QUIZ_SECRET_KEYS.items():
            if not QUIZ_SECRETS.get(key):
                missing.append(env_name)
        if missing:
            raise ConfigError(
                "Missing local configuration: " + "; ".join(missing)
            )

    def ensure_services(self) -> None:
        self.log("Checking MongoDB, backend and frontend...")

        if not port_open("127.0.0.1", 27017):
            self.log("MongoDB is not listening on 27017; trying the Windows MongoDB service.")
            try:
                subprocess.run(
                    ["net", "start", "MongoDB"],
                    shell=True,
                    capture_output=True,
                    text=True,
                    timeout=60,
                )
            except Exception as exc:
                self.log(f"Could not start MongoDB automatically: {exc}")
            for _ in range(30):
                if port_open("127.0.0.1", 27017):
                    break
                time.sleep(1)
        self.log(f"MongoDB port open: {port_open('127.0.0.1', 27017)}")

        if not http_ok(f"{API_URL}/health"):
            if AUTO_START_SERVICES:
                self.log("Backend is down; starting `npm run dev` in a new console.")
                subprocess.Popen(
                    "npm run dev",
                    cwd=str(BACKEND_DIR),
                    shell=True,
                    env={**os.environ, "NODE_ENV": "development"},
                    creationflags=getattr(subprocess, "CREATE_NEW_CONSOLE", 0),
                )
            for _ in range(120):
                if http_ok(f"{API_URL}/health"):
                    break
                time.sleep(1)
        if not http_ok(f"{API_URL}/health"):
            raise RuntimeError(f"Backend health check failed: {API_URL}/health")
        self.log("Backend health check passed.")

        if not http_ok(FRONTEND_URL):
            if AUTO_START_SERVICES:
                self.log("Frontend is down; starting `npm start -- --port 4200` in a new console.")
                subprocess.Popen(
                    "npm.cmd start -- --port 4200",
                    cwd=str(FRONTEND_DIR),
                    shell=True,
                    env={**os.environ, "NG_CLI_ANALYTICS": "false"},
                    creationflags=getattr(subprocess, "CREATE_NEW_CONSOLE", 0),
                )
            for _ in range(180):
                if http_ok(FRONTEND_URL):
                    break
                time.sleep(1)
        if not http_ok(FRONTEND_URL):
            raise RuntimeError(f"Frontend is not reachable: {FRONTEND_URL}")
        self.log("Frontend health check passed.")

    def start_driver(self) -> None:
        self.log("Starting Chrome and maximizing the browser window...")
        options = Options()
        options.add_argument("--start-maximized")
        options.add_argument(f"--window-size={WINDOW_WIDTH},{WINDOW_HEIGHT}")
        options.add_argument("--window-position=0,0")
        options.add_argument("--disable-infobars")
        options.add_argument("--no-first-run")
        options.add_argument("--no-default-browser-check")
        options.add_argument("--disable-search-engine-choice-screen")
        options.add_argument("--disable-features=Translate,OptimizationHints,MediaRouter")
        options.add_argument("--hide-crash-restore-bubble")
        options.add_argument("--disable-notifications")
        options.add_experimental_option("excludeSwitches", ["enable-automation", "enable-logging"])
        options.add_experimental_option("useAutomationExtension", False)
        options.add_experimental_option(
            "prefs",
            {
                "credentials_enable_service": False,
                "profile.password_manager_enabled": False,
                "profile.password_manager_leak_detection": False,
            },
        )
        options.page_load_strategy = "normal"

        driver: webdriver.Chrome | None = None
        try:
            from webdriver_manager.chrome import ChromeDriverManager

            service = Service(ChromeDriverManager().install())
            driver = webdriver.Chrome(service=service, options=options)
            self.log("ChromeDriver supplied by webdriver-manager.")
        except Exception as exc:
            self.log(f"webdriver-manager unavailable or failed ({exc}); using Selenium Manager.")
            driver = webdriver.Chrome(options=options)

        driver.set_page_load_timeout(60)
        driver.maximize_window()
        time.sleep(0.6)
        driver.execute_cdp_cmd(
            "Page.addScriptToEvaluateOnNewDocument",
            {"source": "Object.defineProperty(navigator, 'webdriver', {get: () => undefined});"},
        )
        driver.implicitly_wait(0)
        self.driver = driver

        # Selenium starts on a blank `data:,` page where localStorage is not
        # available. Load the app origin before any session/token handling.
        driver.get(FRONTEND_URL)
        WebDriverWait(driver, 60).until(
            lambda d: d.execute_script("return document.readyState") == "complete"
        )
        time.sleep(0.5)

        viewport_width = driver.execute_script("return window.innerWidth")
        viewport_height = driver.execute_script("return window.innerHeight")
        self.window_label = f"maximized ({viewport_width}x{viewport_height} viewport)"
        self.log(
            f"Chrome ready. Window maximized; viewport "
            f"{viewport_width}x{viewport_height}."
        )

    def finish(self) -> None:
        self.finished_at = datetime.now().astimezone()
        self.log_summary()
        self.write_manifest()
        if self.driver is not None:
            try:
                self.driver.quit()
                self.log("Browser closed.")
            except Exception:
                pass
            self.driver = None

    # ------------------------------------------------------------------ manifest

    def build_manifest(self) -> dict[str, Any]:
        pages: list[dict[str, Any]] = []
        for spec in PAGE_REGISTRY:
            entry = dict(spec)
            entry.pop("capture", None)
            entry["file"] = (
                f"screenshots/{spec['folder']}/{spec['filename']}"
                if spec.get("filename")
                else None
            )
            entry["status"] = self.statuses.get(spec["key"], spec.get("status", STATUS_NOT_YET))
            entry.update(self.details.get(spec["key"], {}))
            pages.append(entry)

        counts = {status: 0 for status in (
            STATUS_CAPTURED,
            STATUS_FAILED,
            STATUS_BLOCKED_AUTH,
            STATUS_BLOCKED_HUMAN,
            STATUS_NOT_IMPLEMENTED,
            STATUS_NOT_YET,
        )}
        for page in pages:
            counts[page["status"]] = counts.get(page["status"], 0) + 1

        return {
            "generated_at": datetime.now().astimezone().isoformat(timespec="seconds"),
            "project": "Prashnora",
            "overview": "Quiz creation, publishing, attempts, scoring, review and leaderboard desktop UI.",
            "base_url": FRONTEND_URL,
            "api_url": API_URL,
            "browser": "Google Chrome (Selenium WebDriver)",
            "window": self.window_label,
            "full_page_max_height": (
                "unlimited" if MAX_FULL_PAGE_HEIGHT is None else MAX_FULL_PAGE_HEIGHT
            ),
            "started_at": self.started_at.isoformat(timespec="seconds"),
            "finished_at": (self.finished_at or datetime.now().astimezone()).isoformat(timespec="seconds"),
            "implemented_routes": SOURCE_ROUTES,
            "implemented_route_count": len(SOURCE_ROUTES),
            "pages": pages,
            "summary": {
                "registered_page_states": len(pages),
                "screenshot_files_expected": len(EXPECTED_CAPTURE_KEYS),
                "captured": counts.get(STATUS_CAPTURED, 0),
                "failed": counts.get(STATUS_FAILED, 0),
                "blocked_authentication": counts.get(STATUS_BLOCKED_AUTH, 0),
                "blocked_human_verification": counts.get(STATUS_BLOCKED_HUMAN, 0),
                "not_implemented": counts.get(STATUS_NOT_IMPLEMENTED, 0),
                "not_yet_captured": counts.get(STATUS_NOT_YET, 0),
                "errors": len(self.errors),
            },
            "capture_log": LOG_FILE.name,
            "docx": DOCX_PATH.name,
        }

    def write_manifest(self) -> None:
        try:
            MANIFEST_PATH.write_text(
                json.dumps(self.build_manifest(), indent=2, ensure_ascii=False),
                encoding="utf-8",
            )
        except Exception as exc:
            self.log(f"Could not write manifest: {exc}")

    def log_summary(self) -> None:
        manifest = self.build_manifest()
        summary = manifest["summary"]
        self.log("-" * 78)
        self.log(
            "Capture summary: "
            f"{summary['captured']} captured, "
            f"{summary['failed']} failed, "
            f"{summary['blocked_authentication']} blocked (auth), "
            f"{summary['blocked_human_verification']} blocked (human verification), "
            f"{summary['not_implemented']} not implemented, "
            f"{summary['not_yet_captured']} not yet captured."
        )
        self.log(f"Manifest: {MANIFEST_PATH.name}")
        self.log("-" * 78)

    def block_all(self, status: str, reason: str) -> None:
        for spec in PAGE_REGISTRY:
            key = spec["key"]
            if spec.get("status") == STATUS_NOT_IMPLEMENTED:
                continue
            if self.statuses.get(key) == STATUS_CAPTURED:
                continue
            self.statuses[key] = status
            self.details[key]["error"] = reason
        self.log(f"All remaining pages marked {status}: {reason}")
        self.write_manifest()

    def block_remaining_auth(self, reason: str) -> None:
        for spec in PAGE_REGISTRY:
            key = spec["key"]
            if spec.get("status") == STATUS_NOT_IMPLEMENTED:
                continue
            if self.statuses.get(key) != STATUS_NOT_YET:
                continue
            self.statuses[key] = STATUS_BLOCKED_AUTH
            self.details[key]["error"] = reason
        self.write_manifest()

    def set_many(self, keys: list[str] | None, status: str, error: str | None = None) -> None:
        for key in keys or []:
            if self.statuses.get(key) == STATUS_CAPTURED:
                continue
            self.statuses[key] = status
            if error:
                self.details[key]["error"] = error
            self.log(f"STATUS {key}: {status}" + (f" | {error}" if error else ""))
        self.write_manifest()

    # ------------------------------------------------------------------ wait / find

    def wait_stable(self, timeout: float = 25.0, extra: float = 0.5, toast: bool = True) -> None:
        assert self.driver is not None
        deadline = time.time() + timeout
        script = """
            const selectors = ['.skeleton', '.loading-overlay', '.loading-state',
                               '.button-spinner', '[aria-busy="true"]'];
            let nodes = selectors.flatMap((selector) =>
                Array.from(document.querySelectorAll(selector)));
            if (arguments[0]) {
                nodes = nodes.concat(Array.from(document.querySelectorAll('.toast')));
            }
            return nodes.some((el) => {
                const style = window.getComputedStyle(el);
                return style.display !== 'none' && style.visibility !== 'hidden'
                    && style.opacity !== '0' && el.getClientRects().length > 0;
            });
        """
        while time.time() < deadline:
            try:
                busy = bool(self.driver.execute_script(script, toast))
            except WebDriverException:
                busy = False
            if not busy:
                break
            time.sleep(0.25)
        else:
            self.log(f"wait_stable timed out after {timeout:.0f}s; continuing.")
        time.sleep(extra)

    def find(self, by: str, value: str, timeout: float = 25.0, visible: bool = True):
        assert self.driver is not None
        condition = (
            EC.visibility_of_element_located((by, value))
            if visible
            else EC.presence_of_element_located((by, value))
        )
        return WebDriverWait(self.driver, timeout).until(condition)

    def find_all(self, by: str, value: str):
        assert self.driver is not None
        return self.driver.find_elements(by, value)

    def wait_url(self, fragment: str, timeout: float = 30.0) -> None:
        assert self.driver is not None
        WebDriverWait(self.driver, timeout).until(EC.url_contains(fragment))

    def wait_enabled(self, element, timeout: float = 15.0) -> None:
        WebDriverWait(self.driver, timeout).until(lambda _: element.is_enabled())

    def wait_for_text(self, selector: str, text: str, timeout: float = 20.0) -> None:
        assert self.driver is not None
        WebDriverWait(self.driver, timeout).until(
            lambda d: text in (d.find_element(By.CSS_SELECTOR, selector).text or "")
        )

    def wait_count(self, selector: str, count: int, timeout: float = 20.0) -> None:
        assert self.driver is not None
        WebDriverWait(self.driver, timeout).until(
            lambda d: len(d.find_elements(By.CSS_SELECTOR, selector)) == count
        )

    def click(self, element) -> None:
        assert self.driver is not None
        self.driver.execute_script(
            "arguments[0].scrollIntoView({block: 'center', inline: 'nearest'});",
            element,
        )
        time.sleep(0.2)
        try:
            element.click()
        except (ElementClickInterceptedException, WebDriverException):
            self.driver.execute_script("arguments[0].click();", element)
        time.sleep(0.2)

    def type_value(self, element, value: str) -> None:
        value = "" if value is None else str(value)
        self.click(element)
        element.send_keys(Keys.CONTROL, "a")
        element.send_keys(Keys.DELETE)
        if value:
            element.send_keys(value)
        try:
            self.driver.execute_script(  # type: ignore[union-attr]
                "arguments[0].dispatchEvent(new Event('input', {bubbles: true}));"
                "arguments[0].dispatchEvent(new Event('change', {bubbles: true}));"
                "arguments[0].dispatchEvent(new Event('blur', {bubbles: true}));",
                element,
            )
        except WebDriverException:
            pass
        time.sleep(0.08)

    def set_value(self, element, value: str) -> None:
        assert self.driver is not None
        self.driver.execute_script(
            """
            const el = arguments[0];
            const value = arguments[1];
            const proto = el.tagName === 'TEXTAREA'
                ? window.HTMLTextAreaElement.prototype
                : window.HTMLInputElement.prototype;
            const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
            setter.call(el, value);
            el.dispatchEvent(new Event('input', {bubbles: true}));
            el.dispatchEvent(new Event('change', {bubbles: true}));
            el.dispatchEvent(new Event('blur', {bubbles: true}));
            """,
            element,
            "" if value is None else str(value),
        )
        time.sleep(0.05)

    def set_select(self, element, value: str) -> None:
        assert self.driver is not None
        self.driver.execute_script(
            """
            const el = arguments[0];
            el.value = arguments[1];
            el.dispatchEvent(new Event('input', {bubbles: true}));
            el.dispatchEvent(new Event('change', {bubbles: true}));
            el.dispatchEvent(new Event('blur', {bubbles: true}));
            """,
            element,
            value,
        )
        time.sleep(0.1)

    def set_checkbox(self, element, checked: bool) -> None:
        if bool(element.is_selected()) != bool(checked):
            self.click(element)
            time.sleep(0.2)

    def choose_radio(self, radio) -> None:
        assert self.driver is not None
        self.driver.execute_script("arguments[0].click();", radio)
        time.sleep(0.2)
        if not radio.is_selected():
            self.driver.execute_script("arguments[0].click();", radio)
            time.sleep(0.2)

    def button_by_text(self, text: str, scope=None):
        root = scope if scope is not None else self.driver
        return root.find_element(
            By.XPATH, f".//button[contains(normalize-space(.), '{text}')]"
        )

    def navigate(self, path: str) -> None:
        assert self.driver is not None
        url = FRONTEND_URL + (path if path.startswith("/") else "/" + path)
        self.driver.get(url)
        time.sleep(0.35)

    def current_token(self) -> str:
        assert self.driver is not None
        return (
            self.driver.execute_script("return localStorage.getItem('prashnora_token');")
            or ""
        )

    def _clear_session(self) -> None:
        assert self.driver is not None
        try:
            current_url = self.driver.current_url or ""
        except WebDriverException:
            current_url = ""
        # localStorage is unavailable on the initial `data:,` page.
        if not current_url.startswith(FRONTEND_URL):
            self.navigate("/")
        self.driver.execute_script(
            "localStorage.removeItem('prashnora_token');"
            "localStorage.removeItem('prashnora_user');"
        )

    def scroll_to(self, selector: str, offset: int = 90, block: str = "start") -> None:
        assert self.driver is not None
        element = self.find(By.CSS_SELECTOR, selector)
        self.scroll_to_element(element, offset=offset, block=block)

    def scroll_to_element(self, element, offset: int = 90, block: str = "start") -> None:
        assert self.driver is not None
        self.driver.execute_script(
            "arguments[0].scrollIntoView({block: arguments[1]});"
            "window.scrollBy(0, -arguments[2]);",
            element,
            block,
            offset,
        )
        time.sleep(0.45)

    # ------------------------------------------------------------------ screenshots

    def get_content_rect(self) -> dict[str, float]:
        assert self.driver is not None
        position = self.driver.get_window_position()
        metrics = self.driver.execute_script(
            """
            return {
              outerWidth: window.outerWidth,
              outerHeight: window.outerHeight,
              innerWidth: window.innerWidth,
              innerHeight: window.innerHeight,
              devicePixelRatio: window.devicePixelRatio || 1
            };
            """
        )
        outer_width = float(metrics["outerWidth"])
        outer_height = float(metrics["outerHeight"])
        inner_width = float(metrics["innerWidth"])
        inner_height = float(metrics["innerHeight"])
        dpr = float(metrics.get("devicePixelRatio") or 1)
        left = (float(position["x"]) + max(0.0, (outer_width - inner_width) / 2.0)) * dpr
        top = (float(position["y"]) + max(0.0, outer_height - inner_height)) * dpr
        return {
            "left": left,
            "top": top,
            "width": inner_width * dpr,
            "height": inner_height * dpr,
        }

    def capture_full_page(self, path: Path) -> tuple[int, int]:
        assert self.driver is not None
        metrics = self.driver.execute_cdp_cmd("Page.getLayoutMetrics", {})
        size = metrics.get("cssContentSize") or metrics.get("contentSize") or {}
        width = max(1, int(math.ceil(size.get("width", WINDOW_WIDTH))))
        height = max(1, int(math.ceil(size.get("height", WINDOW_HEIGHT))))
        result = self.driver.execute_cdp_cmd(
            "Page.captureScreenshot",
            {
                "format": "png",
                "fromSurface": True,
                "captureBeyondViewport": True,
                "clip": {"x": 0, "y": 0, "width": width, "height": height, "scale": 1},
            },
        )
        path.write_bytes(base64.b64decode(result["data"]))
        return width, height

    def capture_alert_screenshot(self, path: Path) -> None:
        if ImageGrab is None:
            raise RuntimeError("Pillow ImageGrab is unavailable; native dialog capture is not possible.")
        rect = self._alert_rect or self.get_content_rect()
        left = int(round(rect["left"]))
        top = int(round(rect["top"]))
        right = int(round(rect["left"] + rect["width"]))
        bottom = int(round(rect["top"] + rect["height"]))
        image = ImageGrab.grab(bbox=(left, top, right, bottom), all_screens=True)
        image.save(path)
        self.log(f"Saved native dialog screenshot {path.name} ({image.width}x{image.height}).")

    def _record_file(
        self,
        key: str,
        path: Path,
        mode: str,
        url: str | None = None,
        title: str | None = None,
    ) -> None:
        if not path.exists() or path.stat().st_size < 1024:
            raise RuntimeError(f"Screenshot was not written correctly: {path}")
        with Image.open(path) as image:
            width, height = image.size
        if width < 200 or height < 150:
            raise RuntimeError(f"Screenshot is unexpectedly small: {width}x{height}.")
        self.statuses[key] = STATUS_CAPTURED
        self.details[key] = {
            "captured_at": datetime.now().astimezone().isoformat(timespec="seconds"),
            "width": width,
            "height": height,
            "capture_mode": mode,
            "url": url or (self.driver.current_url if self.driver else ""),
            "page_title": title or (self.driver.title if self.driver else ""),
        }
        rel = path.relative_to(BASE_DIR).as_posix()
        self.log(f"CAPTURED {key} -> {rel} ({width}x{height}) {self.details[key]['url']}")
        self.write_manifest()

    def shot(
        self,
        key: str,
        mode: str = "full",
        wait_loading: bool = True,
        wait_toast: bool = True,
        settle: float = 0.5,
    ) -> None:
        assert self.driver is not None
        page = PAGES_BY_KEY[key]
        if not page.get("filename"):
            raise RuntimeError(f"Page '{key}' has no screenshot filename.")

        path = SCREENSHOT_ROOT / page["folder"] / page["filename"]
        if wait_loading:
            self.wait_stable(extra=settle, toast=wait_toast)
        else:
            time.sleep(settle)

        if mode == "full":
            self.driver.execute_script("window.scrollTo({top: 0, left: 0, behavior: 'instant'});")
            time.sleep(0.35)
            self.capture_full_page(path)
        else:
            if not self.driver.save_screenshot(str(path)):
                raise RuntimeError(f"WebDriver failed to save screenshot: {path}")
        self._record_file(key, path, mode if mode == "full" else "viewport")

    def shot_modal_full(
        self,
        key: str,
        selector: str = ".scorecard-modal",
        capture_width: float | None = None,
    ) -> None:
        """Capture the complete modal content, including internally scrolled parts."""
        assert self.driver is not None
        page = PAGES_BY_KEY[key]
        if not page.get("filename"):
            raise RuntimeError(f"Page '{key}' has no screenshot filename.")
        path = SCREENSHOT_ROOT / page["folder"] / page["filename"]

        self.wait_stable()
        self.find(By.CSS_SELECTOR, selector)
        if key == "admin_leaderboard_scorecard":
            self.find(By.CSS_SELECTOR, f"{selector} .review-question", timeout=25)
        else:
            self.find(By.CSS_SELECTOR, f"{selector} .result-panel", timeout=15)
        time.sleep(0.4)
        self.driver.execute_script(
            "window.scrollTo({top: 0, left: 0, behavior: 'instant'});"
        )
        time.sleep(0.2)

        metrics = self.driver.execute_script(
            """
            const modal = document.querySelector(arguments[0]);
            const captureWidth = arguments[1];
            if (!modal) return null;
            const overlay = modal.closest('.scorecard-overlay');
            const prev = {
              modalMaxHeight: modal.style.maxHeight,
              modalOverflowY: modal.style.overflowY,
              modalWidth: modal.style.width,
              overlayPosition: overlay ? overlay.style.position : '',
              overlayDisplay: overlay ? overlay.style.display : '',
              overlayPadding: overlay ? overlay.style.padding : ''
            };
            modal.style.maxHeight = 'none';
            modal.style.overflowY = 'visible';
            if (captureWidth) {
              modal.style.width = captureWidth + 'px';
            }
            if (overlay) {
              overlay.style.position = 'static';
              overlay.style.display = 'block';
              overlay.style.padding = '1rem';
            }
            const rect = modal.getBoundingClientRect();
            return {
              prev,
              rect: {
                x: rect.left + window.scrollX,
                y: rect.top + window.scrollY,
                width: rect.width,
                height: rect.height
              }
            };
            """,
            selector,
            capture_width,
        )
        if not metrics:
            raise RuntimeError(f"Modal not found for full capture: {selector}")

        rect = metrics["rect"]
        try:
            result = self.driver.execute_cdp_cmd(
                "Page.captureScreenshot",
                {
                    "format": "png",
                    "fromSurface": True,
                    "captureBeyondViewport": True,
                    "clip": {
                        "x": float(rect["x"]),
                        "y": float(rect["y"]),
                        "width": float(rect["width"]),
                        "height": float(rect["height"]),
                        "scale": 1,
                    },
                },
            )
            path.write_bytes(base64.b64decode(result["data"]))
        finally:
            self.driver.execute_script(
                """
                const modal = document.querySelector(arguments[0]);
                const prev = arguments[1];
                if (modal) {
                  modal.style.maxHeight = prev.modalMaxHeight;
                  modal.style.overflowY = prev.modalOverflowY;
                  modal.style.width = prev.modalWidth;
                  const overlay = modal.closest('.scorecard-overlay');
                  if (overlay) {
                    overlay.style.position = prev.overlayPosition;
                    overlay.style.display = prev.overlayDisplay;
                    overlay.style.padding = prev.overlayPadding;
                  }
                }
                """,
                selector,
                metrics["prev"],
            )
            time.sleep(0.3)
        self._record_file(key, path, "modal-full")

    def alert_shot(self, key: str, url: str, title: str) -> None:
        page = PAGES_BY_KEY[key]
        path = SCREENSHOT_ROOT / page["folder"] / page["filename"]
        self.capture_alert_screenshot(path)
        self._record_file(key, path, "native-dialog", url=url, title=title)

    def error_shot(self, step_name: str) -> None:
        if self.driver is None:
            return
        safe = re.sub(r"[^a-zA-Z0-9_-]+", "_", step_name).strip("_")[:60]
        path = ERROR_DIR / f"error_{len(self.errors) + 1:02d}_{safe}.png"
        try:
            path.write_bytes(self.driver.get_screenshot_as_png())
            self.log(f"Saved error screenshot {path.relative_to(BASE_DIR).as_posix()}.")
        except Exception:
            self.log(f"Could not save an error screenshot for {step_name}.")
        try:
            self.log(f"ERROR PAGE | url: {self.driver.current_url} | title: {self.driver.title}")
        except Exception:
            pass

    def step(self, name: str, action: Callable[[], Any], keys: list[str] | None = None) -> bool:
        self.log(f"STEP start: {name}")
        try:
            action()
            self.log(f"STEP done: {name}")
            return True
        except HumanVerificationError as exc:
            self.auth_blocked = True
            self.player_auth_blocked = True
            self.errors.append({"step": name, "status": STATUS_BLOCKED_HUMAN, "error": str(exc)})
            self.set_many(keys, STATUS_BLOCKED_HUMAN, str(exc))
            self.log(f"STEP blocked by human verification: {name}: {exc}")
            self.error_shot(name)
            return False
        except RateLimitError as exc:
            self.auth_blocked = True
            self.player_auth_blocked = True
            self.errors.append({"step": name, "status": STATUS_FAILED, "error": str(exc)})
            self.set_many(keys, STATUS_FAILED, str(exc))
            self.log(f"STEP hit the auth rate limit: {name}: {exc}")
            self.error_shot(name)
            return False
        except ConfigError as exc:
            self.errors.append({"step": name, "status": STATUS_BLOCKED_AUTH, "error": str(exc)})
            self.set_many(keys, STATUS_BLOCKED_AUTH, str(exc))
            self.log(f"STEP blocked by config/auth: {name}: {exc}")
            self.error_shot(name)
            return False
        except Exception as exc:
            self.errors.append({"step": name, "status": STATUS_FAILED, "error": str(exc)})
            self.set_many(keys, STATUS_FAILED, str(exc))
            self.log(f"STEP failed: {name}: {exc}")
            self.log(traceback.format_exc())
            self.error_shot(name)
            return False

    # ------------------------------------------------------------------ API

    def api_get(self, path: str, token: str) -> dict[str, Any]:
        response = requests.get(
            f"{API_URL}{path}",
            headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
            timeout=20,
        )
        response.raise_for_status()
        return response.json()

    def api_delete(self, path: str, token: str) -> None:
        response = requests.delete(
            f"{API_URL}{path}",
            headers={"Authorization": f"Bearer {token}"},
            timeout=20,
        )
        response.raise_for_status()

    # ------------------------------------------------------------------ auth

    def detect_human_verification(self) -> None:
        assert self.driver is not None
        found = self.driver.execute_script(
            """
            const selector = "iframe[src*='captcha'], iframe[title*='challenge'], "
                + "#challenge-form, .g-recaptcha, .h-captcha";
            if (document.querySelector(selector)) return true;
            const text = (document.body && document.body.innerText) || "";
            return /verify you are human|i'm not a robot|complete the captcha/i.test(text);
            """
        )
        if found:
            raise HumanVerificationError(
                "A CAPTCHA / human-verification challenge is present. "
                "Complete it manually once, then rerun the script."
            )

    def _auth_submit(self, expect_path: str = "/dashboard") -> tuple[bool, str]:
        assert self.driver is not None
        button = self.find(By.CSS_SELECTOR, "button[type='submit']")
        self.wait_enabled(button)
        self.click(button)
        deadline = time.time() + 35
        while time.time() < deadline:
            if expect_path in (self.driver.current_url or ""):
                return True, ""
            errors = [
                item
                for item in self.find_all(By.CSS_SELECTOR, "p.error[role='alert']")
                if item.is_displayed()
            ]
            if errors:
                return False, errors[0].text.strip()
            time.sleep(0.25)
        return False, "Timed out waiting for the auth response."

    def try_login(
        self,
        user_key: str,
        email: str,
        password: str,
        capture_key: str | None = None,
    ) -> tuple[bool, str]:
        assert self.driver is not None
        self._clear_session()
        self.navigate("/login")
        self.find(By.CSS_SELECTOR, "input[formcontrolname='email']")
        self.detect_human_verification()
        self.type_value(self.find(By.CSS_SELECTOR, "input[formcontrolname='email']"), email)
        self.type_value(
            self.find(By.CSS_SELECTOR, "input[formcontrolname='password']"), password
        )
        time.sleep(0.35)
        if capture_key:
            self.shot(capture_key)
        ok, message = self._auth_submit()
        if ok:
            self.wait_stable()
            self.tokens[user_key] = self.current_token()
            self.log(f"Logged in: {user_key}.")
            time.sleep(AUTH_GAP)
            return True, ""
        self.log(f"Login attempt did not succeed for {user_key}: {message}")
        if "too many" in message.lower() or "rate limit" in message.lower():
            raise RateLimitError(
                "The auth rate limit was reached (30 requests / 10 minutes / IP). "
                "Wait for the window to reset and rerun."
            )
        return False, message

    def login_required(
        self,
        user_key: str,
        email: str,
        password: str,
        capture_key: str | None = None,
    ) -> None:
        ok, message = self.try_login(user_key, email, password, capture_key=capture_key)
        if ok:
            return
        if user_key == "admin":
            self.auth_blocked = True
        else:
            self.player_auth_blocked = True
        raise ConfigError(
            f"Could not log in {user_key}. Check the configured email/password. "
            f"Server message: {message or 'unknown error'}"
        )

    def register_player(self, player_key: str, capture_key: str | None = None) -> tuple[bool, str]:
        assert self.driver is not None
        player = PLAYERS_BY_KEY[player_key]
        self._clear_session()
        self.navigate("/register")
        self.find(By.CSS_SELECTOR, "input[formcontrolname='name']")
        self.detect_human_verification()
        self.type_value(
            self.find(By.CSS_SELECTOR, "input[formcontrolname='name']"), player["name"]
        )
        self.type_value(
            self.find(By.CSS_SELECTOR, "input[formcontrolname='email']"), player["email"]
        )
        self.type_value(
            self.find(By.CSS_SELECTOR, "input[formcontrolname='password']"),
            player["password"] or "",
        )
        time.sleep(0.35)
        if capture_key:
            self.shot(capture_key)
        ok, message = self._auth_submit()
        if ok:
            self.wait_stable()
            self.tokens[player_key] = self.current_token()
            self.log(f"Registered player: {player['name']}.")
            time.sleep(AUTH_GAP)
            return True, ""
        self.log(
            f"Registration did not complete for {player['name']}: {message}. "
            "Trying the existing-account login path."
        )
        return self.try_login(player_key, player["email"], player["password"] or "")

    def ensure_player(
        self,
        player_key: str,
        prefer_register: bool = False,
        capture_key: str | None = None,
    ) -> None:
        if prefer_register:
            ok, message = self.register_player(player_key, capture_key=capture_key)
        else:
            ok, message = self.try_login(
                player_key,
                PLAYERS_BY_KEY[player_key]["email"],
                PLAYERS_BY_KEY[player_key]["password"] or "",
            )
            if ok:
                self.logout()
                return
            ok, message = self.register_player(player_key, capture_key=capture_key)
        if not ok:
            self.player_auth_blocked = True
            raise ConfigError(
                f"Could not prepare the test player {player_key}: {message or 'unknown error'}"
            )
        self.logout()

    def open_player_session(self, player_key: str) -> None:
        """Log the dedicated player in, registering the account only if it is new."""
        player = PLAYERS_BY_KEY[player_key]
        ok, message = self.try_login(
            player_key, player["email"], player["password"] or ""
        )
        if ok:
            return
        ok, message = self.register_player(player_key)
        if not ok:
            self.player_auth_blocked = True
            raise ConfigError(
                f"Could not open the test player session {player_key}: "
                f"{message or 'unknown error'}"
            )

    def capture_register_form(self) -> None:
        """Show the registration form filled with Rahul's test data; do not submit."""
        assert self.driver is not None
        player = PLAYERS_BY_KEY["rahul"]
        self._clear_session()
        self.navigate("/register")
        self.find(By.CSS_SELECTOR, "input[formcontrolname='name']")
        self.detect_human_verification()
        self.type_value(
            self.find(By.CSS_SELECTOR, "input[formcontrolname='name']"), player["name"]
        )
        self.type_value(
            self.find(By.CSS_SELECTOR, "input[formcontrolname='email']"), player["email"]
        )
        self.type_value(
            self.find(By.CSS_SELECTOR, "input[formcontrolname='password']"),
            player["password"] or "",
        )
        time.sleep(0.35)
        self.shot("register")
        self._clear_session()

    def logout(self) -> None:
        assert self.driver is not None
        try:
            buttons = self.find_all(
                By.XPATH, "//header//button[contains(normalize-space(.), 'Logout')]"
            )
            if buttons:
                self.click(buttons[0])
                try:
                    WebDriverWait(self.driver, 15).until(
                        lambda d: d.execute_script("return location.pathname") == "/"
                    )
                except TimeoutException:
                    self._clear_session()
                    self.navigate("/")
            else:
                self._clear_session()
                self.navigate("/")
            self.wait_stable(extra=0.5)
            self.log("Logged out.")
        except Exception as exc:
            self.log(f"Logout encountered an issue ({exc}); clearing the local session.")
            self._clear_session()
            self.navigate("/")

    def set_theme(self, theme: str) -> None:
        assert self.driver is not None
        for _ in range(4):
            current = self.driver.execute_script(
                "return document.documentElement.getAttribute('data-theme') || 'light';"
            )
            if current == theme:
                time.sleep(0.3)
                return
            buttons = self.find_all(By.CSS_SELECTOR, ".nav button.icon-button[aria-label*='theme']")
            if not buttons:
                buttons = self.find_all(By.CSS_SELECTOR, "header button.icon-button")
            if not buttons:
                raise RuntimeError("Theme toggle button was not found.")
            self.click(buttons[0])
            time.sleep(0.4)
        current = self.driver.execute_script(
            "return document.documentElement.getAttribute('data-theme') || 'light';"
        )
        if current != theme:
            raise RuntimeError(f"Could not switch the theme to {theme} (current: {current}).")
        time.sleep(0.3)

    # ------------------------------------------------------------------ fixtures

    def reset_demo_quizzes(self) -> None:
        token = self.tokens.get("admin") or self.current_token()
        if not token:
            raise RuntimeError("No admin token is available to reset the demo quizzes.")
        data = self.api_get("/quizzes?scope=all", token)
        deleted = 0
        for quiz in data.get("quizzes", []):
            if quiz.get("slug") in TARGET_SLUGS:
                self.api_delete(f"/quizzes/{quiz['_id']}", token)
                deleted += 1
                self.log(f"Deleted old demo quiz: {quiz.get('title')} ({quiz.get('slug')}).")
        self.log(f"Demo quiz reset complete; deleted {deleted} quiz(zes) and their attempts.")
        time.sleep(0.8)

    def refresh_quiz_ids(self, token: str | None = None) -> None:
        token = token or self.tokens.get("admin") or self.current_token()
        data = self.api_get("/quizzes?scope=all", token)
        self.quiz_ids.clear()
        for quiz in data.get("quizzes", []):
            if quiz.get("slug") in TARGET_SLUGS:
                self.quiz_ids[quiz["slug"]] = quiz["_id"]
        self.log(f"Quiz ids refreshed for {len(self.quiz_ids)} demo quiz(zes).")

    def fill_basics(self, quiz: dict[str, Any]) -> None:
        self.set_value(self.find(By.CSS_SELECTOR, "input[formcontrolname='title']"), quiz["title"])
        self.set_value(self.find(By.CSS_SELECTOR, "input[formcontrolname='slug']"), quiz["slug"])
        self.set_value(self.find(By.CSS_SELECTOR, "input[formcontrolname='category']"), quiz["category"])
        self.set_select(
            self.find(By.CSS_SELECTOR, "select[formcontrolname='difficulty']"),
            quiz["difficulty"],
        )
        self.set_value(
            self.find(By.CSS_SELECTOR, "input[formcontrolname='durationInMinutes']"),
            str(quiz["duration"]),
        )
        self.set_checkbox(
            self.find(By.CSS_SELECTOR, "input[formcontrolname='isPublished']"),
            bool(quiz["published"]),
        )
        self.set_value(
            self.find(By.CSS_SELECTOR, "textarea[formcontrolname='description']"),
            quiz["description"],
        )
        time.sleep(0.2)

    def fill_question_card(self, card, question: dict[str, Any]) -> None:
        self.set_value(
            card.find_element(By.CSS_SELECTOR, "input[formcontrolname='questionText']"),
            question["text"],
        )
        self.set_value(
            card.find_element(By.CSS_SELECTOR, "textarea[formcontrolname='explanation']"),
            question["explanation"],
        )
        self.set_value(card.find_element(By.CSS_SELECTOR, "input[formcontrolname='points']"), "2")
        self.set_value(
            card.find_element(By.CSS_SELECTOR, "input[formcontrolname='negativePoints']"),
            "0.25",
        )
        option_inputs = card.find_elements(By.CSS_SELECTOR, ".option-row input[type='text']")
        if len(option_inputs) != 4:
            raise RuntimeError(f"Expected 4 option inputs, found {len(option_inputs)}.")
        for option_input, option_text in zip(option_inputs, question["options"]):
            self.set_value(option_input, option_text)
        radios = card.find_elements(By.CSS_SELECTOR, ".option-row input[type='radio']")
        if len(radios) != 4:
            raise RuntimeError(f"Expected 4 answer radios, found {len(radios)}.")
        self.choose_radio(radios[question["correct"]])
        if not radios[question["correct"]].is_selected():
            raise RuntimeError("Could not select the correct answer option.")
        time.sleep(0.15)

    def add_question_card(self):
        before = len(self.find_all(By.CSS_SELECTOR, "article.question-card"))
        add_button = self.find(By.CSS_SELECTOR, ".questions-section .question-summary button")
        self.click(add_button)
        WebDriverWait(self.driver, 10).until(  # type: ignore[arg-type]
            lambda d: len(d.find_elements(By.CSS_SELECTOR, "article.question-card")) > before
        )
        time.sleep(0.25)
        return self.find_all(By.CSS_SELECTOR, "article.question-card")[-1]

    def fill_questions(self, quiz: dict[str, Any], start_index: int = 0) -> None:
        target = len(quiz["questions"])
        while len(self.find_all(By.CSS_SELECTOR, "article.question-card")) < target:
            self.add_question_card()
        cards = self.find_all(By.CSS_SELECTOR, "article.question-card")
        if len(cards) != target:
            raise RuntimeError(f"Expected {target} question cards, found {len(cards)}.")
        for index in range(start_index, target):
            self.log(f"Filling question {index + 1}/{target} for {quiz['title']}.")
            self.fill_question_card(cards[index], quiz["questions"][index])

    def create_quiz(self, quiz_key: str, capture: bool = False) -> None:
        quiz = QUIZZES[quiz_key]
        self.navigate("/admin/quizzes/new")
        self.find(By.CSS_SELECTOR, ".editor-form")
        self.wait_stable()

        self.fill_basics(quiz)
        secret = self.find(By.CSS_SELECTOR, "input[formcontrolname='answerKeySecret']")
        self.set_value(secret, quiz["secret"])
        self.log(f"{quiz_key}: basics and masked answer-key secret filled.")

        if capture:
            # One fully filled question makes the create page meaningful.
            first_card = self.find_all(By.CSS_SELECTOR, "article.question-card")[0]
            self.fill_question_card(first_card, quiz["questions"][0])
            time.sleep(0.4)
            self.shot("quiz_create")
            self.fill_questions(quiz, start_index=1)
        else:
            self.fill_questions(quiz)

        button = self.find(By.CSS_SELECTOR, ".builder-submit-bar button[type='submit']")
        self.wait_enabled(button, timeout=20)
        self.click(button)
        try:
            self.wait_url("/dashboard", timeout=45)
        except TimeoutException:
            errors = [
                item.text.strip()
                for item in self.find_all(By.CSS_SELECTOR, ".submit-errors .error")
                if item.is_displayed()
            ]
            message = " | ".join(errors) or "Save did not navigate to the dashboard."
            raise RuntimeError(f"Could not save quiz '{quiz['title']}': {message}")
        self.wait_stable()
        self.refresh_quiz_ids()
        self.log(f"Saved quiz: {quiz['title']}.")
        time.sleep(0.6)

    # ------------------------------------------------------------------ quiz play

    def wait_for_question(self, number: int) -> None:
        assert self.driver is not None
        WebDriverWait(self.driver, 25).until(
            lambda d: f"Question {number} of"
            in d.find_element(By.CSS_SELECTOR, ".question-counter").text
        )
        time.sleep(0.4)

    def find_explore_card(self, title: str):
        for card in self.find_all(By.CSS_SELECTOR, "article.explore-card"):
            headings = card.find_elements(By.CSS_SELECTOR, "h3")
            if headings and headings[0].text.strip() == title:
                return card
        raise NoSuchElementException(f"Explore card not found: {title}")

    def open_quiz_from_explore(self, title: str) -> None:
        card = self.find_explore_card(title)
        start = card.find_element(By.CSS_SELECTOR, "a.primary-button")
        self.click(start)
        self.wait_url("/quiz/", timeout=30)
        try:
            self.find(By.CSS_SELECTOR, ".question-card", timeout=30)
        except TimeoutException:
            if self.find_all(By.CSS_SELECTOR, ".already-attempted-panel"):
                raise RuntimeError(
                    f"Quiz '{title}' is already attempted for this player; reset did not clear it."
                )
            raise
        self.wait_stable()

    def select_option_by_text(self, text: str) -> None:
        assert self.driver is not None
        for label in self.find_all(By.CSS_SELECTOR, ".options-list .option-card"):
            spans = label.find_elements(By.CSS_SELECTOR, "span")
            label_text = spans[0].text.strip() if spans else label.text.strip()
            if label_text == text:
                self.click(label)
                time.sleep(0.25)
                radio = label.find_element(By.CSS_SELECTOR, "input[type='radio']")
                if not radio.is_selected():
                    self.driver.execute_script("arguments[0].click();", radio)
                    time.sleep(0.2)
                return
        raise NoSuchElementException(f"Option not found: {text}")

    def get_attempt_id(self, player_key: str, quiz_key: str = "ds") -> str:
        quiz_id = self.quiz_ids.get(QUIZZES[quiz_key]["slug"])
        token = self.tokens.get(player_key) or self.current_token()
        data = self.api_get("/attempts/me/history", token)
        for attempt in data.get("attempts", []):
            quiz = attempt.get("quiz") or {}
            if quiz.get("_id") == quiz_id:
                return attempt["_id"]
        raise RuntimeError(f"Attempt id not found for {player_key}.")

    def attempt_quiz(self, player_key: str, quiz_key: str = "ds") -> None:
        plan = ATTEMPT_PLANS[player_key]
        quiz = QUIZZES[quiz_key]
        answers = plan["answers"]
        capture = bool(plan.get("capture"))

        if not self.find_all(By.CSS_SELECTOR, "article.explore-card"):
            self.navigate("/explore")
            self.find(By.CSS_SELECTOR, "article.explore-card")
            self.wait_stable()
        self.open_quiz_from_explore(quiz["title"])
        self.wait_for_question(1)
        self.log(f"{player_key}: started '{quiz['title']}'.")

        for index, answer in enumerate(answers):
            number = index + 1
            self.wait_for_question(number)
            if answer is not None:
                option_text = quiz["questions"][index]["options"][answer]
                self.log(f"{player_key}: Q{number} selecting a configured option.")
                self.select_option_by_text(option_text)
            else:
                self.log(f"{player_key}: Q{number} intentionally skipped.")
            time.sleep(random.uniform(*QUIZ_READ_DELAY))

            if capture and index == 0:
                # One full-page screenshot of the attempt page, from the top.
                self.shot("quiz_attempt")

            self.click(self.find(By.CSS_SELECTOR, ".question-controls .primary-button"))
            time.sleep(0.5)

        submit_delay = random.uniform(*SUBMIT_DELAY)
        self.log(f"{player_key}: waiting {submit_delay:.1f}s on the final question before submit.")
        time.sleep(submit_delay)
        self.scroll_to(".submit-button", offset=120)
        self.click(self.find(By.CSS_SELECTOR, ".submit-button"))
        self.find(By.CSS_SELECTOR, ".confirm-modal")
        time.sleep(0.5)
        if capture:
            self.shot("quiz_submission")
        self.click(self.find(By.CSS_SELECTOR, ".confirm-actions button.primary-button"))
        self.find(By.CSS_SELECTOR, ".result-panel", timeout=35)
        self.wait_stable()

        if capture:
            scorecard_button = self.find(
                By.XPATH,
                "//div[contains(@class,'result-actions')]//button[contains(., 'Scorecard')]",
            )
            self.click(scorecard_button)
            self.find(By.CSS_SELECTOR, ".scorecard-modal")
            time.sleep(0.5)
            self.shot_modal_full("scorecard")
            self.click(self.find(By.CSS_SELECTOR, ".scorecard-close"))
            time.sleep(0.4)
            self.capture_already_attempted(player_key, quiz_key)

        attempt_id = self.get_attempt_id(player_key)
        self.attempt_ids[player_key] = attempt_id
        self.log(f"{player_key}: attempt saved ({attempt_id}).")

    def capture_already_attempted(self, player_key: str = "rahul", quiz_key: str = "ds") -> None:
        assert self.driver is not None
        quiz_id = self.quiz_ids.get(QUIZZES[quiz_key]["slug"])
        if not quiz_id:
            raise RuntimeError(f"Quiz id not found for {quiz_key}.")
        self.navigate(f"/quiz/{quiz_id}")
        panel = self.find(By.CSS_SELECTOR, ".already-attempted-panel", timeout=30)
        self.wait_stable()
        self.scroll_to_element(panel, offset=40)
        self.shot("already_attempted")
        self.log(f"{player_key}: captured the already-attempted state for {quiz_key}.")

    # ------------------------------------------------------------------ explore / states

    def capture_loading_state(self) -> None:
        assert self.driver is not None
        # The app is already loaded. Navigate in-app so only the delayed API
        # request is affected; the Angular bundles are never re-downloaded.
        self.navigate("/dashboard")
        self.find(By.CSS_SELECTOR, ".dashboard-hero")
        self.wait_stable()
        self.driver.execute_cdp_cmd("Network.enable", {})
        try:
            self.driver.execute_cdp_cmd(
                "Network.emulateNetworkConditions",
                {
                    "offline": False,
                    "latency": 3000,
                    "downloadThroughput": -1,
                    "uploadThroughput": -1,
                    "connectionType": "cellular3g",
                },
            )
            explore_link = self.find(
                By.XPATH,
                "//header//nav//a[contains(normalize-space(.), 'Explore')]",
            )
            self.click(explore_link)
            self.wait_url("/explore", timeout=15)
            self.find(By.CSS_SELECTOR, ".explore-grid .skeleton", timeout=10)
            time.sleep(0.2)
            self.shot("loading_state", wait_loading=False, wait_toast=False, settle=0.1)
        finally:
            try:
                self.driver.execute_cdp_cmd(
                    "Network.emulateNetworkConditions",
                    {
                        "offline": False,
                        "latency": 0,
                        "downloadThroughput": -1,
                        "uploadThroughput": -1,
                        "connectionType": "none",
                    },
                )
                self.driver.execute_cdp_cmd("Network.disable", {})
            except WebDriverException:
                pass
        self.find(By.CSS_SELECTOR, "article.explore-card", timeout=30)
        self.wait_stable()

    def capture_empty_state(self) -> None:
        assert self.driver is not None
        self.find(By.CSS_SELECTOR, "article.explore-card")
        search = self.find(
            By.CSS_SELECTOR, "input[placeholder='Search by title, category or description...']"
        )
        self.set_value(search, "Cyber Security")
        time.sleep(0.4)
        self.find(By.CSS_SELECTOR, ".explore-empty")
        self.scroll_to(".explore-controls")
        time.sleep(0.3)
        self.shot("empty_state")
        clear = self.find_all(By.XPATH, "//button[contains(normalize-space(.), 'Clear filters')]")
        if clear:
            self.click(clear[0])
        else:
            self.set_value(search, "")
        self.wait_stable()

    # ------------------------------------------------------------------ admin dashboard

    def find_quiz_card(self, title: str):
        for card in self.find_all(By.CSS_SELECTOR, ".dashboard-quiz-card"):
            headings = card.find_elements(By.CSS_SELECTOR, "h3")
            if headings and headings[0].text.strip() == title:
                return card
        raise NoSuchElementException(f"Dashboard quiz card not found: {title}")

    def dashboard_card_text(self, title: str) -> str:
        """Read a quiz card's text atomically so a re-render cannot leave a stale node."""
        assert self.driver is not None
        return self.driver.execute_script(
            """
            const wanted = arguments[0];
            const cards = Array.from(document.querySelectorAll('.dashboard-quiz-card'));
            const card = cards.find((item) => {
              const heading = item.querySelector('h3');
              return heading && heading.textContent.trim() === wanted;
            });
            return card ? card.textContent : '';
            """,
            title,
        )

    def find_attempt_row(self, player_name: str):
        for row in self.find_all(By.CSS_SELECTOR, ".attempt-row"):
            players = row.find_elements(By.CSS_SELECTOR, ".attempt-player")
            if players and players[0].text.strip() == player_name:
                return row
        raise NoSuchElementException(f"Attempt row not found for: {player_name}")

    def capture_admin_dashboard(self) -> None:
        assert self.driver is not None
        self.navigate("/dashboard")
        self.find(By.CSS_SELECTOR, ".dashboard-hero")
        self.wait_stable()
        self.shot("admin_dashboard")

    def capture_quiz_edit(self) -> None:
        card = self.find_quiz_card(QUIZZES["os"]["title"])
        edit = card.find_element(
            By.XPATH, ".//a[contains(normalize-space(.), 'Edit Quiz')]"
        )
        self.click(edit)
        self.wait_url("/admin/quizzes/", timeout=30)
        self.find(By.CSS_SELECTOR, ".editor-form")
        self.wait_stable()
        self.shot("quiz_edit")
        self.navigate("/dashboard")
        self.find(By.CSS_SELECTOR, ".dashboard-hero")
        self.wait_stable()

    def capture_publish_state(self) -> None:
        assert self.driver is not None
        card = self.find_quiz_card(QUIZZES["os"]["title"])
        activate = card.find_element(
            By.XPATH, ".//button[contains(normalize-space(.), 'Activate')]"
        )
        self.click(activate)
        WebDriverWait(self.driver, 20).until(
            lambda d: "Deactivate" in self.dashboard_card_text(QUIZZES["os"]["title"])
        )
        self.wait_stable()  # let the success toast finish
        self.scroll_to_element(self.find_quiz_card(QUIZZES["os"]["title"]))
        self.shot("quiz_published")

    def capture_unlock(self) -> None:
        assert self.driver is not None
        self.navigate("/dashboard")
        self.find(By.CSS_SELECTOR, ".dashboard-hero")
        self.wait_stable()
        if "Answers Visible" in self.dashboard_card_text(QUIZZES["ds"]["title"]):
            self.log("DS answer key is already unlocked.")
            return
        card = self.find_quiz_card(QUIZZES["ds"]["title"])
        secret_input = card.find_element(
            By.CSS_SELECTOR, ".answer-key-control input[type='password']"
        )
        self.set_value(secret_input, QUIZZES["ds"]["secret"])
        unlock = card.find_element(
            By.XPATH, ".//button[contains(normalize-space(.), 'Unlock Answers')]"
        )
        self.click(unlock)
        WebDriverWait(self.driver, 25).until(
            lambda d: "Answers Visible" in self.dashboard_card_text(QUIZZES["ds"]["title"])
        )
        self.wait_stable()
        self.log("DS answer key unlocked.")

    def capture_recent_rows(self) -> None:
        self.scroll_to(".dashboard-panel-activity")
        self.shot("admin_recent_attempts")
        row = self.find_attempt_row("Rahul Sharma")
        self.scroll_to_element(row)
        time.sleep(0.25)
        self.shot("admin_attempt_row")

    def capture_admin_review(self) -> None:
        row = self.find_attempt_row("Rahul Sharma")
        view = row.find_element(By.CSS_SELECTOR, "a.view-answers-link")
        self.click(view)
        self.wait_url("/admin/attempts/", timeout=30)
        self.find(By.CSS_SELECTOR, ".review-question")
        self.wait_stable()
        first = self.find(By.CSS_SELECTOR, ".review-question")
        self.scroll_to_element(first)
        time.sleep(0.25)
        self.shot("admin_attempt_review")

    def capture_leaderboard(self) -> None:
        assert self.driver is not None
        self.navigate("/admin/leaderboard")
        self.find(By.CSS_SELECTOR, ".leaderboard-table")
        self.wait_stable()
        self.shot("leaderboard")

    def capture_themes(self) -> None:
        assert self.driver is not None
        self.navigate("/dashboard")
        self.find(By.CSS_SELECTOR, ".dashboard-hero")
        self.wait_stable()
        self.scroll_to(".dashboard-hero")
        self.set_theme("light")
        self.shot("light_theme")
        self.set_theme("dark")
        self.shot("dark_theme")
        self.set_theme("light")

    def find_leaderboard_row(self, player_name: str):
        for row in self.find_all(By.CSS_SELECTOR, ".leaderboard-row"):
            players = row.find_elements(By.CSS_SELECTOR, ".player-cell strong")
            if players and players[0].text.strip() == player_name:
                return row
        raise NoSuchElementException(f"Leaderboard row not found for: {player_name}")

    def capture_leaderboard_scorecard(self) -> None:
        assert self.driver is not None
        self.navigate("/admin/leaderboard")
        self.find(By.CSS_SELECTOR, ".leaderboard-table")
        self.wait_stable()
        row = self.find_leaderboard_row("Rahul Sharma")
        self.scroll_to_element(row)
        view = row.find_element(By.CSS_SELECTOR, "button.view-answers-link")
        self.click(view)
        self.find(By.CSS_SELECTOR, ".scorecard-modal")
        try:
            self.find(By.CSS_SELECTOR, ".scorecard-modal .review-question", timeout=20)
        except TimeoutException:
            self.log("Leaderboard scorecard opened without a visible answer breakdown.")
        self.wait_stable()
        self.shot_modal_full("admin_leaderboard_scorecard", capture_width=1500)
        self.click(self.find(By.CSS_SELECTOR, ".scorecard-close"))
        time.sleep(0.4)

    def capture_native_confirmation(
        self, key: str, trigger: Callable[[], None], description: str
    ) -> None:
        assert self.driver is not None
        url = self.driver.current_url
        title = self.driver.title
        self._alert_rect = self.get_content_rect()
        trigger()
        try:
            WebDriverWait(self.driver, 12).until(EC.alert_is_present())
            time.sleep(0.45)
            try:
                self.alert_shot(key, url=url, title=title)
            finally:
                try:
                    self.driver.switch_to.alert.dismiss()
                except WebDriverException:
                    pass
            self.log(f"{description} captured and dismissed without changing data.")
        except TimeoutException as exc:
            raise RuntimeError(f"The native confirmation for {key} did not appear.") from exc

    def capture_delete_attempt_confirmation(self) -> None:
        assert self.driver is not None
        self.navigate("/dashboard")
        self.find(By.CSS_SELECTOR, ".dashboard-hero")
        self.wait_stable()
        row = self.find_attempt_row("Rahul Sharma")
        self.scroll_to_element(row)
        button = row.find_element(By.CSS_SELECTOR, ".attempt-delete-btn")
        self.capture_native_confirmation(
            "delete_attempt_confirmation",
            lambda: self.click(button),
            "Attempt delete confirmation",
        )

    def capture_lock_answers_confirmation(self) -> None:
        assert self.driver is not None
        self.navigate("/dashboard")
        self.find(By.CSS_SELECTOR, ".dashboard-hero")
        self.wait_stable()
        card = self.find_quiz_card(QUIZZES["ds"]["title"])
        self.scroll_to_element(card)
        button = card.find_element(
            By.XPATH, ".//button[contains(normalize-space(.), 'Lock Answers')]"
        )
        self.capture_native_confirmation(
            "lock_answers_confirmation",
            lambda: self.click(button),
            "Lock answers confirmation",
        )

    def capture_delete_quiz_confirmation(self) -> None:
        assert self.driver is not None
        self.navigate("/dashboard")
        self.find(By.CSS_SELECTOR, ".dashboard-hero")
        self.wait_stable()
        card = self.find_quiz_card(QUIZZES["os"]["title"])
        self.scroll_to_element(card)
        button = card.find_element(
            By.XPATH, ".//button[contains(normalize-space(.), 'Delete')]"
        )
        self.capture_native_confirmation(
            "delete_quiz_confirmation",
            lambda: self.click(button),
            "Delete quiz confirmation",
        )

    def capture_admin_flow(self) -> None:
        self.login_required("admin", ADMIN_EMAIL, ADMIN_PASSWORD)
        self.find(By.CSS_SELECTOR, ".dashboard-hero")
        self.wait_stable()
        self.capture_unlock()
        self.capture_admin_dashboard()
        self.capture_admin_review()
        self.capture_leaderboard()
        self.capture_leaderboard_scorecard()
        self.capture_delete_attempt_confirmation()
        self.capture_lock_answers_confirmation()
        self.capture_delete_quiz_confirmation()
        self.logout()

    # ------------------------------------------------------------------ player flows

    def capture_player_flow(self) -> None:
        self.open_player_session("rahul")
        self.navigate("/explore")
        self.find(By.CSS_SELECTOR, "article.explore-card")
        self.wait_stable()
        self.shot("explore")
        self.attempt_quiz("rahul")
        self.navigate("/dashboard")
        self.find(By.CSS_SELECTOR, ".dashboard-hero")
        self.wait_stable()
        self.shot("player_dashboard")
        self.navigate("/profile")
        self.find(By.CSS_SELECTOR, ".profile-hero")
        self.find(By.CSS_SELECTOR, ".profile-attempt-row")
        self.wait_stable()
        self.shot("player_profile")
        self.logout()

    def silent_attempt(self, player_key: str) -> None:
        player = PLAYERS_BY_KEY[player_key]
        self.login_required(player_key, player["email"], player["password"] or "")
        self.attempt_quiz(player_key)
        self.logout()

    def seed_leaderboard_attempts(self) -> None:
        """Ensure every demo player has one DS attempt before leaderboard capture."""
        ds_id = self.quiz_ids.get(QUIZZES["ds"]["slug"])
        existing: set[str] = set()
        token = self.tokens.get("admin") or ""
        if token and ds_id:
            try:
                data = self.api_get("/attempts/admin/leaderboard", token)
                for attempt in data.get("attempts", []):
                    quiz = attempt.get("quiz") or {}
                    if quiz.get("_id") != ds_id:
                        continue
                    email = ((attempt.get("user") or {}).get("email") or "").strip().lower()
                    if email:
                        existing.add(email)
            except Exception as exc:
                self.log(f"Could not inspect leaderboard before seeding: {exc}")

        for player_key in ("priya", "aman", "neha"):
            player = PLAYERS_BY_KEY[player_key]
            if (player["email"] or "").strip().lower() in existing:
                self.log(f"Leaderboard already has a DS attempt for {player_key}; skipping seed.")
                continue
            self.log(f"Seeding missing leaderboard attempt for {player_key}.")
            self.silent_attempt(player_key)

    def capture_unlocked_review(self) -> None:
        assert self.driver is not None
        self.open_player_session("rahul")
        attempt_id = self.attempt_ids.get("rahul")
        if not attempt_id:
            attempt_id = self.get_attempt_id("rahul")
        self.navigate(f"/attempts/{attempt_id}/review")
        self.find(By.CSS_SELECTOR, ".answer-review")
        self.find(By.CSS_SELECTOR, ".review-status-unlocked")
        self.wait_stable()
        self.shot("answer_review_unlocked")
        self.logout()

    def capture_home(self) -> None:
        self.logout()
        self.find(By.CSS_SELECTOR, ".landing-hero")
        self.wait_stable()
        self.set_theme("light")
        self.shot("home")

    # ------------------------------------------------------------------ orchestration

    def run_flow(self) -> None:
        self.log("== Admin login and demo fixtures ==")
        self.step(
            "log in as admin",
            lambda: self.login_required(
                "admin", ADMIN_EMAIL, ADMIN_PASSWORD, capture_key="login"
            ),
            keys=["login"],
        )
        if self.auth_blocked:
            self.block_remaining_auth(
                "Admin authentication was blocked; dependent pages were not reached."
            )
            return

        self.step(
            "reset demo quizzes",
            self.reset_demo_quizzes,
            keys=[
                "admin_dashboard", "quiz_create", "quiz_edit",
                "admin_attempt_review", "leaderboard",
                "admin_leaderboard_scorecard", "delete_attempt_confirmation",
                "lock_answers_confirmation", "delete_quiz_confirmation",
            ],
        )
        for quiz_key in QUIZ_CREATE_ORDER:
            self.step(
                f"create {quiz_key} quiz",
                lambda key=quiz_key: self.create_quiz(key, capture=(key == "ds")),
                keys=["quiz_create"] if quiz_key == "ds" else [],
            )
        if not self.quiz_ids:
            try:
                self.refresh_quiz_ids()
            except Exception as exc:
                self.log(f"Could not refresh quiz ids: {exc}")

        self.step("capture quiz edit page", self.capture_quiz_edit, keys=["quiz_edit"])

        self.log("== Public home and registration pages ==")
        self.step("capture public home page", self.capture_home, keys=["home"])
        self.step("capture registration form", self.capture_register_form, keys=["register"])

        self.log("== Player Rahul: explore, attempt, profile ==")
        self.step(
            "player Rahul capture flow",
            self.capture_player_flow,
            keys=[
                "explore", "player_dashboard", "quiz_attempt",
                "quiz_submission", "scorecard", "already_attempted", "player_profile",
            ],
        )

        if not self.player_auth_blocked:
            self.log("== Seed all-player leaderboard attempts ==")
            self.step(
                "seed leaderboard attempts",
                self.seed_leaderboard_attempts,
                keys=[],
            )

        self.log("== Admin dashboard, review and leaderboard ==")
        self.step(
            "admin dashboard capture flow",
            self.capture_admin_flow,
            keys=[
                "admin_dashboard", "admin_attempt_review", "leaderboard",
                "admin_leaderboard_scorecard", "delete_attempt_confirmation",
                "lock_answers_confirmation", "delete_quiz_confirmation",
            ],
        )

        self.log("== Player Rahul: answer review ==")
        self.step(
            "unlocked answer review",
            self.capture_unlocked_review,
            keys=["answer_review_unlocked"],
        )


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------

def run_capture() -> dict[str, Any]:
    capture = PrashnoraCapture()
    fatal_reason: str | None = None
    try:
        try:
            capture.validate_config()
        except ConfigError as exc:
            fatal_reason = str(exc)
            capture.log(f"CONFIGURATION BLOCKED: {exc}")
            capture.block_all(STATUS_BLOCKED_AUTH, str(exc))
            return {
                "ok": False,
                "reason": fatal_reason,
                "manifest": str(MANIFEST_PATH),
                "summary": capture.build_manifest()["summary"],
            }

        capture.ensure_services()
        capture.start_driver()
        capture.run_flow()
    except HumanVerificationError as exc:
        fatal_reason = str(exc)
        capture.log(f"CAPTURE BLOCKED BY HUMAN VERIFICATION: {exc}")
        capture.block_all(STATUS_BLOCKED_HUMAN, str(exc))
    except ConfigError as exc:
        fatal_reason = str(exc)
        capture.log(f"CAPTURE BLOCKED BY CONFIGURATION/AUTH: {exc}")
        if capture.auth_blocked:
            capture.block_remaining_auth(str(exc))
    except RateLimitError as exc:
        fatal_reason = str(exc)
        capture.log(f"CAPTURE BLOCKED BY AUTH RATE LIMIT: {exc}")
    except Exception as exc:
        fatal_reason = str(exc)
        capture.errors.append({"step": "fatal", "status": STATUS_FAILED, "error": str(exc)})
        capture.log(f"CAPTURE FAILED: {exc}")
        capture.log(traceback.format_exc())
        capture.error_shot("fatal")
    finally:
        capture.finish()

    manifest = capture.build_manifest()
    return {
        "ok": manifest["summary"]["captured"] > 0 and not fatal_reason,
        "reason": fatal_reason,
        "manifest": str(MANIFEST_PATH),
        "summary": manifest["summary"],
    }


if __name__ == "__main__":
    result = run_capture()
    print(json.dumps(result, indent=2, ensure_ascii=False))
