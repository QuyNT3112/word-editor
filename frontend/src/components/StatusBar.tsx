import React from 'react';
import { Editor } from '@tiptap/react';
import { BookOpen, FileText, Globe, Minus, Plus } from 'lucide-react';
import { useEditorStore } from '../stores/useEditorStore';

interface StatusBarProps {
  editor: Editor | null;
}

export const StatusBar: React.FC<StatusBarProps> = ({ editor }) => {
  const { tabs, activeTabId, viewMode, setViewMode, zoom, setZoom, statusMessage } = useEditorStore();
  const activeTab = tabs.find((t) => t.tabId === activeTabId);
  const activeDoc = activeTab?.document;

  const words = editor ? editor.storage.characterCount?.words?.() ?? activeDoc?.word_count ?? 0 : activeDoc?.word_count ?? 0;
  const chars = editor ? editor.storage.characterCount?.characters?.() ?? activeDoc?.char_count ?? 0 : activeDoc?.char_count ?? 0;

  return (
    <footer className="no-print h-7 bg-[#F3F4F6] border-t border-gray-300 px-3 flex items-center justify-between text-[11px] text-gray-600 select-none">
      <div className="flex items-center gap-4">
        {activeTab?.kind === 'document' && activeDoc && (
          <>
            <span>{words} words</span>
            <span>{chars} characters</span>
            <span>
              {activeDoc.page_setup?.paper_size || 'A4'} ·{' '}
              {activeDoc.page_setup?.orientation === 'landscape' ? 'Landscape' : 'Portrait'}
            </span>
          </>
        )}
        {activeTab?.kind === 'pdf' && activeTab.pdf && (
          <span>
            PDF Page {activeTab.pdf.currentPage} of {activeTab.pdf.pageCount}
          </span>
        )}
        {statusMessage && <span className="text-[#185ABD] font-medium">{statusMessage}</span>}
      </div>

      <div className="flex items-center gap-3">
        {activeTab?.kind === 'document' && (
          <div className="flex items-center gap-1 border-r border-gray-300 pr-3">
            <button
              onClick={() => setViewMode('print')}
              title="Print Layout"
              className={`p-1 rounded ${viewMode === 'print' ? 'bg-white shadow-sm text-[#185ABD]' : 'hover:bg-gray-200'}`}
            >
              <FileText className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('web')}
              title="Web Layout"
              className={`p-1 rounded ${viewMode === 'web' ? 'bg-white shadow-sm text-[#185ABD]' : 'hover:bg-gray-200'}`}
            >
              <Globe className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('draft')}
              title="Draft View"
              className={`p-1 rounded ${viewMode === 'draft' ? 'bg-white shadow-sm text-[#185ABD]' : 'hover:bg-gray-200'}`}
            >
              <BookOpen className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <button onClick={() => setZoom(zoom - 10)} className="p-0.5 hover:bg-gray-200 rounded">
            <Minus className="w-3 h-3" />
          </button>
          <input
            type="range"
            min={50}
            max={200}
            step={5}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-20 accent-[#185ABD] cursor-pointer"
          />
          <button onClick={() => setZoom(zoom + 10)} className="p-0.5 hover:bg-gray-200 rounded">
            <Plus className="w-3 h-3" />
          </button>
          <span className="w-9 text-right font-medium">{zoom}%</span>
        </div>
      </div>
    </footer>
  );
};
