# Offline Word — Desktop Document Editor

An offline-first desktop document editor modeled after Microsoft Word, built with **React + TypeScript + Tiptap/ProseMirror** and **Python + Django + DRF + SQLite**.

## Architecture & Documentation
- [Architecture Document](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Specification](docs/API_SPECIFICATION.md)
- [Canonical Document Model](docs/DOCUMENT_MODEL.md)
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md)
- [Feature Matrix & Limitations](docs/FEATURE_MATRIX.md)
- [Test Report](docs/TEST_REPORT.md)

## Quick Start (100% Offline After Setup)

### 1. Backend (Python 3.11+ / Django / SQLite)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r ..\requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000 --noreload
```

### 2. Frontend (Node.js 20+ / React / Vite)
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```
Open `http://localhost:5173/`.

### 3. Production Build & Windows Desktop Packaging (Electron)
```powershell
cd frontend
npm.cmd run build
cd ..\desktop
npm.cmd install
npm.cmd run build-win
```

### 4. Optional Local Tools (Enhanced Fidelity)
- **LibreOffice Headless** (`soffice.exe`): Enables high-fidelity DOCX → PDF conversion. When absent, Offline Word automatically uses its built-in **ReportLab + Windows TrueType Unicode** PDF engine.
- **Tesseract OCR** (`tesseract.exe`): Enables OCR on scanned PDFs during `Import PDF (Editable)`.

## Running Tests
```powershell
.\backend\.venv\Scripts\pytest.exe -v
```
