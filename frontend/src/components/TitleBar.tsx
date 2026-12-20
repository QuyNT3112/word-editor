import React, { useState } from 'react';
import { Editor } from '@tiptap/react';
import {
  FileText,
  Save,
  Undo2,
  Redo2,
  Printer,
  FilePlus,
  X,
  WifiOff,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useEditorStore } from '../stores/useEditorStore';

interface TitleBarProps {
  editor: Editor | null;
  onNewDocument: () => void;
  onSave: (isAutosave?: boolean) => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({ editor, onNewDocument, onSave }) => {
  const { tabs, activeTabId, setActiveTab, closeTab, saveStatus, updateActiveDocument } = useEditorStore();
  const activeTab = tabs.find((t) => t.tabId === activeTabId);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');

  const startRename = () => {
    if (!activeTab?.document) return;
    setDraftTitle(activeTab.document.title);
    setEditingTitle(true);
  };

  const commitRename = () => {
    setEditingTitle(false);
    const trimmed = draftTitle.trim();
    if (trimmed && activeTab?.document && trimmed !== activeTab.document.title) {
      updateActiveDocument((doc) => ({ ...doc, title: trimmed }), true);
    }
  };

  return (
    <header className="no-print bg-[#185ABD] text-white select-none">
      {/* Top Bar: QAT + Title + Offline Badge */}
      <div className="h-9 px-3 flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-1.5 font-semibold tracking-wide mr-3">
            <FileText className="w-4 h-4" />
            <span>Offline Word</span>
          </div>

          {/* Quick Access Toolbar */}
          <button
            onClick={onNewDocument}
            title="New Document (Ctrl+N)"
            className="p-1.5 rounded hover:bg-white/15 transition"
          >
            <FilePlus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onSave(false)}
            disabled={!activeTab?.document}
            title="Save (Ctrl+S)"
            className="p-1.5 rounded hover:bg-white/15 transition disabled:opacity-40"
          >
            <Save className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => editor?.chain().focus().undo().run()}
            disabled={!editor?.can().undo()}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded hover:bg-white/15 transition disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => editor?.chain().focus().redo().run()}
            disabled={!editor?.can().redo()}
            title="Redo (Ctrl+Y)"
            className="p-1.5 rounded hover:bg-white/15 transition disabled:opacity-40"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => window.print()}
            title="Print (Ctrl+P)"
            className="p-1.5 rounded hover:bg-white/15 transition"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Document Title */}
        <div className="flex items-center gap-2">
          {activeTab?.document ? (
            editingTitle ? (
              <input
                autoFocus
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  if (e.key === 'Escape') setEditingTitle(false);
                }}
                className="bg-white text-gray-900 px-2 py-0.5 rounded text-xs font-medium outline-none w-56"
              />
            ) : (
              <button
                onClick={startRename}
                title="Click to rename document"
                className="px-2 py-0.5 rounded hover:bg-white/15 font-medium truncate max-w-xs"
              >
                {activeTab.document.title}
                {activeTab.dirty ? ' *' : ''}
              </button>
            )
          ) : (
            <span className="text-white/80 font-medium">{activeTab ? activeTab.title : 'No Document Open'}</span>
          )}
        </div>

        {/* Save Status + Offline Indicator */}
        <div className="flex items-center gap-3">
          {activeTab?.kind === 'document' && (
            <div className="flex items-center gap-1 text-[11px] bg-white/10 px-2 py-0.5 rounded">
              {saveStatus === 'saving' && (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Saving...</span>
                </>
              )}
              {saveStatus === 'saved' && (
                <>
                  <CheckCircle2 className="w-3 h-3 text-emerald-300" />
                  <span>Saved locally</span>
                </>
              )}
              {saveStatus === 'unsaved' && (
                <>
                  <AlertCircle className="w-3 h-3 text-amber-300" />
                  <span>Unsaved changes</span>
                </>
              )}
              {saveStatus === 'error' && (
                <>
                  <AlertCircle className="w-3 h-3 text-red-300" />
                  <span>Save error</span>
                </>
              )}
            </div>
          )}

          <div
            className="flex items-center gap-1 text-[11px] bg-emerald-600/80 px-2 py-0.5 rounded"
            title="100% Offline Local Mode — No Internet Required"
          >
            <WifiOff className="w-3 h-3" />
            <span>Offline</span>
          </div>
        </div>
      </div>

      {/* Document Tabs Strip */}
      {tabs.length > 0 && (
        <div className="flex items-center bg-[#104493] px-2 pt-1 gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = tab.tabId === activeTabId;
            return (
              <div
                key={tab.tabId}
                onClick={() => setActiveTab(tab.tabId)}
                className={`group flex items-center gap-2 px-3 py-1 rounded-t text-xs cursor-pointer max-w-[200px] ${
                  isActive
                    ? 'bg-[#F3F4F6] text-gray-900 font-medium'
                    : 'bg-white/10 text-white/85 hover:bg-white/20'
                }`}
              >
                <span className="text-[10px] uppercase px-1 rounded bg-black/10">
                  {tab.kind === 'pdf' ? 'PDF' : 'DOC'}
                </span>
                <span className="truncate">
                  {tab.title}
                  {tab.dirty ? '*' : ''}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.tabId);
                  }}
                  className="p-0.5 rounded hover:bg-black/15 opacity-70 group-hover:opacity-100"
                  title="Close tab"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </header>
  );
};
