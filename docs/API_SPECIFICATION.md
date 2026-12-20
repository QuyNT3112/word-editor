# API Specification (REST)

Base URL: `http://127.0.0.1:8000/api`

## 1. Documents (`/api/documents/`)
- `GET /api/documents/` — List documents (supports `?recent=true`, `?templates=true`, `?q=<search>`)
- `POST /api/documents/` — Create a new document (blank or from template)
- `GET /api/documents/{id}/` — Retrieve full document (`document_model`, `editor_content`, `page_setup`, `styles_config`, `comments`, `stats`)
- `PATCH /api/documents/{id}/` — Update metadata (title, page_setup, styles_config)
- `DELETE /api/documents/{id}/` — Soft delete (or `?hard=true` to permanently delete)
- `POST /api/documents/{id}/save/` — Save document (`editor_content`, `document_model`, `is_autosave`, `expected_updated_at` for conflict detection)
- `POST /api/documents/{id}/save-as/` — Save a copy or export to a specified local path / new document
- `POST /api/documents/{id}/duplicate/` — Save a Copy as a new document
- `POST /api/documents/{id}/upload-image/` — Upload image asset for the document, returns `{ id, url, width, height }`
- `POST /api/documents/{id}/compare/` — Compare current document with another document ID or uploaded DOCX, returning paragraph-level diff

## 2. Comments (`/api/documents/{id}/comments/`)
- `GET /api/documents/{id}/comments/` — List comments
- `POST /api/documents/{id}/comments/` — Add comment
- `PATCH /api/documents/{id}/comments/{comment_id}/` — Edit/resolve comment
- `DELETE /api/documents/{id}/comments/{comment_id}/` — Delete comment

## 3. Import & Export
- `POST /api/documents/import/docx/` — Upload `.docx` (or `.txt`, `.rtf`, `.html`, `.odt`), parse via `DocxImporter` into `DocumentModel` + `EditorModel`, persist & return document
- `POST /api/documents/import/pdf/` — Upload `.pdf`, extract editable `DocumentModel` (with optional `use_ocr=true`), return `{ document, warnings }`
- `GET /api/documents/{id}/export/docx/` — Export via `DocxExporter` + `OoxmlCompatibilityLayer`, verify zip/XML integrity, return `.docx` binary
- `POST /api/documents/{id}/export/pdf/` — Export to `.pdf` (options: `page_range`, `paper_size`, `quality`), uses LibreOffice Headless if available or PyMuPDF/ReportLab fallback
- `GET /api/documents/{id}/export/txt/` — Export plain text
- `GET /api/documents/{id}/export/rtf/` — Export RTF
- `GET /api/documents/{id}/export/html/` — Export standalone HTML

## 4. PDF Viewer (`/api/pdf/`)
- `POST /api/pdf/open/` — Upload/open a PDF into the PDF Viewer (`PDFDocument`)
- `GET /api/pdf/{id}/` — Get PDF metadata and page count
- `GET /api/pdf/{id}/pages/{page_num}/` — Render page image (supports `?zoom=1.5`) + text spans with bounding boxes for selection/copy
- `GET /api/pdf/{id}/thumbnail/{page_num}/` — Render small page thumbnail
- `GET /api/pdf/{id}/search/?q=<query>` — Search text across all pages, returning page numbers and match boxes

## 5. Versioning & Recovery (`/api/documents/{id}/versions/`)
- `GET /api/documents/{id}/versions/` — List manual and autosave versions
- `POST /api/documents/{id}/versions/` — Create named manual snapshot
- `POST /api/documents/{id}/restore/` — Restore a specific `version_id`

## 6. Local File Manager (`/api/files/`)
- `GET /api/files/browse/?path=<dir>` — Safely browse allowed local directories (user Documents / Workspace / Scratch)
- `GET /api/files/metadata/?path=<file>` — Get file size, modified time, format
- `POST /api/files/open-path/` — Open a supported file directly from an allowed local path

## 7. System & Settings (`/api/system/`)
- `GET /api/system/settings/` — Get app settings & detected capabilities (`libreoffice_available`, `tesseract_available`, `installed_fonts`, `offline_mode: true`)
- `PATCH /api/system/settings/` — Update app settings (`author_name`, `autosave_interval_ms`, `default_paper_size`, etc.)
- `GET /api/system/health/` — Health check for Electron/local runner
