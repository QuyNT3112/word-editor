import { create } from 'zustand';
import {
  DocumentRecord,
  OpenTab,
  PageSetup,
  RibbonTabName,
  SystemCapabilities,
  ViewMode,
} from '../types/document';

interface EditorState {
  tabs: OpenTab[];
  activeTabId: string | null;
  ribbonTab: RibbonTabName;
  viewMode: ViewMode;
  zoom: number;
  showRuler: boolean;
  showGridlines: boolean;
  showNavPane: boolean;
  showCommentsPane: boolean;
  showFindReplace: boolean;
  showVersionHistory: boolean;
  showCompareModal: boolean;
  showPropertiesModal: boolean;
  showEquationModal: boolean;
  showSymbolModal: boolean;
  showFileBrowser: boolean;
  trackChanges: boolean;
  spellcheckEnabled: boolean;
  autosaveEnabled: boolean;
  saveStatus: 'saved' | 'saving' | 'unsaved' | 'error';
  lastSavedAt: string | null;
  statusMessage: string | null;
  authorName: string;
  capabilities: SystemCapabilities;
  formatPainterMarks: any | null;

  setRibbonTab: (tab: RibbonTabName) => void;
  setViewMode: (mode: ViewMode) => void;
  setZoom: (zoom: number) => void;
  toggleRuler: () => void;
  toggleGridlines: () => void;
  toggleNavPane: () => void;
  toggleCommentsPane: () => void;
  toggleFindReplace: (open?: boolean) => void;
  toggleVersionHistory: (open?: boolean) => void;
  toggleCompareModal: (open?: boolean) => void;
  togglePropertiesModal: (open?: boolean) => void;
  toggleEquationModal: (open?: boolean) => void;
  toggleSymbolModal: (open?: boolean) => void;
  toggleFileBrowser: (open?: boolean) => void;
  toggleTrackChanges: () => void;
  toggleSpellcheck: () => void;
  toggleAutosave: () => void;
  setSaveStatus: (status: 'saved' | 'saving' | 'unsaved' | 'error', savedAt?: string) => void;
  setStatusMessage: (msg: string | null) => void;
  setCapabilities: (caps: SystemCapabilities, authorName?: string) => void;
  setFormatPainterMarks: (marks: any | null) => void;

  openDocumentTab: (doc: DocumentRecord) => void;
  openPdfTab: (pdf: { id: string; title: string; page_count: number }) => void;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  updateActiveDocument: (updater: (doc: DocumentRecord) => DocumentRecord, markDirty?: boolean) => void;
  updateActivePageSetup: (patch: Partial<PageSetup>) => void;
  updatePdfTab: (tabId: string, patch: Partial<{ currentPage: number; zoom: number }>) => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  tabs: [],
  activeTabId: null,
  ribbonTab: 'Home',
  viewMode: 'print',
  zoom: 100,
  showRuler: true,
  showGridlines: false,
  showNavPane: true,
  showCommentsPane: false,
  showFindReplace: false,
  showVersionHistory: false,
  showCompareModal: false,
  showPropertiesModal: false,
  showEquationModal: false,
  showSymbolModal: false,
  showFileBrowser: false,
  trackChanges: false,
  spellcheckEnabled: true,
  autosaveEnabled: true,
  saveStatus: 'saved',
  lastSavedAt: null,
  statusMessage: null,
  authorName: 'Local User',
  capabilities: {
    offline_mode: true,
    libreoffice_available: false,
    libreoffice_path: null,
    tesseract_available: false,
    tesseract_path: null,
    installed_fonts: ['Calibri', 'Arial', 'Times New Roman', 'Aptos'],
  },
  formatPainterMarks: null,

  setRibbonTab: (ribbonTab) => set({ ribbonTab }),
  setViewMode: (viewMode) => set({ viewMode }),
  setZoom: (zoom) => set({ zoom: Math.max(50, Math.min(200, zoom)) }),
  toggleRuler: () => set((s) => ({ showRuler: !s.showRuler })),
  toggleGridlines: () => set((s) => ({ showGridlines: !s.showGridlines })),
  toggleNavPane: () => set((s) => ({ showNavPane: !s.showNavPane })),
  toggleCommentsPane: () => set((s) => ({ showCommentsPane: !s.showCommentsPane })),
  toggleFindReplace: (open) => set((s) => ({ showFindReplace: open ?? !s.showFindReplace })),
  toggleVersionHistory: (open) => set((s) => ({ showVersionHistory: open ?? !s.showVersionHistory })),
  toggleCompareModal: (open) => set((s) => ({ showCompareModal: open ?? !s.showCompareModal })),
  togglePropertiesModal: (open) => set((s) => ({ showPropertiesModal: open ?? !s.showPropertiesModal })),
  toggleEquationModal: (open) => set((s) => ({ showEquationModal: open ?? !s.showEquationModal })),
  toggleSymbolModal: (open) => set((s) => ({ showSymbolModal: open ?? !s.showSymbolModal })),
  toggleFileBrowser: (open) => set((s) => ({ showFileBrowser: open ?? !s.showFileBrowser })),
  toggleTrackChanges: () => set((s) => ({ trackChanges: !s.trackChanges })),
  toggleSpellcheck: () => set((s) => ({ spellcheckEnabled: !s.spellcheckEnabled })),
  toggleAutosave: () => set((s) => ({ autosaveEnabled: !s.autosaveEnabled })),
  setSaveStatus: (saveStatus, savedAt) =>
    set((s) => ({ saveStatus, lastSavedAt: savedAt ?? s.lastSavedAt })),
  setStatusMessage: (statusMessage) => set({ statusMessage }),
  setCapabilities: (capabilities, authorName) =>
    set((s) => ({ capabilities, authorName: authorName || s.authorName })),
  setFormatPainterMarks: (formatPainterMarks) => set({ formatPainterMarks }),

  openDocumentTab: (doc) =>
    set((s) => {
      const existing = s.tabs.find((t) => t.kind === 'document' && t.document?.id === doc.id);
      if (existing) {
        return {
          activeTabId: existing.tabId,
          ribbonTab: 'Home',
          tabs: s.tabs.map((t) => (t.tabId === existing.tabId ? { ...t, document: doc, title: doc.title } : t)),
        };
      }
      const tabId = `doc-${doc.id}`;
      return {
        tabs: [...s.tabs, { tabId, kind: 'document', title: doc.title, dirty: false, document: doc }],
        activeTabId: tabId,
        ribbonTab: 'Home',
        saveStatus: 'saved',
      };
    }),

  openPdfTab: (pdf) =>
    set((s) => {
      const tabId = `pdf-${pdf.id}`;
      return {
        tabs: [
          ...s.tabs,
          {
            tabId,
            kind: 'pdf',
            title: pdf.title,
            dirty: false,
            pdf: { pdfId: pdf.id, title: pdf.title, pageCount: pdf.page_count, currentPage: 1, zoom: 1.0 },
          },
        ],
        activeTabId: tabId,
      };
    }),

  closeTab: (tabId) =>
    set((s) => {
      const remaining = s.tabs.filter((t) => t.tabId !== tabId);
      let nextActive = s.activeTabId;
      if (s.activeTabId === tabId) {
        nextActive = remaining.length > 0 ? remaining[remaining.length - 1].tabId : null;
      }
      return { tabs: remaining, activeTabId: nextActive };
    }),

  setActiveTab: (activeTabId) => set({ activeTabId }),

  updateActiveDocument: (updater, markDirty = true) =>
    set((s) => ({
      saveStatus: markDirty ? 'unsaved' : s.saveStatus,
      tabs: s.tabs.map((t) => {
        if (t.tabId !== s.activeTabId || !t.document) return t;
        const updated = updater(t.document);
        return { ...t, document: updated, title: updated.title, dirty: markDirty ? true : t.dirty };
      }),
    })),

  updateActivePageSetup: (patch) =>
    set((s) => ({
      saveStatus: 'unsaved',
      tabs: s.tabs.map((t) => {
        if (t.tabId !== s.activeTabId || !t.document) return t;
        const nextSetup = { ...t.document.page_setup, ...patch };
        return {
          ...t,
          dirty: true,
          document: { ...t.document, page_setup: nextSetup },
        };
      }),
    })),

  updatePdfTab: (tabId, patch) =>
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.tabId === tabId && t.pdf ? { ...t, pdf: { ...t.pdf, ...patch } } : t
      ),
    })),
}));
