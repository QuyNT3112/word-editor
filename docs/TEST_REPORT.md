# Offline Word — Test Report

## 1. Test Environment
- **OS**: Windows
- **Python**: 3.15.1 (Django 6.0.11, DRF 3.18.3, python-docx 1.2.0, PyMuPDF 1.28.2, ReportLab, lxml 6.2.1, pytest 9.2.0)
- **Node.js / Frontend**: v22.20.0, npm 10.9.3, TypeScript 5.6.3, Vite 6.4.6, React 18.3.1, Tiptap 2.10.4
- **Optional External Tools**: LibreOffice (`soffice.exe`) and Tesseract (`tesseract.exe`) not installed on host; tested ReportLab Windows TrueType Unicode fallback and graceful OCR warning.

## 2. Backend Unit & Integration Tests (`pytest -v`)
Command: `.\backend\.venv\Scripts\pytest.exe -v`
Result: **4 passed, 0 failed in 1.04s**

1. `TestDocumentModelAndConverter::test_editor_round_trip_vietnamese_and_rich_nodes` — **PASSED**
   - Verified `editor_to_document_model` -> `document_model_to_editor` round-trip with Vietnamese Unicode (`ă â đ ê ô ơ ư Ă Â Đ Ê Ô Ơ Ư`), headings, bold/italic/underline, footnotes, LaTeX equations, page breaks, merged-cell tables, and `compute_document_stats`.
2. `TestDocxRoundTripAndIntegrity::test_docx_create_edit_export_reimport_round_trip` — **PASSED**
   - Created document via `/api/documents/`, uploaded PNG image asset via `/upload-image/`, saved rich Vietnamese content + 11-row table + tracked insertion (`w:ins`) + page break, exported `.docx`, verified ZIP & XML integrity (`word/document.xml` contains `w:ins` and Vietnamese text), re-imported `.docx` via `/api/documents/import/docx/`, and verified all headings, 11 table rows, and image survived round-trip. Also verified `/export/txt/`, `/export/rtf/`, `/export/html/`.
3. `TestPdfEngineRoundTrip::test_pdf_export_viewer_search_and_import` — **PASSED**
   - Exported multi-page Vietnamese + English document to PDF (`/api/documents/{id}/export/pdf/`), verified `%PDF-` header and 2+ pages via PyMuPDF, opened in PDF Viewer (`/api/pdf/open/`), rendered page 1 PNG + text spans (`/pages/1/`), rendered thumbnail (`/thumbnail/1/`), searched keyword across pages (`/search/`), and imported PDF into an editable document (`/api/documents/import/pdf/`) with layout-reflow warning.
4. `TestVersioningCommentsSecurityAndSettings::test_autosave_conflict_version_restore_comments_and_security` — **PASSED**
   - Verified autosave snapshot creation, HTTP 409 conflict detection on stale `expected_updated_at`, version listing & restore, comments CRUD (create + resolve), HTTP 403 path traversal guard on `/api/files/browse/?path=C:\Windows\System32`, and `/api/system/settings/` (`offline_mode: true`).

## 3. Frontend TypeScript & Production Bundle
Command: `cd frontend; npm.cmd run build` (`tsc -b && vite build`)
Result: **PASSED** (0 TypeScript errors, 1716 modules transformed, KaTeX fonts/CSS and Lucide icons bundled locally in `frontend/dist/`).

## 4. Live Full-Stack HTTP E2E Verification
- Started Django (`127.0.0.1:8000`) and Vite (`localhost:5173`).
- Verified `GET http://localhost:5173/` serves the Offline Word HTML shell, `GET /api/system/settings/` proxies to Django (`offline_mode: true`), `POST /api/documents/` creates a document, `GET /api/documents/{id}/export/docx/` returns a valid `PK` DOCX archive (35,320 bytes), and `POST /api/documents/{id}/export/pdf/` returns a valid `%PDF-` document (1,357 bytes).
- **Note on Browser UI Automation**: Chrome DevTools remote debugging (`DevToolsActivePort`) was not active on the host, so interactive click-by-click DOM inspection in Chrome was not executed.
