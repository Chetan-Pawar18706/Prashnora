#!/usr/bin/env python3
"""
Generate Prashnora_Documentation.docx from the verified screenshot manifest.

Formatting follows the requested specification:
  - A4, 0.7in margins, Times New Roman
  - Sections: Public Pages, Admin Pages, Player Pages, UI States, Theme Screenshots
  - Per entry: bold 16pt heading, 14pt navigation path, centered image
    (max 6.8in x 8.7in, aspect ratio preserved), 12pt one-line description,
    filename, page break
  - Intro with project overview/stack/date and real capture counts
  - Final coverage table built from the manifest

Run directly:
    python generate_doc.py
"""

from __future__ import annotations

import json
import os
from datetime import datetime
from pathlib import Path
from typing import Any

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Inches, Mm, Pt, RGBColor
from PIL import Image

from capture_screenshots import (
    BASE_DIR,
    COVERAGE_PATH,
    DOCX_PATH,
    MANIFEST_PATH,
    PAGE_REGISTRY,
    STATUS_BLOCKED_AUTH,
    STATUS_BLOCKED_HUMAN,
    STATUS_CAPTURED,
    STATUS_FAILED,
    STATUS_NOT_IMPLEMENTED,
    STATUS_NOT_YET,
)

SECTION_ORDER = [
    "Public Pages",
    "Admin Pages",
    "Player Pages",
]

FONT_NAME = "Times New Roman"
MAX_IMAGE_WIDTH_IN = 6.8
MAX_IMAGE_HEIGHT_IN = 8.7


def _font(run, size: float, bold: bool = False, color: RGBColor | None = None) -> None:
    run.font.name = FONT_NAME
    run.font.size = Pt(size)
    run.font.bold = bold
    if color is not None:
        run.font.color.rgb = color
    # Make the East Asian/complex-script font match too.
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = rpr.makeelement(qn("w:rFonts"), {})
        rpr.append(rfonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rfonts.set(qn(attr), FONT_NAME)


def _paragraph(
    doc: Document,
    text: str,
    size: float,
    bold: bool = False,
    align=None,
    color: RGBColor | None = None,
    space_after: float = 4,
    space_before: float = 0,
):
    paragraph = doc.add_paragraph()
    if align is not None:
        paragraph.alignment = align
    paragraph.paragraph_format.space_after = Pt(space_after)
    paragraph.paragraph_format.space_before = Pt(space_before)
    run = paragraph.add_run(text)
    _font(run, size, bold=bold, color=color)
    return paragraph


def _cell_text(cell, text: str, size: float, bold: bool = False) -> None:
    cell.text = ""
    paragraph = cell.paragraphs[0]
    paragraph.paragraph_format.space_after = Pt(1)
    paragraph.paragraph_format.space_before = Pt(1)
    run = paragraph.add_run(text)
    _font(run, size, bold=bold)


def _entry(doc: Document, page: dict[str, Any], image_path: Path) -> None:
    _paragraph(doc, page["name"], 16, bold=True, space_after=6)

    route = page.get("route") or ""
    _paragraph(
        doc,
        f"Path: {page.get('navigation_path') or route}",
        14,
        space_after=6,
    )
    if route and route != "(no separate route)":
        _paragraph(doc, f"Route: {route}", 11, color=RGBColor(0x55, 0x55, 0x55), space_after=6)

    try:
        with Image.open(image_path) as image:
            width_px, height_px = image.size
        aspect = width_px / height_px if height_px else 1.0
        width_in = MAX_IMAGE_WIDTH_IN
        height_in = width_in / aspect
        if height_in > MAX_IMAGE_HEIGHT_IN:
            height_in = MAX_IMAGE_HEIGHT_IN
            width_in = height_in * aspect
        picture_paragraph = doc.add_paragraph()
        picture_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
        picture_paragraph.paragraph_format.space_after = Pt(6)
        run = picture_paragraph.add_run()
        run.add_picture(str(image_path), width=Inches(width_in), height=Inches(height_in))
    except Exception as exc:
        _paragraph(doc, f"[Screenshot could not be embedded: {exc}]", 11, color=RGBColor(0xB0, 0x00, 0x00))

    _paragraph(doc, page.get("description", ""), 12, space_after=4)
    _paragraph(
        doc,
        page.get("filename") or Path(page.get("file") or "").name,
        10,
        color=RGBColor(0x66, 0x66, 0x66),
        space_after=0,
    )
    doc.add_page_break()


def _format_date(value: str | None) -> str:
    if not value:
        return datetime.now().astimezone().strftime("%d %B %Y, %H:%M")
    try:
        return datetime.fromisoformat(value).strftime("%d %B %Y, %H:%M")
    except Exception:
        return value


def generate_doc() -> Path:
    if not MANIFEST_PATH.exists():
        from verify_screenshots import verify

        verify()

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    coverage: dict[str, Any] = {}
    if COVERAGE_PATH.exists():
        try:
            coverage = json.loads(COVERAGE_PATH.read_text(encoding="utf-8"))
        except Exception:
            coverage = {}

    pages: list[dict[str, Any]] = manifest.get("pages") or []
    summary = manifest.get("summary") or {}
    implemented_route_count = (
        manifest.get("implemented_route_count")
        or coverage.get("implemented_route_count")
        or 0
    )
    capture_date = _format_date(manifest.get("verified_at") or manifest.get("generated_at"))

    doc = Document()
    section = doc.sections[0]
    section.page_width = Mm(210)
    section.page_height = Mm(297)
    section.top_margin = Inches(0.7)
    section.bottom_margin = Inches(0.7)
    section.left_margin = Inches(0.7)
    section.right_margin = Inches(0.7)

    normal = doc.styles["Normal"]
    normal.font.name = FONT_NAME
    normal.font.size = Pt(12)
    normal.paragraph_format.space_after = Pt(4)

    properties = doc.core_properties
    properties.title = "Prashnora – Quiz Platform Documentation"
    properties.subject = "Complete desktop UI walkthrough"
    properties.author = "Prashnora documentation automation"
    properties.comments = "Generated from the verified screenshot manifest."

    _paragraph(
        doc,
        "Prashnora – Quiz Platform Documentation",
        24,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        space_after=4,
    )
    _paragraph(
        doc,
        "Complete Desktop UI Walkthrough",
        14,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        color=RGBColor(0x55, 0x55, 0x55),
        space_after=14,
    )

    intro_rows = [
        ("Project", "Prashnora – online quiz creation, attempt, scoring and review platform"),
        ("Overview", "Admin and player workflows across every implemented desktop route."),
        ("Stack", "Angular 18, Node.js/Express, MongoDB, Selenium WebDriver"),
        ("Capture date", capture_date),
        ("Base URL", manifest.get("base_url", "http://localhost:4200")),
        ("Browser", f"{manifest.get('browser', 'Google Chrome')} ({manifest.get('window', '1440x900')} window)"),
        ("Implemented routes", str(implemented_route_count)),
        ("Page entries", str(summary.get("registered_page_states", len(pages)))),
        ("Screenshots expected", str(summary.get("screenshot_files_expected", 0))),
        ("Captured", str(summary.get("captured", 0))),
        ("Verified", str(summary.get("verified", 0))),
        ("Failed", str(summary.get("failed", 0))),
        ("Blocked (authentication)", str(summary.get("blocked_authentication", 0))),
        ("Blocked (human verification)", str(summary.get("blocked_human_verification", 0))),
        ("Not implemented", str(summary.get("not_implemented", 0))),
        ("Not yet captured", str(summary.get("not_yet_captured", 0))),
        ("Missing files", str(summary.get("missing_files", 0))),
    ]
    table = doc.add_table(rows=0, cols=2)
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    for label, value in intro_rows:
        row = table.add_row().cells
        _cell_text(row[0], label, 10, bold=True)
        _cell_text(row[1], value, 10)

    _paragraph(doc, "", 6, space_after=4)
    _paragraph(
        doc,
        "This document walks through the implemented Prashnora desktop interface. "
        "Each entry contains the navigation path, one complete captured screen or "
        "modal and a short description. The coverage table at the end reports the "
        "actual capture result for every registered page, including the route that "
        "is not implemented.",
        11,
        space_after=8,
    )

    for section_name in SECTION_ORDER:
        doc.add_page_break()
        _paragraph(doc, section_name, 18, bold=True, space_after=10)
        section_pages = [
            page
            for page in pages
            if page.get("category") == section_name
            and page.get("status") == STATUS_CAPTURED
            and page.get("file")
        ]
        if not section_pages:
            continue
        for index, page in enumerate(section_pages):
            image_path = BASE_DIR / page["file"]
            if not image_path.exists():
                continue
            _entry(doc, page, image_path)

    # Final coverage table using the real manifest results.
    doc.add_page_break()
    _paragraph(doc, "Capture Coverage", 18, bold=True, space_after=6)
    _paragraph(
        doc,
        "The table below is generated from screenshot_manifest.json and "
        "coverage_report.json. Every registered page/state is listed with its "
        "actual result, including not-implemented, blocked and failed entries.",
        11,
        space_after=8,
    )

    table = doc.add_table(rows=1, cols=3)
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    widths = [Inches(2.3), Inches(2.8), Inches(2.0)]
    headers = ["Page / State", "Route", "Status"]
    for index, header in enumerate(headers):
        _cell_text(table.rows[0].cells[index], header, 9, bold=True)
        table.rows[0].cells[index].width = widths[index]
    for page in pages:
        row = table.add_row().cells
        _cell_text(row[0], page.get("name", ""), 8)
        _cell_text(row[1], page.get("route", ""), 8)
        _cell_text(row[2], page.get("status", ""), 8)
        for index, cell in enumerate(row):
            cell.width = widths[index]

    notes = [
        page
        for page in pages
        if page.get("status") in (
            STATUS_FAILED,
            STATUS_BLOCKED_AUTH,
            STATUS_BLOCKED_HUMAN,
            STATUS_NOT_IMPLEMENTED,
            STATUS_NOT_YET,
        )
    ]
    if notes:
        _paragraph(doc, "Capture Notes", 14, bold=True, space_before=10, space_after=4)
        for page in notes:
            error = page.get("verification_error") or page.get("error") or page.get("verification") or ""
            text = f"{page.get('name')}: {page.get('status')}"
            if error:
                text += f" – {error}"
            _paragraph(doc, text, 9, space_after=2)

    # Save atomically. If Word has the main report open, Windows refuses to
    # replace it; write a clearly named updated copy instead of losing the run.
    tmp_path = DOCX_PATH.with_name(DOCX_PATH.name + ".tmp")
    final_path = DOCX_PATH
    try:
        doc.save(str(tmp_path))
        os.replace(tmp_path, DOCX_PATH)
    except PermissionError:
        final_path = BASE_DIR / "Prashnora_Documentation_updated.docx"
        counter = 2
        while True:
            try:
                os.replace(tmp_path, final_path)
                break
            except PermissionError:
                final_path = BASE_DIR / f"Prashnora_Documentation_updated_{counter}.docx"
                counter += 1
        print(
            "WARNING: Prashnora_Documentation.docx is open in another application. "
            f"Wrote the updated report to: {final_path}"
        )
    finally:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass

    print(f"Documentation written: {final_path}")
    return final_path


if __name__ == "__main__":
    generate_doc()
