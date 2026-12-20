import html
import io
import re
from pathlib import Path
from django.conf import settings
from docx import Document as PythonDocxDocument
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_COLOR_INDEX
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Inches, Mm, Pt, RGBColor

from .ooxml_layer import OoxmlCompatibilityLayer


PAPER_SIZES_MM = {
    "A4": (210.0, 297.0),
    "Letter": (215.9, 279.4),
    "Legal": (215.9, 355.6),
    "A5": (148.0, 210.0),
}


def _parse_pt(val, default=11.0) -> float:
    if isinstance(val, (int, float)):
        return float(val)
    if isinstance(val, str):
        m = re.search(r"([0-9]+(?:\.[0-9]+)?)", val)
        if m:
            return float(m.group(1))
    return default


def _hex_to_rgb(hex_str: str | None) -> RGBColor | None:
    if not hex_str:
        return None
    s = hex_str.lstrip("#")
    if len(s) == 6:
        try:
            return RGBColor(int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))
        except ValueError:
            return None
    return None


def _apply_page_setup(section, page_setup: dict):
    ps = page_setup or {}
    paper = ps.get("paper_size", "A4")
    w_mm, h_mm = PAPER_SIZES_MM.get(paper, (ps.get("width_mm", 210.0), ps.get("height_mm", 297.0)))
    orient = ps.get("orientation", "portrait")
    if orient == "landscape":
        section.orientation = WD_ORIENT.LANDSCAPE
        section.page_width = Mm(max(w_mm, h_mm))
        section.page_height = Mm(min(w_mm, h_mm))
    else:
        section.orientation = WD_ORIENT.PORTRAIT
        section.page_width = Mm(min(w_mm, h_mm))
        section.page_height = Mm(max(w_mm, h_mm))

    margins = ps.get("margins_mm") or {}
    section.top_margin = Mm(float(margins.get("top", 25.4)))
    section.bottom_margin = Mm(float(margins.get("bottom", 25.4)))
    section.left_margin = Mm(float(margins.get("left", 25.4)))
    section.right_margin = Mm(float(margins.get("right", 25.4)))
    section.header_distance = Mm(float(ps.get("header_distance_mm", 12.7)))
    section.footer_distance = Mm(float(ps.get("footer_distance_mm", 12.7)))
    section.different_first_page_header_footer = bool(ps.get("different_first_page", False))

    cols = int(ps.get("columns", 1) or 1)
    if cols > 1:
        sectPr = section._sectPr
        cols_elem = sectPr.find(qn("w:cols"))
        if cols_elem is None:
            cols_elem = OxmlElement("w:cols")
            sectPr.append(cols_elem)
        cols_elem.set(qn("w:num"), str(cols))


def _add_hyperlink(paragraph, url: str, text: str, marks: dict):
    part = paragraph.part
    r_id = part.relate_to(
        url,
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink",
        is_external=True,
    )
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), r_id)
    new_run = OxmlElement("w:r")
    rPr = OxmlElement("w:rPr")
    c = OxmlElement("w:color")
    c.set(qn("w:val"), "0563C1")
    u = OxmlElement("w:u")
    u.set(qn("w:val"), "single")
    rPr.append(c)
    rPr.append(u)
    new_run.append(rPr)
    t = OxmlElement("w:t")
    t.text = text
    new_run.append(t)
    hyperlink.append(new_run)
    paragraph._p.append(hyperlink)


def _apply_run_marks(run, marks: dict):
    if marks.get("bold"):
        run.bold = True
    if marks.get("italic"):
        run.italic = True
    if marks.get("underline"):
        run.underline = True
    if marks.get("strike"):
        run.font.strike = True
    if marks.get("subscript"):
        run.font.subscript = True
    if marks.get("superscript"):
        run.font.superscript = True
    if marks.get("font_family"):
        run.font.name = marks["font_family"]
    if marks.get("font_size"):
        run.font.size = Pt(_parse_pt(marks["font_size"], 11.0))
    rgb = _hex_to_rgb(marks.get("color"))
    if rgb:
        run.font.color.rgb = rgb
    if marks.get("highlight"):
        run.font.highlight_color = WD_COLOR_INDEX.YELLOW


def _write_paragraph(container, blk: dict, footnotes_acc: list):
    style_name = blk.get("style", "Normal")
    style_map = {
        "Normal": "Normal",
        "Title": "Title",
        "Subtitle": "Subtitle",
        "Heading1": "Heading 1",
        "Heading2": "Heading 2",
        "Heading3": "Heading 3",
        "Heading4": "Heading 4",
        "Heading5": "Heading 5",
        "Heading6": "Heading 6",
        "Quote": "Quote",
        "IntenseQuote": "Intense Quote",
        "Caption": "Caption",
    }
    list_info = blk.get("list")
    if list_info:
        target_style = "List Number" if list_info.get("type") == "ordered" else "List Bullet"
    else:
        target_style = style_map.get(style_name, "Normal")

    try:
        p = container.add_paragraph(style=target_style)
    except KeyError:
        p = container.add_paragraph()

    align_map = {
        "left": WD_ALIGN_PARAGRAPH.LEFT,
        "center": WD_ALIGN_PARAGRAPH.CENTER,
        "right": WD_ALIGN_PARAGRAPH.RIGHT,
        "justify": WD_ALIGN_PARAGRAPH.JUSTIFY,
    }
    if blk.get("align") in align_map:
        p.alignment = align_map[blk["align"]]

    pf = p.paragraph_format
    if blk.get("space_before_pt"):
        pf.space_before = Pt(float(blk["space_before_pt"]))
    if blk.get("space_after_pt") is not None:
        pf.space_after = Pt(float(blk["space_after_pt"]))
    if blk.get("indent_left_pt"):
        pf.left_indent = Pt(float(blk["indent_left_pt"]))
    if blk.get("line_spacing"):
        pf.line_spacing = float(blk["line_spacing"])
    if blk.get("keep_with_next"):
        pf.keep_with_next = True
    if blk.get("page_break_before"):
        pf.page_break_before = True

    if blk.get("shading"):
        hex_fill = blk["shading"].lstrip("#")
        if len(hex_fill) == 6:
            shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_fill}"/>')
            p._p.get_or_add_pPr().append(shd)

    for run_data in blk.get("runs") or []:
        rtype = run_data.get("type", "text")
        if rtype == "break":
            p.add_run("\n")
            continue
        if rtype == "footnote_ref":
            num = run_data.get("number", len(footnotes_acc) + 1)
            fn_text = run_data.get("text", "")
            footnotes_acc.append((num, fn_text))
            r = p.add_run(f"[{num}]")
            r.font.superscript = True
            continue

        text = run_data.get("text", "")
        if not text:
            continue
        marks = run_data.get("marks") or {}
        rev = marks.get("revision")

        if rev and rev.get("type") in ("insert", "delete"):
            tag_name = "w:ins" if rev["type"] == "insert" else "w:del"
            rev_el = OxmlElement(tag_name)
            rev_el.set(qn("w:id"), str(len(p._p) + 1))
            rev_el.set(qn("w:author"), rev.get("author", "Local User"))
            r_el = OxmlElement("w:r")
            t_el = OxmlElement("w:delText" if rev["type"] == "delete" else "w:t")
            t_el.text = text
            r_el.append(t_el)
            rev_el.append(r_el)
            p._p.append(rev_el)
            continue

        if marks.get("hyperlink"):
            _add_hyperlink(p, marks["hyperlink"], text, marks)
            continue

        run = p.add_run(text)
        _apply_run_marks(run, marks)


def _resolve_local_image_path(src: str) -> Path | None:
    if not src:
        return None
    if src.startswith("/media/"):
        rel = src[len("/media/"):]
        candidate = Path(settings.MEDIA_ROOT) / rel
        if candidate.exists():
            return candidate
    if "://" in src:
        # e.g. http://127.0.0.1:8000/media/...
        idx = src.find("/media/")
        if idx != -1:
            rel = src[idx + len("/media/"):]
            candidate = Path(settings.MEDIA_ROOT) / rel
            if candidate.exists():
                return candidate
    p = Path(src)
    if p.exists():
        return p
    return None


def _write_table(py_doc, blk: dict, footnotes_acc: list):
    rows_data = blk.get("rows") or []
    if not rows_data:
        return
    # Compute grid column count from first row colspans
    num_cols = max(sum(c.get("colspan", 1) for c in r.get("cells", [])) for r in rows_data)
    num_cols = max(1, num_cols)
    table = py_doc.add_table(rows=len(rows_data), cols=num_cols)
    table.style = "Table Grid"

    # Track occupied cells from rowspan/colspan
    occupied: set[tuple[int, int]] = set()
    for r_idx, row_data in enumerate(rows_data):
        row_obj = table.rows[r_idx]
        if row_data.get("is_header"):
            trPr = row_obj._tr.get_or_add_trPr()
            trPr.append(OxmlElement("w:tblHeader"))

        c_cursor = 0
        for cell_data in row_data.get("cells") or []:
            while (r_idx, c_cursor) in occupied and c_cursor < num_cols:
                c_cursor += 1
            if c_cursor >= num_cols:
                break

            colspan = max(1, int(cell_data.get("colspan", 1)))
            rowspan = max(1, int(cell_data.get("rowspan", 1)))
            end_r = min(len(rows_data) - 1, r_idx + rowspan - 1)
            end_c = min(num_cols - 1, c_cursor + colspan - 1)

            cell = table.cell(r_idx, c_cursor)
            if end_r > r_idx or end_c > c_cursor:
                cell.merge(table.cell(end_r, end_c))

            for rr in range(r_idx, end_r + 1):
                for cc in range(c_cursor, end_c + 1):
                    occupied.add((rr, cc))

            if cell_data.get("shading"):
                hex_fill = cell_data["shading"].lstrip("#")
                if len(hex_fill) == 6:
                    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_fill}"/>')
                    cell._tc.get_or_add_tcPr().append(shd)

            # Clear default empty paragraph before writing cell blocks
            cell_blocks = cell_data.get("blocks") or []
            if cell_blocks:
                cell.text = ""
                first_used = False
                for cb in cell_blocks:
                    if cb.get("type") == "paragraph":
                        if not first_used:
                            p0 = cell.paragraphs[0]
                            for run_data in cb.get("runs") or []:
                                r = p0.add_run(run_data.get("text", ""))
                                _apply_run_marks(r, run_data.get("marks") or {})
                            first_used = True
                        else:
                            _write_paragraph(cell, cb, footnotes_acc)

            c_cursor += colspan


def _add_page_number_field(paragraph):
    run = paragraph.add_run()
    fldChar1 = parse_xml(r'<w:fldChar %s w:fldCharType="begin"/>' % nsdecls("w"))
    instrText = parse_xml(r'<w:instrText %s xml:space="preserve"> PAGE </w:instrText>' % nsdecls("w"))
    fldChar2 = parse_xml(r'<w:fldChar %s w:fldCharType="separate"/>' % nsdecls("w"))
    fldChar3 = parse_xml(r'<w:fldChar %s w:fldCharType="end"/>' % nsdecls("w"))
    run._r.append(fldChar1)
    run._r.append(instrText)
    run._r.append(fldChar2)
    run._r.append(fldChar3)


class DocxExporter:
    @staticmethod
    def export_docx(
        document_model: dict,
        output_path: str,
        original_archive_path: str | None = None,
    ) -> dict:
        py_doc = PythonDocxDocument()
        meta = document_model.get("metadata") or {}
        if meta.get("title"):
            py_doc.core_properties.title = meta["title"]
        if meta.get("author"):
            py_doc.core_properties.author = meta["author"]

        sections = document_model.get("sections") or [{"page_setup": {}, "blocks": []}]
        footnotes_acc = []

        for s_idx, sec_data in enumerate(sections):
            section = py_doc.sections[0] if s_idx == 0 else py_doc.add_section(WD_SECTION.NEW_PAGE)
            _apply_page_setup(section, sec_data.get("page_setup") or {})

            # Headers and Footers
            hdr_lines = (sec_data.get("headers") or {}).get("default") or []
            if hdr_lines:
                section.header.paragraphs[0].text = "\n".join(hdr_lines)

            ftr_lines = (sec_data.get("footers") or {}).get("default") or []
            if ftr_lines:
                p_ftr = section.footer.paragraphs[0]
                p_ftr.text = "\n".join(ftr_lines) + "  "
                _add_page_number_field(p_ftr)

            for blk in sec_data.get("blocks") or []:
                btype = blk.get("type")
                if btype == "paragraph":
                    _write_paragraph(py_doc, blk, footnotes_acc)
                elif btype == "table":
                    _write_table(py_doc, blk, footnotes_acc)
                elif btype == "image":
                    img_path = _resolve_local_image_path(blk.get("src", ""))
                    if img_path:
                        p_img = py_doc.add_paragraph()
                        align_map = {
                            "left": WD_ALIGN_PARAGRAPH.LEFT,
                            "center": WD_ALIGN_PARAGRAPH.CENTER,
                            "right": WD_ALIGN_PARAGRAPH.RIGHT,
                        }
                        p_img.alignment = align_map.get(blk.get("align", "center"), WD_ALIGN_PARAGRAPH.CENTER)
                        run = p_img.add_run()
                        w_px = blk.get("width_px")
                        run.add_picture(str(img_path), width=Inches(int(w_px) / 96.0) if w_px else None)
                        if blk.get("caption"):
                            cap = py_doc.add_paragraph(blk["caption"], style="Caption")
                            cap.alignment = p_img.alignment
                elif btype == "page_break":
                    py_doc.add_page_break()
                elif btype == "equation":
                    p_eq = py_doc.add_paragraph()
                    p_eq.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    r_eq = p_eq.add_run(blk.get("latex", ""))
                    r_eq.italic = True
                elif btype == "toc":
                    py_doc.add_paragraph(blk.get("title", "Table of Contents"), style="Heading 1")
                    for b in sec_data.get("blocks") or []:
                        if b.get("type") == "paragraph" and str(b.get("style", "")).startswith("Heading"):
                            txt = "".join(r.get("text", "") for r in b.get("runs", []))
                            if txt.strip():
                                py_doc.add_paragraph(f"• {txt}")

        # Append footnotes section at end if any
        if footnotes_acc:
            py_doc.add_paragraph("Footnotes", style="Heading 3")
            for num, ftext in footnotes_acc:
                py_doc.add_paragraph(f"[{num}] {ftext}")

        Path(output_path).parent.mkdir(parents=True, exist_ok=True)
        py_doc.save(output_path)

        OoxmlCompatibilityLayer.merge_preserved_parts(original_archive_path, output_path)
        integrity = OoxmlCompatibilityLayer.verify_docx_integrity(output_path)
        return integrity

    @staticmethod
    def export_txt(document_model: dict) -> str:
        lines = []
        for sec in document_model.get("sections") or []:
            for blk in sec.get("blocks") or []:
                if blk.get("type") == "paragraph":
                    lines.append("".join(r.get("text", "") for r in blk.get("runs", [])))
                elif blk.get("type") == "table":
                    for row in blk.get("rows") or []:
                        row_txt = []
                        for cell in row.get("cells") or []:
                            c_txt = " ".join(
                                "".join(r.get("text", "") for r in cb.get("runs", []))
                                for cb in cell.get("blocks", [])
                            )
                            row_txt.append(c_txt)
                        lines.append("\t".join(row_txt))
                elif blk.get("type") == "equation":
                    lines.append(blk.get("latex", ""))
        return "\n".join(lines)

    @staticmethod
    def export_rtf(document_model: dict) -> str:
        def esc(s: str) -> str:
            out = []
            for ch in s:
                code = ord(ch)
                if ch in ("\\", "{", "}"):
                    out.append("\\" + ch)
                elif code > 127:
                    out.append(f"\\u{code}?")
                else:
                    out.append(ch)
            return "".join(out)

        parts = [r"{\rtf1\ansi\deff0 {\fonttbl {\f0 Calibri;}}"]
        for sec in document_model.get("sections") or []:
            for blk in sec.get("blocks") or []:
                if blk.get("type") == "paragraph":
                    line = "".join(r.get("text", "") for r in blk.get("runs", []))
                    parts.append(r"\pard " + esc(line) + r"\par ")
        parts.append("}")
        return "".join(parts)

    @staticmethod
    def export_html(document_model: dict) -> str:
        title = html.escape((document_model.get("metadata") or {}).get("title", "Document"))
        body_parts = []
        for sec in document_model.get("sections") or []:
            for blk in sec.get("blocks") or []:
                btype = blk.get("type")
                if btype == "paragraph":
                    txt = "".join(html.escape(r.get("text", "")) for r in blk.get("runs", []))
                    style = blk.get("style", "Normal")
                    if style.startswith("Heading"):
                        lvl = style.replace("Heading", "")
                        lvl = lvl if lvl in ("1", "2", "3", "4", "5", "6") else "2"
                        body_parts.append(f"<h{lvl}>{txt}</h{lvl}>")
                    else:
                        body_parts.append(f"<p>{txt}</p>")
                elif btype == "table":
                    rows_html = []
                    for row in blk.get("rows") or []:
                        cells_html = []
                        for cell in row.get("cells") or []:
                            c_txt = "".join(
                                html.escape(r.get("text", ""))
                                for cb in cell.get("blocks", [])
                                for r in cb.get("runs", [])
                            )
                            tag = "th" if row.get("is_header") else "td"
                            cells_html.append(f"<{tag} style='border:1px solid #ccc;padding:6px;'>{c_txt}</{tag}>")
                        rows_html.append("<tr>" + "".join(cells_html) + "</tr>")
                    body_parts.append("<table style='border-collapse:collapse;width:100%;'>" + "".join(rows_html) + "</table>")
        return f"<!DOCTYPE html><html><head><meta charset='utf-8'><title>{title}</title></head><body>{''.join(body_parts)}</body></html>"
