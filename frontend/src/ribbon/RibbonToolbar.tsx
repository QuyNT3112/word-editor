import React, { useEffect, useRef, useState } from 'react';
import { Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  BookOpen,
  Check,
  ChevronDown,
  Clipboard,
  Columns,
  Copy,
  Download,
  Eraser,
  FileCheck,
  FileCode,
  FileDown,
  FileInput,
  FilePlus,
  FileSearch,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GitCompare,
  Grid,
  Heading1,
  Highlighter,
  History,
  Image as ImageIcon,
  Indent,
  Info,
  Italic,
  LayoutTemplate,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  MessageSquarePlus,
  Minus,
  Outdent,
  Paintbrush,
  Palette,
  PanelLeft,
  Pilcrow,
  Printer,
  Redo2,
  Replace,
  Ruler,
  Save,
  Scissors,
  Search,
  SeparatorHorizontal,
  Sigma,
  Sparkles,
  SpellCheck,
  Square,
  Strikethrough,
  Subscript,
  Superscript,
  Table as TableIcon,
  Trash2,
  Underline,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEditorStore } from '../stores/useEditorStore';
import { RibbonTabName } from '../types/document';

interface RibbonToolbarProps {
  editor: Editor | null;
  onNewDocument: () => void;
  onSave: () => void;
  onSaveCopy: () => void;
  onDeleteDoc: () => void;
  onImportDocx: (file: File) => void;
  onImportPdfEditable: (file: File, useOcr: boolean) => void;
  onOpenPdfViewer: (file: File) => void;
  onExportDocx: () => void;
  onExportPdf: () => void;
  onExportOther: (fmt: 'txt' | 'rtf' | 'html') => void;
  onUploadImage: (file: File) => void;
  onAddComment: () => void;
  onAcceptAllChanges: () => void;
  onRejectAllChanges: () => void;
}

const RIBBON_TABS: RibbonTabName[] = ['File', 'Home', 'Insert', 'Layout', 'References', 'Review', 'View', 'Help'];
const FONT_SIZES = ['8pt', '9pt', '10pt', '11pt', '12pt', '14pt', '16pt', '18pt', '20pt', '24pt', '28pt', '36pt', '48pt'];

export const RibbonToolbar: React.FC<RibbonToolbarProps> = ({
  editor,
  onNewDocument,
  onSave,
  onSaveCopy,
  onDeleteDoc,
  onImportDocx,
  onImportPdfEditable,
  onOpenPdfViewer,
  onExportDocx,
  onExportPdf,
  onExportOther,
  onUploadImage,
  onAddComment,
  onAcceptAllChanges,
  onRejectAllChanges,
}) => {
  const {
    ribbonTab,
    setRibbonTab,
    tabs,
    activeTabId,
    viewMode,
    setViewMode,
    zoom,
    setZoom,
    showRuler,
    toggleRuler,
    showGridlines,
    toggleGridlines,
    showNavPane,
    toggleNavPane,
    showCommentsPane,
    toggleCommentsPane,
    toggleFindReplace,
    toggleVersionHistory,
    toggleCompareModal,
    togglePropertiesModal,
    toggleEquationModal,
    toggleSymbolModal,
    toggleFileBrowser,
    trackChanges,
    toggleTrackChanges,
    spellcheckEnabled,
    toggleSpellcheck,
    capabilities,
    updateActivePageSetup,
    formatPainterMarks,
    setFormatPainterMarks,
    setStatusMessage,
  } = useEditorStore();

  const activeTab = tabs.find((t) => t.tabId === activeTabId);
  const activeDoc = activeTab?.document;

  const docxInputRef = useRef<HTMLInputElement>(null);
  const pdfViewInputRef = useRef<HTMLInputElement>(null);
  const pdfImportInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const [ocrOnImport, setOcrOnImport] = useState(false);
  const [selectedTextColor, setSelectedTextColor] = useState('#DC2626');
  const [showColorMenu, setShowColorMenu] = useState(false);
  const [, setToolbarTick] = useState(0);

  useEffect(() => {
    if (!editor) return;
    let rafId: number | null = null;
    const scheduleTick = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        setToolbarTick((t) => t + 1);
      });
    };
    editor.on('selectionUpdate', scheduleTick);
    editor.on('update', scheduleTick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      editor.off('selectionUpdate', scheduleTick);
      editor.off('update', scheduleTick);
    };
  }, [editor]);

  const TEXT_COLOR_PRESETS = [
    '#111827', '#4B5563', '#DC2626', '#EA580C', '#D97706',
    '#16A34A', '#0D9488', '#2563EB', '#7C3AED', '#DB2777',
  ];

  const applyTextColor = (color: string) => {
    setSelectedTextColor(color);
    setShowColorMenu(false);
    if (!editor) return;
    editor.chain().focus().setColor(color).run();
  };

  const btnCls = (active = false) =>
    `inline-flex items-center gap-1 px-2 py-1 rounded text-xs transition ${
      active
        ? 'bg-blue-100 text-[#185ABD] font-medium border border-blue-300'
        : 'text-gray-700 hover:bg-gray-200/80 border border-transparent'
    }`;

  const iconBtnCls = (active = false) =>
    `p-1.5 rounded transition ${
      active
        ? 'bg-blue-100 text-[#185ABD] border border-blue-300'
        : 'text-gray-700 hover:bg-gray-200/80 border border-transparent'
    }`;

  const groupCls = 'flex items-center gap-1 px-2.5 border-r border-gray-300 last:border-r-0 h-full';

  const applyCase = (mode: 'upper' | 'lower' | 'title') => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    if (from === to) return;
    const selected = editor.state.doc.textBetween(from, to, ' ');
    let transformed = selected;
    if (mode === 'upper') transformed = selected.toUpperCase();
    else if (mode === 'lower') transformed = selected.toLowerCase();
    else transformed = selected.replace(/\b\w/g, (c) => c.toUpperCase());
    editor.chain().focus().insertContentAt({ from, to }, transformed).run();
  };

  const applyFormatPainter = () => {
    if (!editor) return;
    if (!formatPainterMarks) {
      const attrs = {
        bold: editor.isActive('bold'),
        italic: editor.isActive('italic'),
        underline: editor.isActive('underline'),
        strike: editor.isActive('strike'),
        textStyle: editor.getAttributes('textStyle'),
      };
      setFormatPainterMarks(attrs);
      setStatusMessage('Format Painter copied. Select target text and click Format Painter again to apply.');
    } else {
      const chain = editor.chain().focus();
      if (formatPainterMarks.bold) chain.setBold(); else chain.unsetBold();
      if (formatPainterMarks.italic) chain.setItalic(); else chain.unsetItalic();
      if (formatPainterMarks.underline) chain.setUnderline(); else chain.unsetUnderline();
      if (formatPainterMarks.strike) chain.setStrike(); else chain.unsetStrike();
      if (formatPainterMarks.textStyle?.fontFamily) chain.setFontFamily(formatPainterMarks.textStyle.fontFamily);
      if (formatPainterMarks.textStyle?.color) chain.setColor(formatPainterMarks.textStyle.color);
      chain.run();
      setFormatPainterMarks(null);
      setStatusMessage('Format applied.');
    }
  };

  const insertLink = () => {
    if (!editor) return;
    const prev = editor.getAttributes('link').href || '';
    const url = window.prompt('Enter URL (https://... or #bookmark):', prev);
    if (url === null) return;
    if (url === '') {
      editor.chain().focus().unsetLink().run();
    } else {
      editor.chain().focus().setLink({ href: url }).run();
    }
  };

  const insertFootnote = () => {
    if (!editor) return;
    const noteText = window.prompt('Enter footnote text:');
    if (!noteText) return;
    let count = 1;
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'footnoteRef') count += 1;
    });
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'footnoteRef',
        attrs: { id: `fn-${Date.now()}`, number: count, text: noteText },
      })
      .run();
  };

  const insertCoverPage = () => {
    if (!editor) return;
    editor
      .chain()
      .focus('start')
      .insertContent([
        { type: 'heading', attrs: { level: 1, style: 'Title', textAlign: 'center' }, content: [{ type: 'text', text: activeDoc?.title || 'Document Title' }] },
        { type: 'paragraph', attrs: { style: 'Subtitle', textAlign: 'center' }, content: [{ type: 'text', text: 'Prepared with Offline Word' }] },
        { type: 'paragraph', attrs: { textAlign: 'center' }, content: [{ type: 'text', text: new Date().toLocaleDateString() }] },
        { type: 'pageBreak' },
      ])
      .run();
  };

  const insertTextBox = () => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [
              {
                type: 'tableCell',
                attrs: { backgroundColor: '#EFF6FF' },
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Text Box: Type your callout content here.' }] }],
              },
            ],
          },
        ],
      })
      .run();
  };

  const changeFontSize = (delta: number) => {
    if (!editor) return;
    const current = editor.getAttributes('textStyle').fontSize || '11pt';
    const num = parseFloat(current) || 11;
    const next = Math.max(8, Math.min(72, num + delta));
    editor.chain().focus().setMark('textStyle', { fontSize: `${next}pt` }).run();
  };

  const currentFontFamily = editor?.getAttributes('textStyle').fontFamily || 'Calibri';
  const currentFontSize = editor?.getAttributes('textStyle').fontSize || '11pt';

  return (
    <div className="no-print bg-[#F3F4F6] border-b border-gray-300 select-none">
      {/* Hidden file inputs */}
      <input
        ref={docxInputRef}
        type="file"
        accept=".docx,.txt,.rtf,.html,.htm,.odt"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportDocx(f);
          e.target.value = '';
        }}
      />
      <input
        ref={pdfViewInputRef}
        type="file"
        accept=".pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onOpenPdfViewer(f);
          e.target.value = '';
        }}
      />
      <input
        ref={pdfImportInputRef}
        type="file"
        accept=".pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportPdfEditable(f, ocrOnImport);
          e.target.value = '';
        }}
      />
      <input
        ref={imgInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadImage(f);
          e.target.value = '';
        }}
      />

      {/* Ribbon Tab Headers */}
      <div className="flex items-center justify-between px-3 bg-white border-b border-gray-200">
        <div className="flex items-center gap-0.5">
          {RIBBON_TABS.map((tab) => {
            const active = ribbonTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setRibbonTab(tab)}
                className={`px-3 py-1.5 text-xs transition relative ${
                  tab === 'File'
                    ? active
                      ? 'bg-[#185ABD] text-white font-semibold'
                      : 'text-[#185ABD] font-semibold hover:bg-blue-50'
                    : active
                    ? 'text-[#185ABD] font-semibold bg-[#F3F4F6] border-t-2 border-t-[#185ABD]'
                    : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>

        {trackChanges && (
          <div className="text-[11px] font-medium text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
            Track Changes: ON
          </div>
        )}
      </div>

      {/* Ribbon Tool Groups */}
      <div className="h-12 px-2 flex items-center overflow-x-auto gap-1">
        {ribbonTab === 'File' && (
          <>
            <div className={groupCls}>
              <button onClick={onNewDocument} className={btnCls()}>
                <FilePlus className="w-3.5 h-3.5 text-[#185ABD]" /> New
              </button>
              <button onClick={() => toggleFileBrowser(true)} className={btnCls()}>
                <FolderOpen className="w-3.5 h-3.5 text-amber-600" /> Local Browser
              </button>
              <button onClick={() => docxInputRef.current?.click()} className={btnCls()}>
                <FileInput className="w-3.5 h-3.5 text-blue-600" /> Open DOCX/TXT/RTF
              </button>
              <button onClick={() => pdfViewInputRef.current?.click()} className={btnCls()}>
                <FileSearch className="w-3.5 h-3.5 text-red-600" /> Open PDF Viewer
              </button>
              <div className="flex items-center gap-1">
                <button onClick={() => pdfImportInputRef.current?.click()} className={btnCls()}>
                  <FileText className="w-3.5 h-3.5 text-orange-600" /> Import PDF (Editable)
                </button>
                <label className="flex items-center gap-1 text-[11px] text-gray-600 cursor-pointer" title="Use Tesseract OCR if scanned">
                  <input type="checkbox" checked={ocrOnImport} onChange={(e) => setOcrOnImport(e.target.checked)} />
                  OCR
                </label>
              </div>
            </div>
            <div className={groupCls}>
              <button onClick={onSave} disabled={!activeDoc} className={btnCls()}>
                <Save className="w-3.5 h-3.5 text-[#185ABD]" /> Save
              </button>
              <button onClick={onSaveCopy} disabled={!activeDoc} className={btnCls()}>
                <Copy className="w-3.5 h-3.5" /> Save a Copy
              </button>
              <button onClick={onExportDocx} disabled={!activeDoc} className={btnCls()}>
                <FileDown className="w-3.5 h-3.5 text-blue-700" /> Export DOCX
              </button>
              <button onClick={onExportPdf} disabled={!activeDoc} className={btnCls()}>
                <Download className="w-3.5 h-3.5 text-red-600" /> Export PDF
              </button>
              <button onClick={() => onExportOther('txt')} disabled={!activeDoc} className={btnCls()}>
                TXT
              </button>
              <button onClick={() => onExportOther('rtf')} disabled={!activeDoc} className={btnCls()}>
                RTF
              </button>
              <button onClick={() => onExportOther('html')} disabled={!activeDoc} className={btnCls()}>
                HTML
              </button>
            </div>
            <div className={groupCls}>
              <button onClick={() => window.print()} className={btnCls()}>
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
              <button onClick={() => togglePropertiesModal(true)} disabled={!activeDoc} className={btnCls()}>
                <Info className="w-3.5 h-3.5" /> Properties
              </button>
              <button onClick={onDeleteDoc} disabled={!activeDoc} className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-red-600 hover:bg-red-50">
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            </div>
          </>
        )}

        {ribbonTab === 'Home' && (
          <>
            {/* Clipboard */}
            <div className={groupCls}>
              <button onClick={() => document.execCommand('cut')} title="Cut (Ctrl+X)" className={iconBtnCls()}>
                <Scissors className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => document.execCommand('copy')} title="Copy (Ctrl+C)" className={iconBtnCls()}>
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={async () => {
                  try {
                    const txt = await navigator.clipboard.readText();
                    editor?.chain().focus().insertContent(txt).run();
                  } catch {
                    document.execCommand('paste');
                  }
                }}
                title="Paste"
                className={iconBtnCls()}
              >
                <Clipboard className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={applyFormatPainter}
                title="Format Painter"
                className={iconBtnCls(!!formatPainterMarks)}
              >
                <Paintbrush className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Font */}
            <div className={groupCls}>
              <select
                value={currentFontFamily}
                onChange={(e) => editor?.chain().focus().setFontFamily(e.target.value).run()}
                className="h-7 px-1.5 text-xs bg-white border border-gray-300 rounded w-28"
                title="Font Family"
              >
                {capabilities.installed_fonts.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
              <select
                value={currentFontSize}
                onChange={(e) => editor?.chain().focus().setMark('textStyle', { fontSize: e.target.value }).run()}
                className="h-7 px-1 text-xs bg-white border border-gray-300 rounded w-16"
                title="Font Size"
              >
                {FONT_SIZES.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
              <button onClick={() => changeFontSize(1)} title="Increase Font Size" className={btnCls()}>
                A+
              </button>
              <button onClick={() => changeFontSize(-1)} title="Decrease Font Size" className={btnCls()}>
                A-
              </button>
              <button onClick={() => editor?.chain().focus().toggleBold().run()} title="Bold (Ctrl+B)" className={iconBtnCls(editor?.isActive('bold'))}>
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => editor?.chain().focus().toggleItalic().run()} title="Italic (Ctrl+I)" className={iconBtnCls(editor?.isActive('italic'))}>
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => editor?.chain().focus().toggleUnderline().run()} title="Underline (Ctrl+U)" className={iconBtnCls(editor?.isActive('underline'))}>
                <Underline className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => editor?.chain().focus().toggleStrike().run()} title="Strikethrough" className={iconBtnCls(editor?.isActive('strike'))}>
                <Strikethrough className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => editor?.chain().focus().toggleSubscript().run()} title="Subscript" className={iconBtnCls(editor?.isActive('subscript'))}>
                <Subscript className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => editor?.chain().focus().toggleSuperscript().run()} title="Superscript" className={iconBtnCls(editor?.isActive('superscript'))}>
                <Superscript className="w-3.5 h-3.5" />
              </button>
              <div className="relative flex items-center">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyTextColor(selectedTextColor)}
                  title="Text Color"
                  className="px-1.5 py-0.5 rounded-l hover:bg-gray-200/80 flex flex-col items-center justify-center leading-none"
                >
                  <span className="text-xs font-bold text-gray-800">A</span>
                  <span className="w-3.5 h-1 rounded-sm mt-0.5" style={{ backgroundColor: selectedTextColor }} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowColorMenu((v) => !v)}
                  title="Choose Text Color"
                  className="px-0.5 py-1.5 rounded-r hover:bg-gray-200/80 text-[9px] text-gray-600"
                >
                  ▼
                </button>
                {showColorMenu && (
                  <div
                    onMouseDown={(e) => e.preventDefault()}
                    className="absolute left-0 top-full mt-1 z-50 bg-white border border-gray-300 rounded shadow-lg p-2 w-40"
                  >
                    <div className="grid grid-cols-5 gap-1.5 mb-2">
                      {TEXT_COLOR_PRESETS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => applyTextColor(c)}
                          title={c}
                          className="w-5 h-5 rounded border border-gray-300 hover:scale-110 transition-transform"
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <label className="flex items-center justify-between text-[11px] text-gray-700 pt-1 border-t border-gray-200 cursor-pointer">
                      <span>More Colors...</span>
                      <input
                        type="color"
                        value={selectedTextColor}
                        onInput={(e) => {
                          const val = (e.target as HTMLInputElement).value;
                          setSelectedTextColor(val);
                          editor?.chain().focus().setColor(val).run();
                        }}
                        onChange={(e) => applyTextColor(e.target.value)}
                        onBlur={(e) => {
                          const val = e.target.value;
                          setSelectedTextColor(val);
                          editor?.chain().focus().setColor(val).run();
                        }}
                        className="w-6 h-5 p-0 border border-gray-300 rounded cursor-pointer"
                      />
                    </label>
                  </div>
                )}
              </div>
              <button
                onClick={() => editor?.chain().focus().toggleHighlight({ color: '#FEF08A' }).run()}
                title="Highlight Yellow"
                className={iconBtnCls(editor?.isActive('highlight'))}
              >
                <Highlighter className="w-3.5 h-3.5 text-amber-500" />
              </button>
              <button onClick={() => applyCase('upper')} title="UPPERCASE" className={btnCls()}>
                AA
              </button>
              <button onClick={() => applyCase('lower')} title="lowercase" className={btnCls()}>
                aa
              </button>
              <button
                onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}
                title="Clear Formatting"
                className={iconBtnCls()}
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Paragraph */}
            <div className={groupCls}>
              <button onClick={() => editor?.chain().focus().setTextAlign('left').run()} title="Align Left" className={iconBtnCls(editor?.isActive({ textAlign: 'left' }))}>
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => editor?.chain().focus().setTextAlign('center').run()} title="Center" className={iconBtnCls(editor?.isActive({ textAlign: 'center' }))}>
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => editor?.chain().focus().setTextAlign('right').run()} title="Align Right" className={iconBtnCls(editor?.isActive({ textAlign: 'right' }))}>
                <AlignRight className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => editor?.chain().focus().setTextAlign('justify').run()} title="Justify" className={iconBtnCls(editor?.isActive({ textAlign: 'justify' }))}>
                <AlignJustify className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => editor?.chain().focus().toggleBulletList().run()} title="Bullets" className={iconBtnCls(editor?.isActive('bulletList'))}>
                <List className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => editor?.chain().focus().toggleOrderedList().run()} title="Numbering" className={iconBtnCls(editor?.isActive('orderedList'))}>
                <ListOrdered className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => {
                  const cur = editor?.getAttributes('paragraph').indentLeft || 0;
                  editor?.chain().focus().updateAttributes('paragraph', { indentLeft: cur + 18 }).run();
                }}
                title="Increase Indent"
                className={iconBtnCls()}
              >
                <Indent className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => {
                  const cur = editor?.getAttributes('paragraph').indentLeft || 0;
                  editor?.chain().focus().updateAttributes('paragraph', { indentLeft: Math.max(0, cur - 18) }).run();
                }}
                title="Decrease Indent"
                className={iconBtnCls()}
              >
                <Outdent className="w-3.5 h-3.5" />
              </button>
              <select
                defaultValue="1.15"
                onChange={(e) => editor?.chain().focus().updateAttributes('paragraph', { lineHeight: e.target.value }).run()}
                className="h-7 px-1 text-xs bg-white border border-gray-300 rounded"
                title="Line Spacing"
              >
                <option value="1.0">1.0</option>
                <option value="1.15">1.15</option>
                <option value="1.5">1.5</option>
                <option value="2.0">2.0</option>
              </select>
            </div>

            {/* Styles */}
            <div className={groupCls}>
              <select
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'Normal') editor?.chain().focus().setParagraph().updateAttributes('paragraph', { style: 'Normal' }).run();
                  else if (val === 'Title') editor?.chain().focus().setHeading({ level: 1 }).updateAttributes('heading', { style: 'Title' }).run();
                  else if (val === 'Subtitle') editor?.chain().focus().setParagraph().updateAttributes('paragraph', { style: 'Subtitle' }).run();
                  else if (val.startsWith('Heading')) {
                    const lvl = parseInt(val.replace('Heading', ''), 10) as 1 | 2 | 3 | 4 | 5 | 6;
                    editor?.chain().focus().setHeading({ level: lvl }).updateAttributes('heading', { style: val }).run();
                  } else if (val === 'Quote') editor?.chain().focus().toggleBlockquote().run();
                }}
                className="h-7 px-2 text-xs bg-white border border-gray-300 rounded"
                title="Styles"
              >
                <option value="Normal">Normal</option>
                <option value="Title">Title</option>
                <option value="Subtitle">Subtitle</option>
                <option value="Heading1">Heading 1</option>
                <option value="Heading2">Heading 2</option>
                <option value="Heading3">Heading 3</option>
                <option value="Heading4">Heading 4</option>
                <option value="Quote">Quote</option>
              </select>
            </div>

            {/* Editing */}
            <div className={groupCls}>
              <button onClick={() => toggleFindReplace(true)} className={btnCls()}>
                <Search className="w-3.5 h-3.5" /> Find & Replace
              </button>
            </div>
          </>
        )}

        {ribbonTab === 'Insert' && (
          <>
            <div className={groupCls}>
              <button onClick={insertCoverPage} className={btnCls()}>
                <LayoutTemplate className="w-3.5 h-3.5 text-blue-600" /> Cover Page
              </button>
              <button onClick={() => editor?.chain().focus().insertContent({ type: 'pageBreak' }).run()} className={btnCls()}>
                <SeparatorHorizontal className="w-3.5 h-3.5" /> Page Break
              </button>
            </div>
            <div className={groupCls}>
              <button
                onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
                className={btnCls()}
              >
                <TableIcon className="w-3.5 h-3.5 text-blue-700" /> Table 3x3
              </button>
              {editor?.isActive('table') && (
                <>
                  <button onClick={() => editor.chain().focus().addRowAfter().run()} className={btnCls()}>+Row</button>
                  <button onClick={() => editor.chain().focus().addColumnAfter().run()} className={btnCls()}>+Col</button>
                  <button onClick={() => editor.chain().focus().deleteRow().run()} className={btnCls()}>-Row</button>
                  <button onClick={() => editor.chain().focus().deleteColumn().run()} className={btnCls()}>-Col</button>
                  <button onClick={() => editor.chain().focus().mergeCells().run()} className={btnCls()}>Merge</button>
                  <button onClick={() => editor.chain().focus().splitCell().run()} className={btnCls()}>Split</button>
                  <button onClick={() => editor.chain().focus().deleteTable().run()} className="text-xs px-2 py-1 text-red-600 hover:bg-red-50 rounded">Del Table</button>
                </>
              )}
            </div>
            <div className={groupCls}>
              <button onClick={() => imgInputRef.current?.click()} disabled={!activeDoc} className={btnCls()}>
                <ImageIcon className="w-3.5 h-3.5 text-emerald-600" /> Picture
              </button>
              <button onClick={insertTextBox} className={btnCls()}>
                <Square className="w-3.5 h-3.5 text-indigo-600" /> Text Box
              </button>
              <button onClick={() => editor?.chain().focus().setHorizontalRule().run()} className={btnCls()}>
                <Minus className="w-3.5 h-3.5" /> Divider
              </button>
            </div>
            <div className={groupCls}>
              <button onClick={insertLink} className={btnCls(editor?.isActive('link'))}>
                <Link2 className="w-3.5 h-3.5 text-blue-600" /> Hyperlink
              </button>
              <button onClick={() => toggleSymbolModal(true)} className={btnCls()}>
                <Sparkles className="w-3.5 h-3.5" /> Symbols
              </button>
              <button onClick={() => toggleEquationModal(true)} className={btnCls()}>
                <Sigma className="w-3.5 h-3.5 text-purple-600" /> Equation (LaTeX)
              </button>
            </div>
          </>
        )}

        {ribbonTab === 'Layout' && (
          <>
            <div className={groupCls}>
              <span className="text-[11px] text-gray-500 mr-1">Margins:</span>
              <select
                onChange={(e) => {
                  const m = e.target.value;
                  if (m === 'normal') updateActivePageSetup({ margins_mm: { top: 25.4, bottom: 25.4, left: 25.4, right: 25.4 } });
                  if (m === 'narrow') updateActivePageSetup({ margins_mm: { top: 12.7, bottom: 12.7, left: 12.7, right: 12.7 } });
                  if (m === 'wide') updateActivePageSetup({ margins_mm: { top: 25.4, bottom: 25.4, left: 50.8, right: 50.8 } });
                }}
                className="h-7 px-1.5 text-xs bg-white border border-gray-300 rounded"
              >
                <option value="normal">Normal (25.4mm)</option>
                <option value="narrow">Narrow (12.7mm)</option>
                <option value="wide">Wide (50.8mm L/R)</option>
              </select>
            </div>
            <div className={groupCls}>
              <span className="text-[11px] text-gray-500 mr-1">Orientation:</span>
              <button
                onClick={() => updateActivePageSetup({ orientation: 'portrait' })}
                className={btnCls(activeDoc?.page_setup?.orientation === 'portrait')}
              >
                Portrait
              </button>
              <button
                onClick={() => updateActivePageSetup({ orientation: 'landscape' })}
                className={btnCls(activeDoc?.page_setup?.orientation === 'landscape')}
              >
                Landscape
              </button>
            </div>
            <div className={groupCls}>
              <span className="text-[11px] text-gray-500 mr-1">Size:</span>
              <select
                value={activeDoc?.page_setup?.paper_size || 'A4'}
                onChange={(e) => {
                  const sz = e.target.value as 'A4' | 'Letter' | 'Legal' | 'A5';
                  const dims: Record<string, [number, number]> = {
                    A4: [210, 297],
                    Letter: [215.9, 279.4],
                    Legal: [215.9, 355.6],
                    A5: [148, 210],
                  };
                  const [w, h] = dims[sz] || [210, 297];
                  updateActivePageSetup({ paper_size: sz, width_mm: w, height_mm: h });
                }}
                className="h-7 px-1.5 text-xs bg-white border border-gray-300 rounded"
              >
                <option value="A4">A4 (210 × 297 mm)</option>
                <option value="Letter">Letter (8.5 × 11 in)</option>
                <option value="Legal">Legal (8.5 × 14 in)</option>
                <option value="A5">A5 (148 × 210 mm)</option>
              </select>
            </div>
            <div className={groupCls}>
              <Columns className="w-3.5 h-3.5 text-gray-600" />
              <select
                value={activeDoc?.page_setup?.columns || 1}
                onChange={(e) => updateActivePageSetup({ columns: Number(e.target.value) })}
                className="h-7 px-1.5 text-xs bg-white border border-gray-300 rounded"
              >
                <option value={1}>1 Column</option>
                <option value={2}>2 Columns</option>
                <option value={3}>3 Columns</option>
              </select>
              <button onClick={() => editor?.chain().focus().insertContent({ type: 'sectionBreak' }).run()} className={btnCls()}>
                Section Break
              </button>
            </div>
            <div className={groupCls}>
              <Palette className="w-3.5 h-3.5 text-gray-600" />
              <input
                type="color"
                title="Page Background Color"
                value={activeDoc?.page_setup?.page_color || '#ffffff'}
                onChange={(e) => updateActivePageSetup({ page_color: e.target.value })}
                className="w-6 h-6 p-0 border border-gray-300 rounded cursor-pointer"
              />
            </div>
          </>
        )}

        {ribbonTab === 'References' && (
          <>
            <div className={groupCls}>
              <button
                onClick={() =>
                  editor?.chain().focus('start').insertContent({ type: 'tocBlock', attrs: { title: 'Table of Contents' } }).run()
                }
                className={btnCls()}
              >
                <BookOpen className="w-3.5 h-3.5 text-[#185ABD]" /> Insert Table of Contents
              </button>
              <button
                onClick={() => {
                  if (!editor) return;
                  const headings: string[] = [];
                  editor.state.doc.descendants((n) => {
                    if (n.type.name === 'heading') {
                      const txt = n.textContent.trim();
                      if (txt) headings.push(`${'  '.repeat((n.attrs.level || 1) - 1)}• ${txt}`);
                    }
                  });
                  setStatusMessage(headings.length ? `TOC updated (${headings.length} headings found).` : 'No headings found for TOC.');
                }}
                className={btnCls()}
              >
                Update TOC
              </button>
            </div>
            <div className={groupCls}>
              <button onClick={insertFootnote} className={btnCls()}>
                <Pilcrow className="w-3.5 h-3.5" /> Insert Footnote
              </button>
              <button
                onClick={() => {
                  const fig = window.prompt('Caption text (e.g., Figure 1: Architecture):');
                  if (fig && editor) {
                    editor.chain().focus().insertContent({ type: 'paragraph', attrs: { style: 'Caption' }, content: [{ type: 'text', text: fig }] }).run();
                  }
                }}
                className={btnCls()}
              >
                Insert Caption
              </button>
            </div>
          </>
        )}

        {ribbonTab === 'Review' && (
          <>
            <div className={groupCls}>
              <button onClick={toggleSpellcheck} className={btnCls(spellcheckEnabled)}>
                <SpellCheck className="w-3.5 h-3.5 text-emerald-600" /> Spellcheck ({spellcheckEnabled ? 'ON' : 'OFF'})
              </button>
            </div>
            <div className={groupCls}>
              <button onClick={onAddComment} disabled={!activeDoc} className={btnCls()}>
                <MessageSquarePlus className="w-3.5 h-3.5 text-amber-600" /> New Comment
              </button>
              <button onClick={toggleCommentsPane} className={btnCls(showCommentsPane)}>
                Comments Pane
              </button>
            </div>
            <div className={groupCls}>
              <button onClick={toggleTrackChanges} className={btnCls(trackChanges)}>
                <FileCheck className="w-3.5 h-3.5 text-blue-600" /> Track Changes
              </button>
              <button onClick={onAcceptAllChanges} className={btnCls()}>
                <Check className="w-3.5 h-3.5 text-emerald-600" /> Accept All
              </button>
              <button onClick={onRejectAllChanges} className={btnCls()}>
                <X className="w-3.5 h-3.5 text-red-600" /> Reject All
              </button>
            </div>
            <div className={groupCls}>
              <button onClick={() => toggleCompareModal(true)} disabled={!activeDoc} className={btnCls()}>
                <GitCompare className="w-3.5 h-3.5" /> Compare
              </button>
              <button onClick={() => toggleVersionHistory(true)} disabled={!activeDoc} className={btnCls()}>
                <History className="w-3.5 h-3.5" /> Version History
              </button>
            </div>
          </>
        )}

        {ribbonTab === 'View' && (
          <>
            <div className={groupCls}>
              <button onClick={() => setViewMode('print')} className={btnCls(viewMode === 'print')}>
                Print Layout
              </button>
              <button onClick={() => setViewMode('web')} className={btnCls(viewMode === 'web')}>
                Web Layout
              </button>
              <button onClick={() => setViewMode('draft')} className={btnCls(viewMode === 'draft')}>
                Draft
              </button>
            </div>
            <div className={groupCls}>
              <button onClick={toggleNavPane} className={btnCls(showNavPane)}>
                <PanelLeft className="w-3.5 h-3.5" /> Navigation Pane
              </button>
              <button onClick={toggleRuler} className={btnCls(showRuler)}>
                <Ruler className="w-3.5 h-3.5" /> Ruler
              </button>
              <button onClick={toggleGridlines} className={btnCls(showGridlines)}>
                <Grid className="w-3.5 h-3.5" /> Gridlines
              </button>
            </div>
            <div className={groupCls}>
              <button onClick={() => setZoom(zoom - 10)} className={iconBtnCls()}>
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-medium w-10 text-center">{zoom}%</span>
              <button onClick={() => setZoom(zoom + 10)} className={iconBtnCls()}>
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setZoom(100)} className={btnCls(zoom === 100)}>
                100%
              </button>
              <button
                onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
                className={btnCls()}
              >
                <Maximize2 className="w-3.5 h-3.5" /> Full Screen
              </button>
            </div>
          </>
        )}

        {ribbonTab === 'Help' && (
          <div className="flex items-center gap-4 px-3 text-xs text-gray-700">
            <span>
              <strong>Shortcuts:</strong> Ctrl+N New | Ctrl+S Save | Ctrl+F Find | Ctrl+B/I/U Format | Ctrl+Z/Y Undo/Redo | Ctrl+P Print
            </span>
            <span className="text-gray-400">|</span>
            <span>
              <strong>PDF Engine:</strong> {capabilities.libreoffice_available ? 'LibreOffice Headless' : 'ReportLab Unicode (Offline)'}
            </span>
            <span>
              <strong>OCR:</strong> {capabilities.tesseract_available ? 'Tesseract Ready' : 'Not Installed'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
