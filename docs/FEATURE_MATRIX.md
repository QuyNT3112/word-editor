# Feature Matrix & Known Limitations

## Completed Features
- **Offline-First Core**: Zero internet, zero CDN, zero external APIs, local SQLite storage, local media assets.
- **Word-Style UI**: Title Bar, Quick Access Toolbar, 8-Tab Ribbon (`File`, `Home`, `Insert`, `Layout`, `References`, `Review`, `View`, `Help`), Navigation Pane (Headings, Recent, Templates), Horizontal & Vertical Rulers, Status Bar, Zoom (50%–200%), Print/Web/Draft View modes, Multi-tab Documents & PDFs.
- **Core Editing (`Home`)**: Cut/Copy/Paste, Format Painter, Undo/Redo, Font Family (local Windows fonts), Font Size, A+/A-, Bold, Italic, Underline, Strikethrough, Subscript, Superscript, Text Color, Highlight, Change Case, Clear Formatting, Align L/C/R/J, Bullets, Numbering, Indent, Line Spacing, Styles (Normal, Title, Subtitle, Heading 1–4, Quote), Find & Replace.
- **Insert**: Cover Page, Page Break, Tables (Insert 3x3, +Row, +Col, -Row, -Col, Merge, Split, Delete), Image Upload & Drag-and-Drop, Text Box, Divider, Hyperlink, Special/Math Symbols, Offline LaTeX Equation Editor (KaTeX).
- **Layout**: Margins (Normal/Narrow/Wide), Orientation (Portrait/Landscape), Paper Size (A4/Letter/Legal/A5), Columns (1–3), Section Break, Page Background Color.
- **References**: Automatic Table of Contents from Headings, Footnotes, Captions.
- **Review**: Spellcheck Toggle, Comments Pane (Add, Edit, Resolve, Delete), Track Changes (`w:ins`/`w:del`), Accept/Reject All, Compare Documents, Version History & Restore.
- **DOCX Engine**: Canonical `DocumentModel` <-> `EditorModel` <-> OOXML (`python-docx` + `lxml` + `zipfile`), `OoxmlCompatibilityLayer` (ZIP/XML integrity check + customXml/theme preservation), TXT/RTF/HTML/ODT support.
- **PDF Engine**: Separate **PDF Viewer** (page render, thumbnails, zoom, selectable text spans, search highlight) and **PDF Import** (text, tables, images, optional Tesseract OCR with layout-reflow notice) and **PDF Export** (LibreOffice Headless primary + ReportLab Windows Unicode TTF fallback).
- **Productivity**: Debounced Autosave, SHA-256 deduplicated Version Snapshots, Conflict Detection (HTTP 409), Local File Browser with path-traversal protection.

## Known Limitations
1. **PDF-to-DOCX Reflow**: Converting arbitrary PDFs to editable documents extracts paragraphs, tables, and images into a flowing document model; complex fixed-position magazine/brochure layouts may reflow.
2. **LibreOffice & Tesseract Optional**: If LibreOffice is not installed on the host Windows machine, PDF export uses the built-in ReportLab Unicode fallback (which supports Vietnamese diacritics, headings, tables, and images, though complex OOXML margins/headers render more simply than LibreOffice). OCR requires Tesseract installed locally.
3. **Browser Spellcheck**: Offline spellchecking relies on the Chromium/OS local dictionary rather than a separate bundled Hunspell dictionary.
