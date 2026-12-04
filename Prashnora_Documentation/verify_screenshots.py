#!/usr/bin/env python3
"""
Verify Prashnora documentation screenshots and write coverage_report.json.

The capture engine writes screenshot_manifest.json. This module checks every
registered page/state, validates each PNG (exists, PNG, sensible dimensions,
not blank), updates the manifest with verification details, and produces a
coverage report that reflects the real files on disk.

Run directly:
    python verify_screenshots.py
"""

from __future__ import annotations

import json
import math
from datetime import datetime
from pathlib import Path
from typing import Any

from PIL import Image, ImageStat

from capture_screenshots import (
    BASE_DIR,
    COVERAGE_PATH,
    EXPECTED_CAPTURE_KEYS,
    MANIFEST_PATH,
    MAX_FULL_PAGE_HEIGHT,
    PAGE_REGISTRY,
    SOURCE_ROUTES,
    STATUS_BLOCKED_AUTH,
    STATUS_BLOCKED_HUMAN,
    STATUS_CAPTURED,
    STATUS_FAILED,
    STATUS_NOT_IMPLEMENTED,
    STATUS_NOT_YET,
)

MIN_WIDTH = 800
MIN_HEIGHT = 500
MIN_FILE_BYTES = 5_000


def _page_file(page: dict[str, Any]) -> Path | None:
    if page.get("file"):
        return BASE_DIR / page["file"]
    if page.get("filename") and page.get("folder"):
        return BASE_DIR / "screenshots" / page["folder"] / page["filename"]
    return None


def _initial_pages() -> list[dict[str, Any]]:
    pages: list[dict[str, Any]] = []
    for spec in PAGE_REGISTRY:
        entry = dict(spec)
        entry.pop("capture", None)
        entry["file"] = (
            f"screenshots/{spec['folder']}/{spec['filename']}"
            if spec.get("filename")
            else None
        )
        entry["status"] = spec.get("status", STATUS_NOT_YET)
        pages.append(entry)
    return pages


def _is_blank(image: Image.Image) -> tuple[bool, float]:
    gray = image.convert("L")
    stats = ImageStat.Stat(gray)
    stddev = float(stats.stddev[0]) if stats.stddev else 0.0
    mean = float(stats.mean[0]) if stats.mean else 0.0
    colors = gray.getcolors(maxcolors=1_000_000) or []
    blank = (stddev < 0.8) or (mean > 250 and stddev < 3.0) or (len(colors) <= 2)
    return blank, stddev


def _verify_page(page: dict[str, Any]) -> None:
    status = page.get("status", STATUS_NOT_YET)
    if status == STATUS_NOT_IMPLEMENTED:
        page["verified"] = False
        page["verification"] = "Not implemented; no screenshot expected."
        return

    path = _page_file(page)
    page["verified"] = False
    if path is None:
        if status == STATUS_CAPTURED:
            page["status"] = STATUS_FAILED
            page["verification_error"] = "No screenshot file path is registered."
        page["verification"] = "No screenshot file is registered."
        return

    page["file_size"] = path.stat().st_size if path.exists() else 0
    if not path.exists():
        if status == STATUS_CAPTURED:
            page["status"] = STATUS_FAILED
        page["verification"] = "Screenshot file is missing."
        page["verification_error"] = f"Missing file: {path.relative_to(BASE_DIR).as_posix()}"
        return

    issues: list[str] = []
    width = height = 0
    stddev = 0.0
    try:
        with Image.open(path) as image:
            width, height = image.size
            image_format = image.format or "PNG"
            if image_format.upper() != "PNG":
                issues.append(f"Unexpected format: {image_format}")
            if width < MIN_WIDTH or height < MIN_HEIGHT:
                issues.append(f"Image is too small: {width}x{height}")
            blank, stddev = _is_blank(image)
            if blank:
                issues.append(f"Image appears blank (stddev {stddev:.2f}).")
    except Exception as exc:
        issues.append(f"Could not open image: {exc}")
        image_format = "unknown"

    page["format"] = image_format if "image_format" in locals() else "unknown"
    page["width"] = width
    page["height"] = height
    page["stddev"] = round(stddev, 3)
    page["verified_at"] = datetime.now().astimezone().isoformat(timespec="seconds")

    if page["file_size"] < MIN_FILE_BYTES:
        issues.append(f"File is too small: {page['file_size']} bytes")
    if issues:
        page["status"] = STATUS_FAILED
        page["verification"] = "FAILED: " + "; ".join(issues)
        page["verification_error"] = "; ".join(issues)
        page["verified"] = False
        return

    page["status"] = STATUS_CAPTURED
    page["verified"] = True
    page["verification"] = "OK"


def _counts(pages: list[dict[str, Any]]) -> dict[str, int]:
    statuses = [
        STATUS_CAPTURED,
        STATUS_FAILED,
        STATUS_BLOCKED_AUTH,
        STATUS_BLOCKED_HUMAN,
        STATUS_NOT_IMPLEMENTED,
        STATUS_NOT_YET,
    ]
    counts = {status: 0 for status in statuses}
    for page in pages:
        counts[page.get("status", STATUS_NOT_YET)] = (
            counts.get(page.get("status", STATUS_NOT_YET), 0) + 1
        )
    return counts


def _by_section(pages: list[dict[str, Any]]) -> dict[str, dict[str, int]]:
    sections: dict[str, dict[str, int]] = {}
    for page in pages:
        category = page.get("category", "Other")
        section = sections.setdefault(
            category,
            {
                "registered": 0,
                "captured": 0,
                "verified": 0,
                "failed": 0,
                "blocked_authentication": 0,
                "blocked_human_verification": 0,
                "not_implemented": 0,
                "not_yet_captured": 0,
            },
        )
        section["registered"] += 1
        status = page.get("status")
        if status == STATUS_CAPTURED:
            section["captured"] += 1
        elif status == STATUS_FAILED:
            section["failed"] += 1
        elif status == STATUS_BLOCKED_AUTH:
            section["blocked_authentication"] += 1
        elif status == STATUS_BLOCKED_HUMAN:
            section["blocked_human_verification"] += 1
        elif status == STATUS_NOT_IMPLEMENTED:
            section["not_implemented"] += 1
        elif status == STATUS_NOT_YET:
            section["not_yet_captured"] += 1
        if page.get("verified"):
            section["verified"] += 1
    return sections


def verify() -> tuple[dict[str, Any], dict[str, Any]]:
    if MANIFEST_PATH.exists():
        try:
            manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        except Exception:
            manifest = {}
    else:
        manifest = {}

    registry_pages = _initial_pages()
    registry_keys = {page["key"] for page in registry_pages}
    # Drop entries that were intentionally removed from the unique-page registry
    # when an older manifest is still on disk.
    pages = [
        page
        for page in (manifest.get("pages") or [])
        if page.get("key") in registry_keys
    ]
    # Ensure every registry entry is present even if an older manifest exists.
    known = {page.get("key") for page in pages}
    for page in registry_pages:
        if page["key"] not in known:
            pages.append(page)

    for page in pages:
        _verify_page(page)

    counts = _counts(pages)
    verified_count = sum(1 for page in pages if page.get("verified"))
    verification_failures = [
        {
            "key": page["key"],
            "name": page["name"],
            "file": page.get("file"),
            "error": page.get("verification_error") or page.get("verification"),
        }
        for page in pages
        if page.get("status") == STATUS_FAILED
    ]
    missing_files = []
    for page in pages:
        if page.get("status") == STATUS_NOT_IMPLEMENTED:
            continue
        path = _page_file(page)
        if path is None or not path.exists():
            missing_files.append(
                {
                    "key": page["key"],
                    "name": page["name"],
                    "file": page.get("file"),
                    "status": page.get("status"),
                }
            )

    manifest["pages"] = pages
    manifest["generated_at"] = datetime.now().astimezone().isoformat(timespec="seconds")
    manifest["verified_at"] = manifest["generated_at"]
    manifest["implemented_routes"] = SOURCE_ROUTES
    manifest["implemented_route_count"] = len(SOURCE_ROUTES)
    manifest["full_page_max_height"] = (
        "unlimited" if MAX_FULL_PAGE_HEIGHT is None else MAX_FULL_PAGE_HEIGHT
    )
    manifest["summary"] = {
        "registered_page_states": len(pages),
        "screenshot_files_expected": len(EXPECTED_CAPTURE_KEYS),
        "captured": counts.get(STATUS_CAPTURED, 0),
        "verified": verified_count,
        "failed": counts.get(STATUS_FAILED, 0),
        "blocked_authentication": counts.get(STATUS_BLOCKED_AUTH, 0),
        "blocked_human_verification": counts.get(STATUS_BLOCKED_HUMAN, 0),
        "not_implemented": counts.get(STATUS_NOT_IMPLEMENTED, 0),
        "not_yet_captured": counts.get(STATUS_NOT_YET, 0),
        "missing_files": len(missing_files),
        "verification_failures": len(verification_failures),
    }

    coverage = {
        "generated_at": manifest["generated_at"],
        "project": "Prashnora",
        "overview": "Quiz creation, publishing, attempts, scoring, review and leaderboard desktop UI.",
        "base_url": manifest.get("base_url"),
        "browser": manifest.get("browser"),
        "window": manifest.get("window"),
        "implemented_route_count": len(SOURCE_ROUTES),
        "implemented_routes": [
            {
                "path": route["path"],
                "component": route["component"],
                "category": route["category"],
                "auth_required": route["auth_required"],
            }
            for route in SOURCE_ROUTES
        ],
        "page_states_registered": len(pages),
        "screenshot_files_expected": len(EXPECTED_CAPTURE_KEYS),
        "captured": counts.get(STATUS_CAPTURED, 0),
        "verified": verified_count,
        "failed": counts.get(STATUS_FAILED, 0),
        "blocked_authentication": counts.get(STATUS_BLOCKED_AUTH, 0),
        "blocked_human_verification": counts.get(STATUS_BLOCKED_HUMAN, 0),
        "not_implemented": counts.get(STATUS_NOT_IMPLEMENTED, 0),
        "not_yet_captured": counts.get(STATUS_NOT_YET, 0),
        "missing_files": len(missing_files),
        "status_counts": counts,
        "by_section": _by_section(pages),
        "missing_file_details": missing_files,
        "verification_failures": verification_failures,
        "screenshots": [
            {
                "key": page["key"],
                "name": page["name"],
                "category": page["category"],
                "route": page["route"],
                "file": page.get("file"),
                "status": page.get("status"),
                "verified": bool(page.get("verified")),
                "width": page.get("width"),
                "height": page.get("height"),
                "file_size": page.get("file_size"),
                "verification": page.get("verification"),
            }
            for page in pages
        ],
        "capture_log": "capture_log.txt",
        "manifest": "screenshot_manifest.json",
    }

    MANIFEST_PATH.write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    COVERAGE_PATH.write_text(
        json.dumps(coverage, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    print(
        "Verification complete: "
        f"{coverage['captured']} captured, "
        f"{coverage['verified']} verified, "
        f"{coverage['failed']} failed, "
        f"{coverage['blocked_authentication']} blocked (auth), "
        f"{coverage['blocked_human_verification']} blocked (human), "
        f"{coverage['not_implemented']} not implemented, "
        f"{coverage['not_yet_captured']} not yet captured."
    )
    print(f"Manifest: {MANIFEST_PATH}")
    print(f"Coverage: {COVERAGE_PATH}")
    return manifest, coverage


if __name__ == "__main__":
    verify()
