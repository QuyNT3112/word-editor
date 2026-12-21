import React, { useCallback, useEffect, useRef } from 'react';
import { useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import FontFamily from '@tiptap/extension-font-family';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import CharacterCount from '@tiptap/extension-character-count';
import Placeholder from '@tiptap/extension-placeholder';

import {
  CommentMark,
  EquationBlockNode,
  FontSizeExtension,
  FootnoteRefNode,
  PageBreakNode,
  ParagraphFormattingExtension,
  SectionBreakNode,
  TocBlockNode,
  TrackDeleteMark,
  TrackInsertMark,
} from './extensions/wordExtensions';
import { api } from './services/api';
import { useEditorStore } from './stores/useEditorStore';
import { TitleBar } from './components/TitleBar';
import { RibbonToolbar } from './ribbon/RibbonToolbar';
import { NavigationPane } from './components/NavigationPane';
import { DocumentWorkspace } from './components/DocumentWorkspace';
import { PdfViewerWorkspace } from './components/PdfViewerWorkspace';
import { CommentsPane } from './components/CommentsPane';
import { StatusBar } from './components/StatusBar';
import { Modals } from './components/Modals';

export function App() {
  const {
    tabs,
    activeTabId,
    openDocumentTab,
    openPdfTab,
    closeTab,
    updateActiveDocument,
    setSaveStatus,
    setStatusMessage,
    setCapabilities,
    toggleFindReplace,
    autosaveEnabled,
    spellcheckEnabled,
    trackChanges,
    authorName,
  } = useEditorStore();

  const activeTab = tabs.find((t) => t.tabId === activeTabId);
  const activeDoc = activeTab?.document;
  const activeDocIdRef = useRef<string | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const syncContentTimerRef = useRef<number | null>(null);
  const suppressUpdateRef = useRef(false);
  const prevSpellcheckRef = useRef(spellcheckEnabled);

  const editor = useEditor({
    shouldRerenderOnTransaction: false,
    extensions: [
      StarterKit.configure({ history: { depth: 100 } }),
      Underline,
      TextStyle,
      FontSizeExtension,
      ParagraphFormattingExtension,
      Color,
      FontFamily,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Subscript,
      Superscript,
      Link.configure({ openOnClick: false }),
      Image.configure({ inline: false, allowBase64: true }),
      Table.configure({ resizable: true }),
      TableRow,
      TableCell,
      TableHeader,
      CharacterCount,
      Placeholder.configure({ placeholder: 'Start typing your document...' }),
      PageBreakNode,
      SectionBreakNode,
      EquationBlockNode,
      TocBlockNode,
      FootnoteRefNode,
      CommentMark,
      TrackInsertMark,
      TrackDeleteMark,
    ],
    editorProps: {
      attributes: {
        spellcheck: spellcheckEnabled ? 'true' : 'false',
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (suppressUpdateRef.current) return;
      const state = useEditorStore.getState();
      const currentTab = state.tabs.find((t) => t.tabId === state.activeTabId);
      if (currentTab && !currentTab.dirty) {
        useEditorStore.setState((s) => ({
          tabs: s.tabs.map((t) => (t.tabId === currentTab.tabId ? { ...t, dirty: true } : t)),
          saveStatus: 'unsaved',
        }));
      }
      if (syncContentTimerRef.current) window.clearTimeout(syncContentTimerRef.current);
      syncContentTimerRef.current = window.setTimeout(() => {
        const json = ed.getJSON();
        updateActiveDocument((doc) => ({ ...doc, editor_content: json }), true);
      }, 500);
    },
  });

  // Update spellcheck attribute only when toggled
  useEffect(() => {
    if (!editor || prevSpellcheckRef.current === spellcheckEnabled) return;
    prevSpellcheckRef.current = spellcheckEnabled;
    editor.setOptions({
      editorProps: { attributes: { spellcheck: spellcheckEnabled ? 'true' : 'false' } },
    });
  }, [editor, spellcheckEnabled]);

  // Sync editor content when switching active document tab
  useEffect(() => {
    if (!editor || !activeDoc) return;
    if (activeDocIdRef.current !== activeDoc.id) {
      activeDocIdRef.current = activeDoc.id;
      suppressUpdateRef.current = true;
      editor.commands.setContent(activeDoc.editor_content || { type: 'doc', content: [{ type: 'paragraph' }] }, false);
      suppressUpdateRef.current = false;
      requestAnimationFrame(() => {
        editor.commands.focus('end');
      });
    }
  }, [editor, activeDoc?.id]);

  // Initial load: fetch capabilities + open recent or create blank doc in parallel
  useEffect(() => {
    (async () => {
      try {
        const [sys, recent] = await Promise.all([
          api.getSystemSettings(),
          api.listDocuments({ recent: true }),
        ]);
        setCapabilities(sys.capabilities, sys.settings.author_name);
        if (recent.length > 0) {
          const full = await api.getDocument(recent[0].id);
          openDocumentTab(full);
        } else {
          const created = await api.createDocument('Untitled Document');
          openDocumentTab(created);
        }
      } catch (err: any) {
        setStatusMessage(`Backend connection error: ${err.message}`);
      }
    })();
  }, []);

  const handleSave = useCallback(
    async (isAutosave = false) => {
      const state = useEditorStore.getState();
      const tab = state.tabs.find((t) => t.tabId === state.activeTabId);
      const doc = tab?.document;
      if (!doc || !editor) return;

      setSaveStatus('saving');
      try {
        const content = editor.getJSON();
        const res = await api.saveDocument(doc.id, {
          title: doc.title,
          editor_content: content,
          page_setup: doc.page_setup,
          styles_config: doc.styles_config,
          is_autosave: isAutosave,
          force: true,
        });
        updateActiveDocument(
          (d) => ({
            ...d,
            updated_at: res.updated_at,
            word_count: res.word_count,
            char_count: res.char_count,
            paragraph_count: res.paragraph_count,
          }),
          false
        );
        // Clear dirty flag
        useEditorStore.setState((s) => ({
          tabs: s.tabs.map((t) => (t.tabId === tab.tabId ? { ...t, dirty: false } : t)),
        }));
        setSaveStatus('saved', res.updated_at);
      } catch (err: any) {
        setSaveStatus('error');
        setStatusMessage(`Save failed: ${err.message}`);
      }
    },
    [editor]
  );

  // Debounced Autosave
  useEffect(() => {
    if (!autosaveEnabled || !activeTab?.dirty || !activeDoc) return;
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      handleSave(true);
    }, 2500);
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [autosaveEnabled, activeTab?.dirty, activeDoc?.editor_content, activeDoc?.page_setup, activeDoc?.title, handleSave]);

  const handleNewDocument = useCallback(async () => {
    const doc = await api.createDocument('Untitled Document');
    openDocumentTab(doc);
    setStatusMessage('Created new blank document.');
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave(false);
      } else if (e.ctrlKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleNewDocument();
      } else if (e.ctrlKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFindReplace(true);
      } else if (e.ctrlKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        toggleFindReplace(true);
      } else if (e.ctrlKey && e.key === 'Enter' && editor?.isFocused) {
        e.preventDefault();
        editor.chain().focus().insertContent({ type: 'pageBreak' }).run();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, handleNewDocument, editor]);

  const handleSaveCopy = async () => {
    if (!activeDoc) return;
    await handleSave(false);
    const copy = await api.duplicateDocument(activeDoc.id, `${activeDoc.title} (Copy)`);
    openDocumentTab(copy);
    setStatusMessage(`Saved copy "${copy.title}".`);
  };

  const handleDeleteDoc = async () => {
    if (!activeDoc || !activeTab) return;
    if (!window.confirm(`Delete "${activeDoc.title}"?`)) return;
    await api.deleteDocument(activeDoc.id);
    closeTab(activeTab.tabId);
    setStatusMessage(`Deleted "${activeDoc.title}".`);
  };

  const handleImportDocx = async (file: File) => {
    setStatusMessage(`Importing ${file.name}...`);
    try {
      const doc = await api.importDocxOrOther(file);
      openDocumentTab(doc);
      setStatusMessage(`Imported "${file.name}" successfully.`);
    } catch (err: any) {
      setStatusMessage(`Import error: ${err.message}`);
    }
  };

  const handleImportPdfEditable = async (file: File, useOcr: boolean) => {
    setStatusMessage(`Extracting editable content from ${file.name}...`);
    try {
      const res = await api.importPdfEditable(file, useOcr);
      openDocumentTab(res.document);
      setStatusMessage(res.warnings?.[0] || `Imported PDF "${file.name}".`);
    } catch (err: any) {
      setStatusMessage(`PDF import error: ${err.message}`);
    }
  };

  const handleOpenPdfViewer = async (file: File) => {
    setStatusMessage(`Opening PDF Viewer for ${file.name}...`);
    try {
      const pdf = await api.openPdfViewer(file);
      openPdfTab(pdf);
      setStatusMessage(`Opened "${pdf.title}" (${pdf.page_count} pages).`);
    } catch (err: any) {
      setStatusMessage(`PDF open error: ${err.message}`);
    }
  };

  const handleExportDocx = async () => {
    if (!activeDoc) return;
    await handleSave(false);
    window.open(api.exportDocxUrl(activeDoc.id), '_blank');
    setStatusMessage('Exported DOCX.');
  };

  const handleExportPdf = async () => {
    if (!activeDoc) return;
    await handleSave(false);
    setStatusMessage('Generating PDF...');
    try {
      const { blob, engine } = await api.exportPdf(activeDoc.id, {
        paper_size: activeDoc.page_setup.paper_size,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeDoc.title || 'document'}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage(`Exported PDF via ${engine}.`);
    } catch (err: any) {
      setStatusMessage(`PDF export error: ${err.message}`);
    }
  };

  const handleExportOther = async (fmt: 'txt' | 'rtf' | 'html') => {
    if (!activeDoc) return;
    await handleSave(false);
    window.open(api.exportOtherUrl(activeDoc.id, fmt), '_blank');
  };

  const handleUploadImage = async (file: File) => {
    if (!activeDoc || !editor) return;
    try {
      const asset = await api.uploadImage(activeDoc.id, file);
      editor.chain().focus().setImage({ src: asset.url, alt: asset.filename }).run();
      setStatusMessage(`Inserted image "${asset.filename}".`);
    } catch (err: any) {
      setStatusMessage(`Image upload failed: ${err.message}`);
    }
  };

  const handleAddComment = async () => {
    if (!activeDoc || !editor) return;
    const { from, to } = editor.state.selection;
    const anchorText = from !== to ? editor.state.doc.textBetween(from, to, ' ') : '';
    const content = window.prompt('Comment text:');
    if (!content) return;
    const anchorId = `cm-${Date.now()}`;
    if (from !== to) {
      editor.chain().focus().setMark('commentMark', { commentId: anchorId }).run();
    }
    const created = await api.addComment(activeDoc.id, {
      author: authorName,
      content,
      anchor_text: anchorText,
      anchor_id: anchorId,
    });
    updateActiveDocument((d) => ({ ...d, comments: [...(d.comments || []), created] }), false);
    useEditorStore.setState({ showCommentsPane: true });
  };

  const handleAcceptAllChanges = () => {
    if (!editor) return;
    const json = editor.getJSON();
    const strip = (node: any): any => {
      if (node.type === 'text' && node.marks) {
        const isDel = node.marks.some((m: any) => m.type === 'trackDelete');
        if (isDel) return null;
        node.marks = node.marks.filter((m: any) => m.type !== 'trackInsert');
      }
      if (Array.isArray(node.content)) {
        node.content = node.content.map(strip).filter(Boolean);
      }
      return node;
    };
    editor.commands.setContent(strip(json), true);
    setStatusMessage('Accepted all tracked changes.');
  };

  const handleRejectAllChanges = () => {
    if (!editor) return;
    const json = editor.getJSON();
    const strip = (node: any): any => {
      if (node.type === 'text' && node.marks) {
        const isIns = node.marks.some((m: any) => m.type === 'trackInsert');
        if (isIns) return null;
        node.marks = node.marks.filter((m: any) => m.type !== 'trackDelete');
      }
      if (Array.isArray(node.content)) {
        node.content = node.content.map(strip).filter(Boolean);
      }
      return node;
    };
    editor.commands.setContent(strip(json), true);
    setStatusMessage('Rejected all tracked changes.');
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!activeDoc || !editor) return;
    const restored = await api.restoreVersion(activeDoc.id, versionId);
    suppressUpdateRef.current = true;
    editor.commands.setContent(restored.editor_content, false);
    suppressUpdateRef.current = false;
    openDocumentTab(restored);
    setStatusMessage('Restored selected version.');
  };

  // Track changes keyboard wrapper: mark newly typed text when trackChanges is ON
  useEffect(() => {
    if (!editor) return;
    if (trackChanges) {
      editor.chain().setMark('trackInsert', { author: authorName, date: new Date().toISOString() }).run();
    } else {
      editor.chain().unsetMark('trackInsert').run();
    }
  }, [trackChanges, editor, authorName]);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#E5E7EB]">
      <TitleBar editor={editor} onNewDocument={handleNewDocument} onSave={handleSave} />
      <RibbonToolbar
        editor={editor}
        onNewDocument={handleNewDocument}
        onSave={() => handleSave(false)}
        onSaveCopy={handleSaveCopy}
        onDeleteDoc={handleDeleteDoc}
        onImportDocx={handleImportDocx}
        onImportPdfEditable={handleImportPdfEditable}
        onOpenPdfViewer={handleOpenPdfViewer}
        onExportDocx={handleExportDocx}
        onExportPdf={handleExportPdf}
        onExportOther={handleExportOther}
        onUploadImage={handleUploadImage}
        onAddComment={handleAddComment}
        onAcceptAllChanges={handleAcceptAllChanges}
        onRejectAllChanges={handleRejectAllChanges}
      />

      <div className="flex-1 flex overflow-hidden">
        <NavigationPane
          editor={editor}
          onOpenDocumentById={async (id) => {
            const doc = await api.getDocument(id);
            openDocumentTab(doc);
          }}
          onCreateFromTemplate={async (templateId, title) => {
            const doc = await api.createDocument(title, templateId);
            openDocumentTab(doc);
          }}
        />

        {activeTab?.kind === 'pdf' ? (
          <PdfViewerWorkspace onConvertToEditable={() => {}} />
        ) : activeTab?.kind === 'document' ? (
          <DocumentWorkspace editor={editor} onDropImage={handleUploadImage} />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-gray-500 gap-3">
            <p className="text-sm">No document open.</p>
            <button
              onClick={handleNewDocument}
              className="px-4 py-2 bg-[#185ABD] text-white rounded text-xs font-medium hover:bg-[#104493]"
            >
              Create New Document
            </button>
          </div>
        )}

        <CommentsPane />
      </div>

      <StatusBar editor={editor} />
      <Modals editor={editor} onRestoreVersion={handleRestoreVersion} />
    </div>
  );
}

export default App;
