#!/usr/bin/env python3
"""
Prashnora documentation pipeline – one command.

    python Prashnora_Documentation/main.py

What it does:
  1. Checks / starts MongoDB, the backend and the frontend.
  2. Opens Chrome and maximizes the browser window.
  3. Runs the admin and player workflows, filling forms and handling dialogs.
  4. Captures every implemented page and meaningful UI state.
  5. Verifies every screenshot and writes coverage_report.json.
  6. Generates Prashnora_Documentation.docx.
  7. Closes the browser and prints a summary.

The script does not require manual form filling, clicking, submitting,
navigation or dialog handling.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from capture_screenshots import (  # noqa: E402
    COVERAGE_PATH,
    DOCX_PATH,
    LOG_FILE,
    MANIFEST_PATH,
    run_capture,
)
from generate_doc import generate_doc  # noqa: E402
from verify_screenshots import verify  # noqa: E402


def main() -> int:
    print("=" * 78)
    print("Prashnora documentation pipeline")
    print(f"Output: {BASE_DIR}")
    print("=" * 78)

    capture_result = run_capture()
    manifest, coverage = verify()
    docx_path = generate_doc()

    summary = manifest.get("summary") or {}
    print("")
    print("=" * 78)
    print("PIPELINE SUMMARY")
    print("=" * 78)
    print(f"Implemented routes:            {manifest.get('implemented_route_count', 0)}")
    print(f"Page / state entries:          {summary.get('registered_page_states', 0)}")
    print(f"Screenshots expected:          {summary.get('screenshot_files_expected', 0)}")
    print(f"Captured:                      {summary.get('captured', 0)}")
    print(f"Verified:                      {summary.get('verified', 0)}")
    print(f"Failed:                        {summary.get('failed', 0)}")
    print(f"Blocked (authentication):      {summary.get('blocked_authentication', 0)}")
    print(f"Blocked (human verification):  {summary.get('blocked_human_verification', 0)}")
    print(f"Not implemented:               {summary.get('not_implemented', 0)}")
    print(f"Not yet captured / missing:    {summary.get('not_yet_captured', 0)}")
    print("")
    print(f"Screenshots:  {BASE_DIR / 'screenshots'}")
    print(f"Capture log:  {LOG_FILE}")
    print(f"Manifest:     {MANIFEST_PATH}")
    print(f"Coverage:     {COVERAGE_PATH}")
    print(f"DOCX:         {docx_path}")
    if capture_result.get("reason"):
        print("")
        print(f"Capture reason: {capture_result['reason']}")
    print("=" * 78)

    ok = (
        summary.get("captured", 0) > 0
        and summary.get("failed", 0) == 0
        and summary.get("blocked_authentication", 0) == 0
        and summary.get("blocked_human_verification", 0) == 0
        and summary.get("not_yet_captured", 0) == 0
    )
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
