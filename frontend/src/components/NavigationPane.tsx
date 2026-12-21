import React, { useEffect, useState } from 'react';
import { Editor } from '@tiptap/react';
import { FileText, FolderOpen, LayoutTemplate, Search, X } from 'lucide-react';
import { api } from '../services/api';
import { useEditorStore } from '../stores/useEditorStore';
import { DocumentSummary } from '../types/document';

interface NavigationPaneProps {
  editor: Editor | null;
  onOpenDocumentById: (id: string) => void;
  onCreateFromTemplate: (templateId: string, title: string) => void;
}

export const NavigationPane: React.FC<NavigationPaneProps> = ({
  editor,
  onOpenDocumentById,
  onCreateFromTemplate,
}) => {
  const { showNavPane, toggleNavPane } = useEditorStore();
  const [subTab, setSubTab] = useState<'headings' | 'recent' | 'templates'>('headings');
  const [recentDocs, setRecentDocs] = useState<DocumentSummary[]>([]);
  const [templates, setTemplates] = useState<DocumentSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [headings, setHeadings] = useState<Array<{ level: number; text: string; pos: number }>>([]);

  useEffect(() => {
    if (!editor) return;
    let timer: number | null = null;
    const updateHeadings = () => {
      const list: Array<{ level: number; text: string; pos: number }> = [];
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === 'heading') {
          const text = node.textContent.trim();
          if (text) list.push({ level: node.attrs.level || 1, text, pos });
        }
      });
      setHeadings(list);
    };
    const scheduleUpdate = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(updateHeadings, 300);
    };
    updateHeadings();
    editor.on('update', scheduleUpdate);
    return () => {
      if (timer) window.clearTimeout(timer);
      editor.off('update', scheduleUpdate);
    };
  }, [editor]);

  useEffect(() => {
    if (subTab === 'recent') {
      api.listDocuments({ recent: true, q: searchQuery }).then(setRecentDocs).catch(() => {});
    } else if (subTab === 'templates') {
      api.listDocuments({ templates: true }).then(setTemplates).catch(() => {});
    }
  }, [subTab, searchQuery]);

  if (!showNavPane) return null;

  return (
    <aside className="no-print w-64 bg-white border-r border-gray-300 flex flex-col shrink-0">
      <div className="px-3 py-2 border-b border-gray-200 flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Navigation</span>
        <button onClick={toggleNavPane} className="p-0.5 rounded hover:bg-gray-100 text-gray-500">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex border-b border-gray-200 text-xs">
        <button
          onClick={() => setSubTab('headings')}
          className={`flex-1 py-1.5 font-medium ${subTab === 'headings' ? 'text-[#185ABD] border-b-2 border-[#185ABD]' : 'text-gray-600'}`}
        >
          Headings
        </button>
        <button
          onClick={() => setSubTab('recent')}
          className={`flex-1 py-1.5 font-medium ${subTab === 'recent' ? 'text-[#185ABD] border-b-2 border-[#185ABD]' : 'text-gray-600'}`}
        >
          Recent
        </button>
        <button
          onClick={() => setSubTab('templates')}
          className={`flex-1 py-1.5 font-medium ${subTab === 'templates' ? 'text-[#185ABD] border-b-2 border-[#185ABD]' : 'text-gray-600'}`}
        >
          Templates
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 text-xs">
        {subTab === 'headings' && (
          <div className="space-y-1">
            {headings.length === 0 ? (
              <p className="text-gray-400 p-2">Add Heading 1–6 styles to see the document outline here.</p>
            ) : (
              headings.map((h, i) => (
                <button
                  key={`${h.pos}-${i}`}
                  onClick={() => editor?.chain().focus().setTextSelection(h.pos + 1).scrollIntoView().run()}
                  style={{ paddingLeft: `${(h.level - 1) * 12 + 8}px` }}
                  className="w-full text-left py-1 pr-2 rounded hover:bg-blue-50 text-gray-700 hover:text-[#185ABD] truncate block"
                >
                  {h.text}
                </button>
              ))
            )}
          </div>
        )}

        {subTab === 'recent' && (
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2 top-2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search local documents..."
                className="w-full pl-7 pr-2 py-1.5 border border-gray-300 rounded text-xs outline-none focus:border-[#185ABD]"
              />
            </div>
            <div className="space-y-1">
              {recentDocs.map((d) => (
                <button
                  key={d.id}
                  onClick={() => onOpenDocumentById(d.id)}
                  className="w-full text-left p-2 rounded hover:bg-gray-100 flex items-start gap-2"
                >
                  <FileText className="w-4 h-4 text-[#185ABD] shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-gray-800 truncate">{d.title}</div>
                    <div className="text-[10px] text-gray-400">
                      {d.word_count} words · {new Date(d.updated_at).toLocaleDateString()}
                    </div>
                  </div>
                </button>
              ))}
              {recentDocs.length === 0 && <p className="text-gray-400 p-2">No saved documents yet.</p>}
            </div>
          </div>
        )}

        {subTab === 'templates' && (
          <div className="space-y-1">
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                onClick={() => onCreateFromTemplate(tpl.id, tpl.title.replace(' Template', ''))}
                className="w-full text-left p-2 rounded hover:bg-blue-50 flex items-start gap-2 border border-gray-200 mb-1.5"
              >
                <LayoutTemplate className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-medium text-gray-800 truncate">{tpl.title}</div>
                  <div className="text-[10px] text-gray-500">Click to create from template</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
