import React, { useEffect, useState } from 'react';
import { Editor } from '@tiptap/react';
import katex from 'katex';
import { FileText, Folder, RotateCcw, X } from 'lucide-react';
import { api } from '../services/api';
import { useEditorStore } from '../stores/useEditorStore';
import { DocumentSummary, DocumentVersionItem } from '../types/document';

interface ModalsProps {
  editor: Editor | null;
  onRestoreVersion: (versionId: string) => void;
  onOpenLocalPath?: (path: string) => void;
}

export const Modals: React.FC<ModalsProps> = ({ editor, onRestoreVersion }) => {
  const {
    tabs,
    activeTabId,
    showFindReplace,
    toggleFindReplace,
    showVersionHistory,
    toggleVersionHistory,
    showCompareModal,
    toggleCompareModal,
    showPropertiesModal,
    togglePropertiesModal,
    showEquationModal,
    toggleEquationModal,
    showSymbolModal,
    toggleSymbolModal,
    showFileBrowser,
    toggleFileBrowser,
    setStatusMessage,
  } = useEditorStore();

  const activeDoc = tabs.find((t) => t.tabId === activeTabId)?.document;

  // Find & Replace
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');

  // Versions
  const [versions, setVersions] = useState<DocumentVersionItem[]>([]);
  const [snapLabel, setSnapLabel] = useState('');

  // Compare
  const [otherDocs, setOtherDocs] = useState<DocumentSummary[]>([]);
  const [compareDocId, setCompareDocId] = useState('');
  const [diffLines, setDiffLines] = useState<string[] | null>(null);

  // Equation
  const [latexInput, setLatexInput] = useState('\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');

  // Local File Browser
  const [browseData, setBrowseData] = useState<{ current_path: string; parent_path: string | null; entries: any[] } | null>(null);

  useEffect(() => {
    if (showVersionHistory && activeDoc) {
      api.listVersions(activeDoc.id).then(setVersions).catch(() => {});
    }
  }, [showVersionHistory, activeDoc?.id]);

  useEffect(() => {
    if (showCompareModal && activeDoc) {
      api.listDocuments().then((docs) => {
        const others = docs.filter((d) => d.id !== activeDoc.id);
        setOtherDocs(others);
        if (others[0]) setCompareDocId(others[0].id);
      });
      setDiffLines(null);
    }
  }, [showCompareModal, activeDoc?.id]);

  useEffect(() => {
    if (showFileBrowser) {
      api.browseFiles().then(setBrowseData).catch((e) => setStatusMessage(e.message));
    }
  }, [showFileBrowser]);

  const handleFindNext = () => {
    if (!editor || !findText) return;
    const text = editor.state.doc.textBetween(0, editor.state.doc.content.size, '\n');
    const idx = text.toLowerCase().indexOf(findText.toLowerCase(), editor.state.selection.to);
    const wrapIdx = idx === -1 ? text.toLowerCase().indexOf(findText.toLowerCase()) : idx;
    if (wrapIdx === -1) {
      setStatusMessage(`"${findText}" not found.`);
      return;
    }
    // Walk doc to find exact PM position
    let found = false;
    editor.state.doc.descendants((node, pos) => {
      if (found || !node.isText || !node.text) return;
      const i = node.text.toLowerCase().indexOf(findText.toLowerCase());
      if (i !== -1) {
        editor.chain().focus().setTextSelection({ from: pos + i, to: pos + i + findText.length }).scrollIntoView().run();
        found = true;
      }
    });
  };

  const handleReplaceAll = () => {
    if (!editor || !findText) return;
    const json = editor.getJSON();
    let count = 0;
    const walk = (n: any) => {
      if (n.type === 'text' && typeof n.text === 'string' && n.text.includes(findText)) {
        const parts = n.text.split(findText);
        count += parts.length - 1;
        n.text = parts.join(replaceText);
      }
      if (Array.isArray(n.content)) n.content.forEach(walk);
    };
    walk(json);
    editor.commands.setContent(json, true);
    setStatusMessage(`Replaced ${count} occurrence(s).`);
  };

  const SYMBOLS = ['©', '®', '™', '§', '¶', '°', '±', '×', '÷', '≈', '≠', '≤', '≥', '∞', '∑', '∏', '√', '∫', 'α', 'β', 'γ', 'δ', 'θ', 'λ', 'π', 'σ', 'Ω', '→', '←', '↔', '⇒', '₫', '€', '£', '¥'];

  return (
    <>
      {/* Find & Replace Modal */}
      {showFindReplace && (
        <div className="fixed top-28 right-6 z-50 w-80 bg-white rounded-lg shadow-xl border border-gray-300 p-4 text-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-gray-800">Find & Replace</h3>
            <button onClick={() => toggleFindReplace(false)} className="text-gray-400 hover:text-gray-600">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-2">
            <input
              value={findText}
              onChange={(e) => setFindText(e.target.value)}
              placeholder="Find what..."
              className="w-full px-2.5 py-1.5 border border-gray-300 rounded outline-none focus:border-[#185ABD]"
            />
            <input
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              placeholder="Replace with..."
              className="w-full px-2.5 py-1.5 border border-gray-300 rounded outline-none focus:border-[#185ABD]"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button onClick={handleFindNext} className="px-3 py-1.5 border border-gray-300 rounded hover:bg-gray-100">
                Find
              </button>
              <button onClick={handleReplaceAll} className="px-3 py-1.5 bg-[#185ABD] text-white rounded hover:bg-[#104493]">
                Replace All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Version History Modal */}
      {showVersionHistory && activeDoc && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg p-5 text-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Version History — {activeDoc.title}</h3>
              <button onClick={() => toggleVersionHistory(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-2 mb-3">
              <input
                value={snapLabel}
                onChange={(e) => setSnapLabel(e.target.value)}
                placeholder="Snapshot label (e.g. Before Final Review)"
                className="flex-1 px-2.5 py-1.5 border border-gray-300 rounded"
              />
              <button
                onClick={async () => {
                  await api.createVersion(activeDoc.id, snapLabel || 'Manual Snapshot');
                  setSnapLabel('');
                  setVersions(await api.listVersions(activeDoc.id));
                }}
                className="px-3 py-1.5 bg-[#185ABD] text-white rounded"
              >
                Save Snapshot
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-gray-200 border border-gray-200 rounded">
              {versions.map((v) => (
                <div key={v.id} className="p-2.5 flex items-center justify-between hover:bg-gray-50">
                  <div>
                    <div className="font-medium text-gray-800">
                      v{v.version_number} — {v.label}
                    </div>
                    <div className="text-[11px] text-gray-500">
                      {new Date(v.created_at).toLocaleString()} {v.is_autosave ? '(Autosave)' : '(Manual)'}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      onRestoreVersion(v.id);
                      toggleVersionHistory(false);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-gray-300 rounded hover:bg-blue-50 text-[#185ABD]"
                  >
                    <RotateCcw className="w-3 h-3" /> Restore
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Compare Documents Modal */}
      {showCompareModal && activeDoc && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl p-5 text-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Compare Documents</h3>
              <button onClick={() => toggleCompareModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-2 mb-3">
              <span>Compare "{activeDoc.title}" with:</span>
              <select
                value={compareDocId}
                onChange={(e) => setCompareDocId(e.target.value)}
                className="flex-1 px-2 py-1.5 border border-gray-300 rounded"
              >
                {otherDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
              <button
                onClick={async () => {
                  if (!compareDocId) return;
                  const res = await api.compareDocuments(activeDoc.id, compareDocId);
                  setDiffLines(res.diff);
                }}
                disabled={!compareDocId}
                className="px-3 py-1.5 bg-[#185ABD] text-white rounded disabled:opacity-50"
              >
                Compare
              </button>
            </div>
            {diffLines !== null && (
              <pre className="max-h-72 overflow-auto bg-gray-900 text-gray-100 p-3 rounded font-mono text-[11px]">
                {diffLines.length === 0 ? 'No text differences found.' : diffLines.join('\n')}
              </pre>
            )}
          </div>
        </div>
      )}

      {/* Document Properties Modal */}
      {showPropertiesModal && activeDoc && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 text-xs space-y-2">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold">Document Properties</h3>
              <button onClick={() => togglePropertiesModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div><strong>Title:</strong> {activeDoc.title}</div>
            <div><strong>Format:</strong> {activeDoc.file_format.toUpperCase()}</div>
            <div><strong>Words:</strong> {activeDoc.word_count} | <strong>Characters:</strong> {activeDoc.char_count}</div>
            <div><strong>Paragraphs:</strong> {activeDoc.paragraph_count}</div>
            <div><strong>Paper:</strong> {activeDoc.page_setup.paper_size} ({activeDoc.page_setup.orientation})</div>
            <div><strong>Created:</strong> {new Date(activeDoc.created_at).toLocaleString()}</div>
            <div><strong>Last Modified:</strong> {new Date(activeDoc.updated_at).toLocaleString()}</div>
          </div>
        </div>
      )}

      {/* LaTeX Equation Editor Modal */}
      {showEquationModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Equation Editor (LaTeX / KaTeX Offline)</h3>
              <button onClick={() => toggleEquationModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              value={latexInput}
              onChange={(e) => setLatexInput(e.target.value)}
              rows={3}
              className="w-full p-2 border border-gray-300 rounded font-mono"
            />
            <div
              className="p-3 bg-gray-50 border border-gray-200 rounded text-center min-h-[48px]"
              dangerouslySetInnerHTML={{
                __html: katex.renderToString(latexInput || '', { throwOnError: false, displayMode: true }),
              }}
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => toggleEquationModal(false)} className="px-3 py-1.5 border rounded">
                Cancel
              </button>
              <button
                onClick={() => {
                  editor?.chain().focus().insertContent({ type: 'equationBlock', attrs: { latex: latexInput } }).run();
                  toggleEquationModal(false);
                }}
                className="px-3 py-1.5 bg-[#185ABD] text-white rounded"
              >
                Insert Equation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Symbols Picker Modal */}
      {showSymbolModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-sm p-4 text-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Special & Mathematical Symbols</h3>
              <button onClick={() => toggleSymbolModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  onClick={() => {
                    editor?.chain().focus().insertContent(sym).run();
                    toggleSymbolModal(false);
                  }}
                  className="h-9 border border-gray-200 rounded hover:bg-blue-50 text-base font-medium"
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Local File Browser Modal */}
      {showFileBrowser && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-xl p-5 text-xs">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold">Local File Browser (Offline)</h3>
              <button onClick={() => toggleFileBrowser(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            {browseData && (
              <>
                <div className="flex items-center justify-between bg-gray-100 px-2.5 py-1.5 rounded mb-2">
                  <span className="truncate font-mono text-[11px]">{browseData.current_path}</span>
                  {browseData.parent_path && (
                    <button
                      onClick={() => api.browseFiles(browseData.parent_path!).then(setBrowseData)}
                      className="px-2 py-0.5 bg-white border rounded hover:bg-gray-50 shrink-0 ml-2"
                    >
                      Up
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-gray-100 border border-gray-200 rounded">
                  {browseData.entries.map((entry) => (
                    <div
                      key={entry.path}
                      onClick={() => {
                        if (entry.is_dir) {
                          api.browseFiles(entry.path).then(setBrowseData);
                        }
                      }}
                      className={`p-2 flex items-center justify-between ${entry.is_dir ? 'cursor-pointer hover:bg-blue-50' : ''}`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        {entry.is_dir ? (
                          <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                        ) : (
                          <FileText className="w-4 h-4 text-[#185ABD] shrink-0" />
                        )}
                        <span className="truncate">{entry.name}</span>
                      </div>
                      <span className="text-[11px] text-gray-400">
                        {entry.is_dir ? 'Folder' : `${Math.max(1, Math.round(entry.size / 1024))} KB`}
                      </span>
                    </div>
                  ))}
                  {browseData.entries.length === 0 && (
                    <div className="p-4 text-center text-gray-400">No supported documents in this folder.</div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};
