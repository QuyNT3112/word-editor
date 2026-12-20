import { Extension, Mark, Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import katex from 'katex';

export const FontSizeExtension = Extension.create({
  name: 'fontSize',
  addOptions() {
    return { types: ['textStyle'] };
  },
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (el) => el.style.fontSize || null,
            renderHTML: (attrs) => (attrs.fontSize ? { style: `font-size: ${attrs.fontSize}` } : {}),
          },
          letterSpacing: {
            default: null,
            parseHTML: (el) => el.style.letterSpacing || null,
            renderHTML: (attrs) =>
              attrs.letterSpacing ? { style: `letter-spacing: ${attrs.letterSpacing}` } : {},
          },
        },
      },
    ];
  },
});

export const ParagraphFormattingExtension = Extension.create({
  name: 'paragraphFormatting',
  addOptions() {
    return { types: ['paragraph', 'heading'] };
  },
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          style: {
            default: 'Normal',
            parseHTML: (el) => el.getAttribute('data-style') || 'Normal',
            renderHTML: (attrs) => (attrs.style && attrs.style !== 'Normal' ? { 'data-style': attrs.style } : {}),
          },
          lineHeight: {
            default: null,
            parseHTML: (el) => el.style.lineHeight || null,
            renderHTML: (attrs) => (attrs.lineHeight ? { style: `line-height: ${attrs.lineHeight}` } : {}),
          },
          spaceBefore: {
            default: null,
            parseHTML: (el) => el.style.marginTop || null,
            renderHTML: (attrs) =>
              attrs.spaceBefore ? { style: `margin-top: ${attrs.spaceBefore}pt` } : {},
          },
          spaceAfter: {
            default: null,
            parseHTML: (el) => el.style.marginBottom || null,
            renderHTML: (attrs) =>
              attrs.spaceAfter != null ? { style: `margin-bottom: ${attrs.spaceAfter}pt` } : {},
          },
          indentLeft: {
            default: 0,
            parseHTML: (el) => parseFloat(el.style.marginLeft) || 0,
            renderHTML: (attrs) =>
              attrs.indentLeft ? { style: `margin-left: ${attrs.indentLeft}pt` } : {},
          },
          backgroundColor: {
            default: null,
            parseHTML: (el) => el.style.backgroundColor || null,
            renderHTML: (attrs) =>
              attrs.backgroundColor ? { style: `background-color: ${attrs.backgroundColor}; padding: 2px 4px;` } : {},
          },
          keepWithNext: {
            default: false,
            renderHTML: (attrs) => (attrs.keepWithNext ? { 'data-keep-with-next': 'true' } : {}),
          },
          pageBreakBefore: {
            default: false,
            renderHTML: (attrs) =>
              attrs.pageBreakBefore ? { style: 'page-break-before: always;' } : {},
          },
        },
      },
    ];
  },
});

export const PageBreakNode = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  parseHTML() {
    return [{ tag: 'div[data-page-break]' }];
  },
  renderHTML() {
    return [
      'div',
      {
        'data-page-break': 'true',
        class: 'my-6 border-t-2 border-dashed border-blue-300 relative text-center select-none',
      },
      ['span', { class: 'bg-white px-2 text-[10px] text-blue-500 uppercase tracking-wider -top-2.5 relative' }, 'Page Break'],
    ];
  },
});

export const SectionBreakNode = Node.create({
  name: 'sectionBreak',
  group: 'block',
  atom: true,
  addAttributes() {
    return {
      breakType: { default: 'nextPage' },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-section-break]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-section-break': 'true',
        class: 'my-6 border-t-2 border-dotted border-indigo-400 relative text-center select-none',
      }),
      ['span', { class: 'bg-white px-2 text-[10px] text-indigo-600 uppercase tracking-wider -top-2.5 relative' }, 'Section Break (Next Page)'],
    ];
  },
});

export const EquationBlockNode = Node.create({
  name: 'equationBlock',
  group: 'block',
  atom: true,
  addAttributes() {
    return {
      latex: { default: 'E = mc^2' },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-equation-block]' }];
  },
  renderHTML({ node }) {
    const latex = node.attrs.latex || '';
    let rendered = latex;
    try {
      rendered = katex.renderToString(latex, { throwOnError: false, displayMode: true });
    } catch {
      rendered = latex;
    }
    const wrapper = document.createElement('div');
    wrapper.setAttribute('data-equation-block', 'true');
    wrapper.setAttribute('data-latex', latex);
    wrapper.className = 'my-3 py-2 px-4 bg-slate-50 border border-slate-200 rounded text-center';
    wrapper.innerHTML = rendered;
    return wrapper;
  },
});

export const TocBlockNode = Node.create({
  name: 'tocBlock',
  group: 'block',
  atom: true,
  addAttributes() {
    return {
      title: { default: 'Table of Contents' },
      maxLevel: { default: 3 },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-toc-block]' }];
  },
  renderHTML({ node }) {
    return [
      'div',
      {
        'data-toc-block': 'true',
        class: 'my-4 p-4 border border-slate-300 bg-slate-50 rounded',
      },
      ['div', { class: 'font-bold text-sm text-[#1F4E79] mb-1' }, node.attrs.title || 'Table of Contents'],
      ['div', { class: 'text-xs text-slate-500' }, 'Generated automatically from document Headings. Click "Update TOC" in References to refresh.'],
    ];
  },
});

export const FootnoteRefNode = Node.create({
  name: 'footnoteRef',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes() {
    return {
      id: { default: '' },
      number: { default: 1 },
      text: { default: '' },
    };
  },
  parseHTML() {
    return [{ tag: 'sup[data-footnote-id]' }];
  },
  renderHTML({ node }) {
    return [
      'sup',
      {
        'data-footnote-id': node.attrs.id,
        title: node.attrs.text,
        class: 'text-blue-700 font-semibold cursor-help px-0.5',
      },
      `[${node.attrs.number}]`,
    ];
  },
});

export const CommentMark = Mark.create({
  name: 'commentMark',
  addAttributes() {
    return {
      commentId: { default: null },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-comment-id]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { 'data-comment-id': HTMLAttributes.commentId }), 0];
  },
});

export const TrackInsertMark = Mark.create({
  name: 'trackInsert',
  addAttributes() {
    return {
      author: { default: 'Local User' },
      date: { default: '' },
    };
  },
  parseHTML() {
    return [{ tag: 'ins[data-track-insert]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['ins', mergeAttributes(HTMLAttributes, { 'data-track-insert': 'true' }), 0];
  },
});

export const TrackDeleteMark = Mark.create({
  name: 'trackDelete',
  addAttributes() {
    return {
      author: { default: 'Local User' },
      date: { default: '' },
    };
  },
  parseHTML() {
    return [{ tag: 'del[data-track-delete]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['del', mergeAttributes(HTMLAttributes, { 'data-track-delete': 'true' }), 0];
  },
});
