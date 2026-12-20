# Offline Word — Software Architecture Document

## 1. Overview
**Offline Word** is an offline-first desktop-grade document editor modeled after Microsoft Word. It runs 100% locally on the user's machine with zero internet dependency, no external APIs, no CDNs, and no user accounts.

- **Project Root**: `offline-word/`
- **Backend**: Python 3 + Django + Django REST Framework + SQLite (running on `127.0.0.1:8000`)
- **Frontend**: React 18 + TypeScript + Vite + Tiptap (ProseMirror) + Tailwind CSS + Lucide Icons (100% bundled locally)
- **Desktop Wrapper**: Electron configuration (`desktop/`) to launch backend + frontend in a native Windows window without requiring a terminal.

## 2. Architectural Layers

```
┌──────────────────────────────────────────────────────────────────────┐
│                         Frontend (React + TS)                        │
│  Title Bar │ Quick Access │ Ribbon (8 Tabs) │ Navigation │ Status    │
│  Tiptap/ProseMirror Editor (Print / Web / Draft, Rulers, Multi-page) │
│  PDF Viewer (Page Canvas, Thumbnails, Text Layer, Search, Zoom)      │
│  Zustand Stores + Debounced Autosave + Local Recovery                │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ HTTP + JSON / Multipart (localhost)
┌───────────────────────────────▼──────────────────────────────────────┐
│                    Backend (Django + DRF + SQLite)                   │
│  apps/documents    : CRUD, metadata, templates, search/replace       │
│  apps/docx_engine  : Document Model ↔ Editor Model ↔ OOXML (DOCX)    │
│  apps/pdf_engine   : PyMuPDF Viewer/Import, OCR, LibreOffice Export  │
│  apps/versioning   : Snapshots, Autosave recovery, Tracked revisions │
│  apps/file_manager : Safe local file browser, path traversal guard   │
│  apps/settings     : Local preferences, system capabilities check    │
└───────────────────────────────┬──────────────────────────────────────┘
                                │
┌───────────────────────────────▼──────────────────────────────────────┐
│                     Local Storage (No Cloud)                         │
│  SQLite (db.sqlite3) │ media/ (assets, docx, pdf, thumbnails)        │
└──────────────────────────────────────────────────────────────────────┘
```

## 3. Key Design Decisions
1. **Strict Separation of Models**:
   - `DocumentModel` (canonical JSON representation with sections, page setup, styles, headers/footers, paragraphs, tables, images, footnotes, comments, tracked changes, and `ooxml_preservation` metadata).
   - `EditorModel` (ProseMirror / Tiptap JSON tree with custom nodes/marks).
   - `DocxImporter` & `DocxExporter` translate between OOXML (`python-docx` + `lxml` + `zipfile`) and `DocumentModel`, never relying on naive HTML-to-DOCX conversion.
   - `OoxmlCompatibilityLayer` preserves original DOCX archive parts (custom XML, themes, untouched styles/relationships) for round-trip fidelity when editing an imported DOCX.
2. **PDF Viewer vs. PDF Import**:
   - **PDF Viewer**: Renders exact original PDF pages via PyMuPDF (`fitz`) to PNG + extracted text spans with bounding boxes for selection/copy/search.
   - **PDF Import**: Extracts text blocks, headings, paragraphs, tables, and embedded images into an editable `DocumentModel` (with optional Tesseract OCR for scanned pages). Clearly informs the user that PDF-to-editable conversion may alter complex layouts.
3. **PDF Export**:
   - Primary: `DocumentModel` -> DOCX -> LibreOffice Headless (`soffice --headless --convert-to pdf`) for high-fidelity layout.
   - Fallback (when LibreOffice is not installed): PyMuPDF (`fitz.Story` / HTML+CSS paged layout) or ReportLab with Unicode font support (Arial/Times New Roman/DejaVu from Windows `C:\Windows\Fonts`) so Vietnamese diacritics render accurately offline.
4. **Atomic & Safe Persistence**:
   - Debounced autosave writes to a recovery snapshot (`is_autosave=True`) without overwriting the user's explicit saved file or manual version history until Save is triggered, or safely updates via atomic file writes.
   - Path traversal protection on all file browsing and media endpoints.
