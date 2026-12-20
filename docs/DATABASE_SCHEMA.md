# Database Schema (SQLite)

All metadata, document models, version snapshots, comments, and settings are stored locally in `backend/db.sqlite3`.

## 1. `documents_document`
| Column | Type | Notes |
|---|---|---|
| `id` | UUIDField (PK) | Unique document ID |
| `title` | CharField(255) | Document title |
| `file_format` | CharField(16) | `docx`, `pdf`, `txt`, `rtf`, `html`, `odt`, `internal` |
| `source_path` | TextField (nullable) | Original local disk path if opened from disk |
| `stored_file` | FileField (nullable) | Managed copy in `media/documents/` |
| `document_model` | JSONField | Canonical `DocumentModel` JSON |
| `editor_content` | JSONField | Tiptap/ProseMirror JSON cache |
| `page_setup` | JSONField | Paper size, orientation, margins, columns, header/footer distance |
| `styles_config` | JSONField | Custom & built-in style definitions |
| `ooxml_archive_path` | TextField (nullable) | Path to preserved original `.docx` for round-trip compatibility |
| `word_count` | IntegerField | Cached word count |
| `char_count` | IntegerField | Cached character count |
| `paragraph_count` | IntegerField | Cached paragraph count |
| `is_template` | BooleanField | Whether this document is a reusable template |
| `is_deleted` | BooleanField | Soft delete flag |
| `created_at` | DateTimeField | Creation timestamp |
| `updated_at` | DateTimeField | Last modified timestamp |
| `last_opened_at` | DateTimeField | For Recent Documents ordering |

## 2. `documents_documentasset`
| Column | Type | Notes |
|---|---|---|
| `id` | UUIDField (PK) | Asset ID |
| `document` | ForeignKey(`Document`) | Owning document |
| `filename` | CharField(255) | Original filename |
| `mime_type` | CharField(100) | e.g., `image/png`, `image/jpeg` |
| `file` | FileField | Stored in `media/assets/<doc_id>/` |
| `width` | IntegerField (nullable) | Pixel width |
| `height` | IntegerField (nullable) | Pixel height |
| `created_at` | DateTimeField | Upload timestamp |

## 3. `documents_documentcomment`
| Column | Type | Notes |
|---|---|---|
| `id` | UUIDField (PK) | Comment ID |
| `document` | ForeignKey(`Document`) | Owning document |
| `author` | CharField(120) | Local author name (from settings) |
| `content` | TextField | Comment text |
| `anchor_text` | TextField | Highlighted/anchored snippet |
| `anchor_id` | CharField(64) | Matching mark ID in editor |
| `resolved` | BooleanField | Resolved status |
| `created_at` | DateTimeField | Timestamp |
| `updated_at` | DateTimeField | Timestamp |

## 4. `versioning_documentversion`
| Column | Type | Notes |
|---|---|---|
| `id` | UUIDField (PK) | Version ID |
| `document` | ForeignKey(`Document`) | Owning document |
| `version_number` | IntegerField | Sequential version |
| `label` | CharField(255) | Optional label (e.g., "Auto-save", "Manual Save", "Before Export") |
| `is_autosave` | BooleanField | Distinguishes autosave snapshots from manual saves |
| `document_model` | JSONField | Snapshot of `DocumentModel` |
| `editor_content` | JSONField | Snapshot of `editor_content` |
| `content_hash` | CharField(64) | SHA-256 hash to prevent duplicate snapshots |
| `created_at` | DateTimeField | Snapshot timestamp |

## 5. `pdf_engine_pdfdocument`
| Column | Type | Notes |
|---|---|---|
| `id` | UUIDField (PK) | PDF record ID |
| `title` | CharField(255) | PDF title |
| `file` | FileField | Stored PDF file in `media/pdfs/` |
| `page_count` | IntegerField | Total pages |
| `metadata` | JSONField | Author, creator, subject, page dimensions |
| `linked_document` | ForeignKey(`Document`, null) | Optional editable document created via PDF Import |
| `created_at` | DateTimeField | Timestamp |

## 6. `settings_appsetting`
| Column | Type | Notes |
|---|---|---|
| `key` | CharField(100, PK) | Setting key (e.g., `author_name`, `autosave_interval_ms`, `default_paper_size`) |
| `value` | JSONField | Setting value |
| `updated_at` | DateTimeField | Timestamp |
