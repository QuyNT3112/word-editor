import React, { useMemo } from 'react';
import { Editor, EditorContent } from '@tiptap/react';
import { useEditorStore } from '../stores/useEditorStore';

interface DocumentWorkspaceProps {
  editor: Editor | null;
  onDropImage: (file: File) => void;
}

const MM_TO_PX = 3.7795275591;

export const DocumentWorkspace: React.FC<DocumentWorkspaceProps> = ({ editor, onDropImage }) => {
  const { tabs, activeTabId, viewMode, zoom, showRuler, showGridlines } = useEditorStore();
  const activeTab = tabs.find((t) => t.tabId === activeTabId);
  const doc = activeTab?.document;

  const pageSetup = doc?.page_setup;
  const isLandscape = pageSetup?.orientation === 'landscape';
  const rawW = pageSetup?.width_mm || 210;
  const rawH = pageSetup?.height_mm || 297;
  const pageWidthMm = isLandscape ? Math.max(rawW, rawH) : Math.min(rawW, rawH);
  const pageHeightMm = isLandscape ? Math.min(rawW, rawH) : Math.max(rawW, rawH);

  const pageWidthPx = Math.round(pageWidthMm * MM_TO_PX);
  const pageHeightPx = Math.round(pageHeightMm * MM_TO_PX);
  const margins = pageSetup?.margins_mm || { top: 25.4, bottom: 25.4, left: 25.4, right: 25.4 };

  const footnotes = useMemo(() => {
    if (!editor) return [];
    const list: Array<{ number: number; text: string }> = [];
    editor.state.doc.descendants((n) => {
      if (n.type.name === 'footnoteRef') {
        list.push({ number: n.attrs.number, text: n.attrs.text });
      }
    });
    return list;
  }, [editor?.state.doc]);

  const handleDrop = (e: React.DragEvent) => {
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      e.preventDefault();
      onDropImage(file);
    }
  };

  if (!doc) return null;

  const scale = zoom / 100;
  const rulerTicksCm = Array.from({ length: Math.floor(pageWidthMm / 10) + 1 }, (_, i) => i);
  const vRulerTicksCm = Array.from({ length: Math.floor(pageHeightMm / 10) + 1 }, (_, i) => i);

  return (
    <div
      className={`flex-1 overflow-auto bg-[#E5E7EB] relative flex flex-col items-center ${
        showGridlines ? 'workspace-gridlines' : ''
      }`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      {/* Horizontal Ruler */}
      {showRuler && viewMode === 'print' && (
        <div
          className="no-print sticky top-0 z-10 bg-[#F9FAFB] border-b border-gray-300 h-5 flex items-end select-none shrink-0"
          style={{ width: `${pageWidthPx * scale}px`, marginTop: '12px' }}
        >
          <div className="relative w-full h-full text-[9px] text-gray-500">
            {rulerTicksCm.map((cm) => (
              <div
                key={cm}
                style={{ left: `${cm * 10 * MM_TO_PX * scale}px` }}
                className="absolute bottom-0 border-l border-gray-400 h-2 pl-0.5 leading-none"
              >
                {cm > 0 ? cm : ''}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-start justify-center py-6 px-8 w-full">
        {/* Vertical Ruler */}
        {showRuler && viewMode === 'print' && (
          <div
            className="no-print bg-[#F9FAFB] border-r border-gray-300 w-5 mr-2 relative select-none shrink-0"
            style={{ height: `${pageHeightPx * scale}px` }}
          >
            {vRulerTicksCm.map((cm) => (
              <div
                key={cm}
                style={{ top: `${cm * 10 * MM_TO_PX * scale}px` }}
                className="absolute right-0 border-t border-gray-400 w-2 text-[8px] text-gray-500 pr-0.5"
              >
                {cm > 0 ? cm : ''}
              </div>
            ))}
          </div>
        )}

        {/* Document Page Sheet */}
        {viewMode === 'print' ? (
          <div
            style={{
              width: `${pageWidthPx}px`,
              minHeight: `${pageHeightPx}px`,
              transform: scale === 1 ? undefined : `scale(${scale})`,
              transformOrigin: scale === 1 ? undefined : 'top center',
              backgroundColor: pageSetup?.page_color || '#ffffff',
              paddingTop: `${margins.top * MM_TO_PX}px`,
              paddingBottom: `${margins.bottom * MM_TO_PX}px`,
              paddingLeft: `${margins.left * MM_TO_PX}px`,
              paddingRight: `${margins.right * MM_TO_PX}px`,
              columnCount: pageSetup?.columns || 1,
              columnGap: '24px',
            }}
            className="print-page-sheet shadow-lg border border-gray-300 bg-white flex flex-col justify-between select-text cursor-text"
          >
            <div className="flex-1">
              <EditorContent editor={editor} />
            </div>

            {footnotes.length > 0 && (
              <div className="mt-8 pt-2 border-t border-gray-300 text-[9.5pt] text-gray-600 space-y-1">
                {footnotes.map((fn) => (
                  <div key={fn.number}>
                    <sup>[{fn.number}]</sup> {fn.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div
            style={{
              width: viewMode === 'web' ? '100%' : '820px',
              backgroundColor: pageSetup?.page_color || '#ffffff',
            }}
            className="bg-white shadow border border-gray-200 p-8 min-h-[700px]"
          >
            <EditorContent editor={editor} />
          </div>
        )}
      </div>
    </div>
  );
};
