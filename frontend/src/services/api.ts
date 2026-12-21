import { DocumentRecord, DocumentSummary, DocumentVersionItem, PageSetup, SystemCapabilities } from '../types/document';

const apiPort =
  typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('apiPort')
    : null;

const API_BASE =
  typeof window !== 'undefined' && window.location.protocol === 'file:'
    ? `http://127.0.0.1:${apiPort || '8000'}/api`
    : '/api';

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      msg = err.error || err.detail || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  // Documents
  listDocuments: (params?: { recent?: boolean; templates?: boolean; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.recent) sp.set('recent', 'true');
    if (params?.templates) sp.set('templates', 'true');
    if (params?.q) sp.set('q', params.q);
    return fetch(`${API_BASE}/documents/?${sp.toString()}`).then((r) => handleJson<DocumentSummary[]>(r));
  },

  createDocument: (title = 'Untitled Document', templateId?: string) =>
    fetch(`${API_BASE}/documents/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, template_id: templateId }),
    }).then((r) => handleJson<DocumentRecord>(r)),

  getDocument: (id: string) =>
    fetch(`${API_BASE}/documents/${id}/`).then((r) => handleJson<DocumentRecord>(r)),

  updateDocumentMeta: (id: string, data: Partial<{ title: string; page_setup: PageSetup; styles_config: any; is_template: boolean }>) =>
    fetch(`${API_BASE}/documents/${id}/`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).then((r) => handleJson<DocumentRecord>(r)),

  deleteDocument: (id: string) =>
    fetch(`${API_BASE}/documents/${id}/`, { method: 'DELETE' }).then((r) => handleJson<void>(r)),

  saveDocument: (
    id: string,
    payload: {
      title: string;
      editor_content: any;
      page_setup: PageSetup;
      styles_config: any;
      is_autosave: boolean;
      label?: string;
      expected_updated_at?: string;
      force?: boolean;
    }
  ) =>
    fetch(`${API_BASE}/documents/${id}/save/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then((r) =>
      handleJson<{
        id: string;
        title: string;
        updated_at: string;
        word_count: number;
        char_count: number;
        paragraph_count: number;
        version_id: string;
        version_number: number;
      }>(r)
    ),

  duplicateDocument: (id: string, title?: string) =>
    fetch(`${API_BASE}/documents/${id}/duplicate/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
    }).then((r) => handleJson<DocumentRecord>(r)),

  uploadImage: (id: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return fetch(`${API_BASE}/documents/${id}/upload-image/`, {
      method: 'POST',
      body: fd,
    }).then((r) => handleJson<{ id: string; url: string; width: number; height: number; filename: string }>(r));
  },

  // Import / Export
  importDocxOrOther: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return fetch(`${API_BASE}/documents/import/docx/`, { method: 'POST', body: fd }).then((r) =>
      handleJson<DocumentRecord>(r)
    );
  },

  importPdfEditable: (file: File, useOcr = false) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('use_ocr', String(useOcr));
    return fetch(`${API_BASE}/documents/import/pdf/`, { method: 'POST', body: fd }).then((r) =>
      handleJson<{ document: DocumentRecord; warnings: string[] }>(r)
    );
  },

  exportDocxUrl: (id: string) => `${API_BASE}/documents/${id}/export/docx/`,
  exportOtherUrl: (id: string, fmt: 'txt' | 'rtf' | 'html') => `${API_BASE}/documents/${id}/export/${fmt}/`,

  exportPdf: async (id: string, options?: { paper_size?: string; page_range?: string }) => {
    const res = await fetch(`${API_BASE}/documents/${id}/export/pdf/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options || {}),
    });
    if (!res.ok) {
      throw new Error(`PDF export failed (${res.status})`);
    }
    const engine = res.headers.get('X-PDF-Engine') || 'unknown';
    const blob = await res.blob();
    return { blob, engine };
  },

  // Comments
  addComment: (id: string, payload: { author: string; content: string; anchor_text: string; anchor_id: string }) =>
    fetch(`${API_BASE}/documents/${id}/comments/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then((r) => handleJson<any>(r)),

  updateComment: (id: string, commentId: string, data: Partial<{ content: string; resolved: boolean }>) =>
    fetch(`${API_BASE}/documents/${id}/comments/${commentId}/`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).then((r) => handleJson<any>(r)),

  deleteComment: (id: string, commentId: string) =>
    fetch(`${API_BASE}/documents/${id}/comments/${commentId}/`, { method: 'DELETE' }).then((r) =>
      handleJson<void>(r)
    ),

  // Versions & Compare
  listVersions: (id: string) =>
    fetch(`${API_BASE}/documents/${id}/versions/`).then((r) => handleJson<DocumentVersionItem[]>(r)),

  createVersion: (id: string, label: string) =>
    fetch(`${API_BASE}/documents/${id}/versions/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label }),
    }).then((r) => handleJson<DocumentVersionItem>(r)),

  restoreVersion: (id: string, versionId: string) =>
    fetch(`${API_BASE}/documents/${id}/restore/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version_id: versionId }),
    }).then((r) => handleJson<DocumentRecord>(r)),

  compareDocuments: (id: string, otherDocumentId: string) =>
    fetch(`${API_BASE}/documents/${id}/compare/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ other_document_id: otherDocumentId }),
    }).then((r) => handleJson<{ diff: string[]; from_title: string; to_title: string }>(r)),

  // PDF Viewer
  openPdfViewer: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return fetch(`${API_BASE}/pdf/open/`, { method: 'POST', body: fd }).then((r) =>
      handleJson<{ id: string; title: string; page_count: number; metadata: any }>(r)
    );
  },

  getPdfPage: (pdfId: string, pageNum: number, zoom = 1.0) =>
    fetch(`${API_BASE}/pdf/${pdfId}/pages/${pageNum}/?zoom=${zoom}`).then((r) =>
      handleJson<{
        page: number;
        page_count: number;
        width: number;
        height: number;
        image_base64: string;
        spans: Array<{ text: string; x: number; y: number; w: number; h: number; font_size: number }>;
        plain_text: string;
      }>(r)
    ),

  searchPdf: (pdfId: string, q: string) =>
    fetch(`${API_BASE}/pdf/${pdfId}/search/?q=${encodeURIComponent(q)}`).then((r) =>
      handleJson<{ query: string; results: Array<{ page: number; count: number; boxes: any[] }> }>(r)
    ),

  pdfThumbnailUrl: (pdfId: string, pageNum: number) => `${API_BASE}/pdf/${pdfId}/thumbnail/${pageNum}/`,

  // File Manager & System
  browseFiles: (path?: string) =>
    fetch(`${API_BASE}/files/browse/${path ? `?path=${encodeURIComponent(path)}` : ''}`).then((r) =>
      handleJson<{ current_path: string; parent_path: string | null; entries: any[] }>(r)
    ),

  getSystemSettings: () =>
    fetch(`${API_BASE}/system/settings/`).then((r) =>
      handleJson<{ settings: Record<string, any>; capabilities: SystemCapabilities }>(r)
    ),

  updateSystemSettings: (data: Record<string, any>) =>
    fetch(`${API_BASE}/system/settings/`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).then((r) => handleJson<{ settings: Record<string, any>; capabilities: SystemCapabilities }>(r)),
};
