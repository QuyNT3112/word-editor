import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, FileEdit, Search, ZoomIn, ZoomOut } from 'lucide-react';
import { api } from '../services/api';
import { useEditorStore } from '../stores/useEditorStore';

interface PdfViewerWorkspaceProps {
  onConvertToEditable: (pdfId: string, title: string, useOcr: boolean) => void;
}

export const PdfViewerWorkspace: React.FC<PdfViewerWorkspaceProps> = () => {
  const { tabs, activeTabId, updatePdfTab, setStatusMessage } = useEditorStore();
  const activeTab = tabs.find((t) => t.tabId === activeTabId);
  const pdf = activeTab?.pdf;

  const [pageData, setPageData] = useState<{
    image_base64: string;
    spans: Array<{ text: string; x: number; y: number; w: number; h: number; font_size: number }>;
    plain_text: string;
    width: number;
    height: number;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<Array<{ page: number; count: number; boxes: any[] }>>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!pdf) return;
    setLoading(true);
    api
      .getPdfPage(pdf.pdfId, pdf.currentPage, pdf.zoom)
      .then((data) => setPageData(data))
      .catch((err) => setStatusMessage(err.message))
      .finally(() => setLoading(false));
  }, [pdf?.pdfId, pdf?.currentPage, pdf?.zoom]);

  if (!pdf || !activeTab) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchHits([]);
      return;
    }
    const res = await api.searchPdf(pdf.pdfId, searchQuery);
    setSearchHits(res.results);
    if (res.results.length > 0) {
      updatePdfTab(activeTab.tabId, { currentPage: res.results[0].page });
      setStatusMessage(`Found "${searchQuery}" on ${res.results.length} page(s).`);
    } else {
      setStatusMessage(`No matches for "${searchQuery}".`);
    }
  };

  const currentPageBoxes = searchHits.find((h) => h.page === pdf.currentPage)?.boxes || [];

  return (
    <div className="flex-1 flex flex-col bg-[#E5E7EB] overflow-hidden">
      {/* PDF Viewer Toolbar */}
      <div className="h-10 bg-white border-b border-gray-300 px-3 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <button
            onClick={() => updatePdfTab(activeTab.tabId, { currentPage: Math.max(1, pdf.currentPage - 1) })}
            disabled={pdf.currentPage <= 1}
            className="p-1 rounded hover:bg-gray-100 disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span>
            Page <strong>{pdf.currentPage}</strong> / {pdf.pageCount}
          </span>
          <button
            onClick={() => updatePdfTab(activeTab.tabId, { currentPage: Math.min(pdf.pageCount, pdf.currentPage + 1) })}
            disabled={pdf.currentPage >= pdf.pageCount}
            className="p-1 rounded hover:bg-gray-100 disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <span className="text-gray-300 mx-1">|</span>

          <button
            onClick={() => updatePdfTab(activeTab.tabId, { zoom: Math.max(0.5, Number((pdf.zoom - 0.15).toFixed(2))) })}
            className="p-1 rounded hover:bg-gray-100"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="w-12 text-center font-medium">{Math.round(pdf.zoom * 100)}%</span>
          <button
            onClick={() => updatePdfTab(activeTab.tabId, { zoom: Math.min(2.5, Number((pdf.zoom + 0.15).toFixed(2))) })}
            className="p-1 rounded hover:bg-gray-100"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSearch} className="flex items-center gap-1.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2 top-1.5" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search in PDF..."
              className="pl-7 pr-2 py-1 border border-gray-300 rounded text-xs w-48 outline-none focus:border-[#185ABD]"
            />
          </div>
          <button type="submit" className="px-2.5 py-1 bg-[#185ABD] text-white rounded hover:bg-[#104493]">
            Find
          </button>
        </form>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (pageData?.plain_text) {
                navigator.clipboard.writeText(pageData.plain_text);
                setStatusMessage('Copied page text to clipboard.');
              }
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 border border-gray-300 rounded hover:bg-gray-100"
          >
            <Copy className="w-3.5 h-3.5" /> Copy Page Text
          </button>
          <span className="text-[11px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
            Read-only PDF Viewer (Use File → Import PDF to edit)
          </span>
        </div>
      </div>

      {/* Main Split: Thumbnails + Page Canvas */}
      <div className="flex-1 flex overflow-hidden">
        {/* Thumbnails */}
        <div className="w-36 bg-gray-100 border-r border-gray-300 overflow-y-auto p-2 space-y-2 shrink-0">
          {Array.from({ length: pdf.pageCount }, (_, i) => i + 1).map((pNum) => (
            <button
              key={pNum}
              onClick={() => updatePdfTab(activeTab.tabId, { currentPage: pNum })}
              className={`w-full p-1 rounded border flex flex-col items-center gap-1 ${
                pNum === pdf.currentPage ? 'border-[#185ABD] bg-blue-50' : 'border-gray-300 bg-white hover:bg-gray-50'
              }`}
            >
              <img
                src={api.pdfThumbnailUrl(pdf.pdfId, pNum)}
                alt={`Page ${pNum}`}
                className="w-full h-auto rounded-sm"
                loading="lazy"
              />
              <span className="text-[10px] font-medium text-gray-600">{pNum}</span>
            </button>
          ))}
        </div>

        {/* Page Render + Selectable Text Overlay */}
        <div className="flex-1 overflow-auto p-6 flex justify-center items-start">
          {loading && !pageData ? (
            <div className="text-sm text-gray-500 mt-12">Rendering PDF page...</div>
          ) : pageData ? (
            <div className="relative shadow-xl border border-gray-400 bg-white select-text">
              <img
                src={pageData.image_base64}
                alt={`PDF Page ${pdf.currentPage}`}
                className="block max-w-none select-none pointer-events-none"
                style={{ width: `${pageData.width * pdf.zoom * 1.2}px` }}
              />
              {/* Selectable text spans */}
              <div className="absolute inset-0 select-text">
                {pageData.spans.map((sp, idx) => (
                  <span
                    key={idx}
                    style={{
                      position: 'absolute',
                      left: `${sp.x * 100}%`,
                      top: `${sp.y * 100}%`,
                      width: `${sp.w * 100}%`,
                      height: `${sp.h * 100}%`,
                      fontSize: `${Math.max(8, sp.font_size * pdf.zoom * 1.1)}px`,
                      color: 'transparent',
                      lineHeight: 1,
                      whiteSpace: 'pre',
                      overflow: 'hidden',
                    }}
                  >
                    {sp.text}
                  </span>
                ))}
                {/* Search Highlight Boxes */}
                {currentPageBoxes.map((box, idx) => (
                  <div
                    key={`hit-${idx}`}
                    style={{
                      position: 'absolute',
                      left: `${box.x * 100}%`,
                      top: `${box.y * 100}%`,
                      width: `${box.w * 100}%`,
                      height: `${box.h * 100}%`,
                    }}
                    className="bg-yellow-300/45 border border-amber-500 pointer-events-none"
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
