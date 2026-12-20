# Implementation Plan (Phased)

1. **Phase 1 — Foundation**:
   - Backend Django 5/6 + DRF + SQLite project (`backend/`).
   - Apps: `documents`, `docx_engine`, `pdf_engine`, `versioning`, `file_manager`, `settings`.
   - Frontend React + TypeScript + Vite + Tailwind + Tiptap + Lucide (`frontend/`).
   - Main Word-style Window (Title Bar, QAT, 8-Tab Ribbon, Navigation Pane, Document Workspace with A4/Letter/Legal pages, Rulers, Status Bar, Zoom).
2. **Phase 2 — Core Editing**:
   - Font (family, size, inc/dec, B/I/U/S, sub/sup, color, highlight, change case, clear formatting).
   - Paragraph (align, bullets, numbering, indent, line/paragraph spacing, borders, shading, keep-with-next, page-break-before).
   - Styles (Normal, Title, Subtitle, Heading 1-9, Quote, Intense Quote, Caption, Custom styles).
   - Clipboard & Format Painter, Undo/Redo, Find & Replace, Keyboard Shortcuts.
3. **Phase 3 — DOCX Engine**:
   - `DocumentModel` <-> `EditorModel` converters.
   - `DocxImporter` (paragraphs, runs, styles, tables, merged cells, images, lists, headers/footers, page setup, hyperlinks, footnotes).
   - `DocxExporter` + `OoxmlCompatibilityLayer` (round-trip preservation + integrity check).
   - TXT, RTF, HTML, ODT import/export support.
4. **Phase 4 — PDF Engine**:
   - PDF Viewer (render pages via PyMuPDF, zoom, search, text selection/copy, thumbnails).
   - PDF Import (extract text, paragraphs, tables, images + optional Tesseract OCR for scanned PDFs).
   - PDF Export (LibreOffice Headless primary + PyMuPDF/ReportLab Unicode fallback) + Print.
5. **Phase 5 & 6 — Advanced Word & Productivity**:
   - Insert: Cover Page, Blank Page, Page/Section Break, Tables (insert/delete/merge/split/shading/borders/header row), Images (resize/rotate/align/border/caption), Shapes/Text Box, Hyperlink, Bookmark, Header/Footer/Page Number, Symbols & LaTeX Equation Editor (KaTeX offline).
   - Layout: Margins, Orientation, Paper Size, Columns, Page Color, Page Borders, Section management.
   - References: Dynamic Table of Contents from Headings, Footnotes, Endnotes, Captions, Citations/Bibliography.
   - Review: Offline Spellcheck (built-in dictionary + custom words), Comments, Track Changes (insert/delete/accept/reject), Compare Documents, Document Inspection.
   - Productivity: Debounced Autosave, Recovery Snapshots, Version History, Templates, Local File Browser.
6. **Phase 7 & 8 — QA & Desktop Packaging**:
   - Backend unit & integration tests (including DOCX round-trip, PDF round-trip, Vietnamese Unicode, large tables, images, multi-page).
   - Frontend build & live E2E verification.
   - Electron desktop wrapper (`desktop/`) + Windows build & offline guide.
