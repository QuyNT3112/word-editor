import base64
import io
import os
import subprocess
import tempfile
import uuid
from pathlib import Path
import fitz  # PyMuPDF
from django.conf import settings
from django.core.files.base import ContentFile
from PIL import Image

from apps.documents.models import DocumentAsset, default_page_setup, default_styles_config
from apps.docx_engine.converter import document_model_to_editor
from apps.docx_engine.exporter import DocxExporter
from apps.settings.views import find_libreoffice, find_tesseract


def _find_unicode_font_path() -> str | None:
    candidates = [
        r"C:\Windows\Fonts\arial.ttf",
        r"C:\Windows\Fonts\times.ttf",
        r"C:\Windows\Fonts\calibri.ttf",
        r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\tahoma.ttf",
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    return None


class PdfEngineService:
    @staticmethod
    def get_pdf_info(pdf_path: str) -> dict:
        with fitz.open(pdf_path) as doc:
            meta = doc.metadata or {}
            return {
                "page_count": len(doc),
                "metadata": {
                    "title": meta.get("title") or Path(pdf_path).stem,
                    "author": meta.get("author") or "",
                    "subject": meta.get("subject") or "",
                    "creator": meta.get("creator") or "",
                },
            }

    @staticmethod
    def render_page(pdf_path: str, page_num: int, zoom: float = 1.0) -> dict:
        with fitz.open(pdf_path) as doc:
            if page_num < 1 or page_num > len(doc):
                raise ValueError(f"Page {page_num} out of range (1..{len(doc)})")
            page = doc[page_num - 1]
            rect = page.rect
            scale = max(0.5, min(3.0, float(zoom))) * 1.5
            mat = fitz.Matrix(scale, scale)
            pix = page.get_pixmap(matrix=mat, alpha=False)
            img_b64 = base64.b64encode(pix.tobytes("png")).decode("ascii")

            # Extract text spans with normalized coordinates (0..1) for selectable text overlay
            spans = []
            text_dict = page.get_text("dict")
            for block in text_dict.get("blocks", []):
                if block.get("type") != 0:
                    continue
                for line in block.get("lines", []):
                    for sp in line.get("spans", []):
                        txt = sp.get("text", "")
                        if not txt:
                            continue
                        x0, y0, x1, y1 = sp["bbox"]
                        spans.append({
                            "text": txt,
                            "x": x0 / rect.width if rect.width else 0,
                            "y": y0 / rect.height if rect.height else 0,
                            "w": (x1 - x0) / rect.width if rect.width else 0,
                            "h": (y1 - y0) / rect.height if rect.height else 0,
                            "font_size": sp.get("size", 11),
                        })

            return {
                "page": page_num,
                "page_count": len(doc),
                "width": rect.width,
                "height": rect.height,
                "image_base64": f"data:image/png;base64,{img_b64}",
                "spans": spans,
                "plain_text": page.get_text("text"),
            }

    @staticmethod
    def render_thumbnail(pdf_path: str, page_num: int) -> bytes:
        with fitz.open(pdf_path) as doc:
            page = doc[page_num - 1]
            pix = page.get_pixmap(matrix=fitz.Matrix(0.3, 0.3), alpha=False)
            return pix.tobytes("png")

    @staticmethod
    def search_pdf(pdf_path: str, query: str) -> list[dict]:
        if not query.strip():
            return []
        results = []
        with fitz.open(pdf_path) as doc:
            for idx, page in enumerate(doc):
                rect = page.rect
                hits = page.search_for(query)
                if hits:
                    boxes = [
                        {
                            "x": r.x0 / rect.width if rect.width else 0,
                            "y": r.y0 / rect.height if rect.height else 0,
                            "w": (r.x1 - r.x0) / rect.width if rect.width else 0,
                            "h": (r.y1 - r.y0) / rect.height if rect.height else 0,
                        }
                        for r in hits
                    ]
                    results.append({
                        "page": idx + 1,
                        "count": len(hits),
                        "boxes": boxes,
                    })
        return results

    @staticmethod
    def import_pdf_to_document(pdf_bytes: bytes, doc_obj, filename: str, use_ocr: bool = False) -> dict:
        warnings = [
            "PDF Import extracts text, tables, and images into an editable document. Complex multi-column or fixed-position PDF layouts may be reflowed."
        ]
        blocks = []
        tesseract_path = find_tesseract() if use_ocr else None
        if use_ocr and not tesseract_path:
            warnings.append("Tesseract OCR is not installed on this machine; scanned pages could not be OCR'd.")

        with fitz.open(stream=pdf_bytes, filetype="pdf") as pdf:
            for page_idx, page in enumerate(pdf):
                if page_idx > 0:
                    blocks.append({"type": "page_break"})

                # Extract tables if PyMuPDF find_tables is available
                table_bboxes = []
                try:
                    tabs = page.find_tables()
                    for tab in tabs.tables:
                        table_bboxes.append(fitz.Rect(tab.bbox))
                        extracted = tab.extract()
                        if extracted:
                            t_rows = []
                            for r_i, row in enumerate(extracted):
                                t_cells = []
                                for cell_txt in row:
                                    t_cells.append({
                                        "colspan": 1,
                                        "rowspan": 1,
                                        "shading": "#F3F4F6" if r_i == 0 else None,
                                        "blocks": [{
                                            "type": "paragraph",
                                            "id": f"p-{uuid.uuid4().hex[:8]}",
                                            "style": "Normal",
                                            "align": "left",
                                            "runs": [{"type": "text", "text": (cell_txt or "").strip(), "marks": {"bold": r_i == 0}}],
                                        }],
                                    })
                                t_rows.append({"is_header": r_i == 0, "cells": t_cells})
                            blocks.append({"type": "table", "id": f"tbl-{uuid.uuid4().hex[:8]}", "rows": t_rows})
                except Exception:
                    pass

                # Extract text blocks outside tables
                text_dict = page.get_text("dict")
                page_text_len = 0
                for b in text_dict.get("blocks", []):
                    if b.get("type") != 0:
                        continue
                    b_rect = fitz.Rect(b["bbox"])
                    if any(b_rect.intersects(tb) for tb in table_bboxes):
                        continue

                    para_runs = []
                    max_size = 11.0
                    for line in b.get("lines", []):
                        for sp in line.get("spans", []):
                            txt = sp.get("text", "")
                            if not txt:
                                continue
                            page_text_len += len(txt.strip())
                            sz = float(sp.get("size", 11.0))
                            if sz > max_size:
                                max_size = sz
                            flags = sp.get("flags", 0)
                            marks = {}
                            if flags & 16:
                                marks["bold"] = True
                            if flags & 2:
                                marks["italic"] = True
                            para_runs.append({"type": "text", "text": txt + " ", "marks": marks})

                    if para_runs:
                        style = "Normal"
                        if max_size >= 18:
                            style = "Heading1"
                        elif max_size >= 14:
                            style = "Heading2"
                        elif max_size >= 12.5:
                            style = "Heading3"
                        blocks.append({
                            "type": "paragraph",
                            "id": f"p-{uuid.uuid4().hex[:8]}",
                            "style": style,
                            "align": "left",
                            "runs": para_runs,
                        })

                # Optional Tesseract OCR if page has almost no text
                if page_text_len < 10 and use_ocr and tesseract_path:
                    pix = page.get_pixmap(matrix=fitz.Matrix(2.0, 2.0), alpha=False)
                    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp_img:
                        tmp_img.write(pix.tobytes("png"))
                        tmp_img_path = tmp_img.name
                    try:
                        proc = subprocess.run(
                            [tesseract_path, tmp_img_path, "stdout", "-l", "eng+vie"],
                            capture_output=True,
                            text=True,
                            timeout=30,
                        )
                        if proc.returncode != 0:
                            proc = subprocess.run(
                                [tesseract_path, tmp_img_path, "stdout", "-l", "eng"],
                                capture_output=True,
                                text=True,
                                timeout=30,
                            )
                        for line in (proc.stdout or "").splitlines():
                            if line.strip():
                                blocks.append({
                                    "type": "paragraph",
                                    "id": f"p-{uuid.uuid4().hex[:8]}",
                                    "style": "Normal",
                                    "align": "left",
                                    "runs": [{"type": "text", "text": line.strip(), "marks": {}}],
                                })
                    except Exception as exc:
                        warnings.append(f"OCR failed on page {page_idx + 1}: {exc}")
                    finally:
                        Path(tmp_img_path).unlink(missing_ok=True)

                # Extract embedded images
                for img_info in page.get_images(full=True):
                    xref = img_info[0]
                    try:
                        base_img = pdf.extract_image(xref)
                        img_bytes = base_img["image"]
                        ext = base_img.get("ext", "png")
                        w_px = base_img.get("width", 300)
                        h_px = base_img.get("height", 200)
                        asset = DocumentAsset(
                            document=doc_obj,
                            filename=f"pdf_p{page_idx+1}_{xref}.{ext}",
                            mime_type=f"image/{ext}",
                            width=w_px,
                            height=h_px,
                        )
                        asset.file.save(asset.filename, ContentFile(img_bytes), save=True)
                        blocks.append({
                            "type": "image",
                            "id": f"img-{uuid.uuid4().hex[:8]}",
                            "asset_id": str(asset.id),
                            "src": asset.file.url,
                            "width_px": min(520, w_px),
                            "height_px": min(400, h_px),
                            "align": "center",
                        })
                    except Exception:
                        continue

        if not blocks:
            blocks = [{"type": "paragraph", "id": "p-1", "style": "Normal", "align": "left", "runs": []}]

        page_setup = default_page_setup()
        doc_model = {
            "version": "1.0",
            "metadata": {"title": Path(filename).stem, "author": "Local User"},
            "sections": [{
                "id": "sec-1",
                "page_setup": page_setup,
                "headers": {"default": [], "first": [], "even": []},
                "footers": {"default": [], "first": [], "even": []},
                "blocks": blocks,
            }],
            "footnotes": [],
            "endnotes": [],
            "citations": [],
            "styles": default_styles_config(),
            "ooxml_preservation": {"has_original_archive": False, "unparsed_parts": []},
        }
        return {
            "document_model": doc_model,
            "editor_content": document_model_to_editor(doc_model),
            "page_setup": page_setup,
            "warnings": warnings,
        }

    @staticmethod
    def export_pdf(
        document_model: dict,
        output_pdf_path: str,
        original_archive_path: str | None = None,
        paper_size: str | None = None,
        page_range: str | None = None,
    ) -> dict:
        soffice = find_libreoffice()
        engine_used = "pymupdf-unicode-fallback"

        if soffice:
            with tempfile.TemporaryDirectory() as tmpdir:
                tmp_docx = Path(tmpdir) / "export.docx"
                DocxExporter.export_docx(document_model, str(tmp_docx), original_archive_path)
                proc = subprocess.run(
                    [soffice, "--headless", "--convert-to", "pdf", "--outdir", tmpdir, str(tmp_docx)],
                    capture_output=True,
                    text=True,
                    timeout=60,
                )
                generated_pdf = Path(tmpdir) / "export.pdf"
                if proc.returncode == 0 and generated_pdf.exists():
                    Path(output_pdf_path).parent.mkdir(parents=True, exist_ok=True)
                    Path(output_pdf_path).write_bytes(generated_pdf.read_bytes())
                    engine_used = "libreoffice-headless"

        if engine_used != "libreoffice-headless":
            # High-quality Unicode fallback using ReportLab + Windows TTF font (supports Vietnamese diacritics)
            from reportlab.lib import colors
            from reportlab.lib.pagesizes import A4, LEGAL, LETTER, landscape
            from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
            from reportlab.lib.units import mm
            from reportlab.pdfbase import pdfmetrics
            from reportlab.pdfbase.ttfonts import TTFont
            from reportlab.platypus import Image as RLImage, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

            font_name = "Helvetica"
            font_path = _find_unicode_font_path()
            if font_path:
                try:
                    pdfmetrics.registerFont(TTFont("LocalUnicode", font_path))
                    font_name = "LocalUnicode"
                except Exception:
                    pass

            sections = document_model.get("sections") or [{"page_setup": {}, "blocks": []}]
            ps = (sections[0].get("page_setup") or {}) if sections else {}
            chosen_paper = paper_size or ps.get("paper_size", "A4")
            size_map = {"A4": A4, "Letter": LETTER, "Legal": LEGAL}
            pg_size = size_map.get(chosen_paper, A4)
            if ps.get("orientation") == "landscape":
                pg_size = landscape(pg_size)

            margins = ps.get("margins_mm") or {}
            Path(output_pdf_path).parent.mkdir(parents=True, exist_ok=True)
            doc_rl = SimpleDocTemplate(
                output_pdf_path,
                pagesize=pg_size,
                leftMargin=float(margins.get("left", 25.4)) * mm,
                rightMargin=float(margins.get("right", 25.4)) * mm,
                topMargin=float(margins.get("top", 25.4)) * mm,
                bottomMargin=float(margins.get("bottom", 25.4)) * mm,
            )

            base_styles = getSampleStyleSheet()
            normal_style = ParagraphStyle(
                "OfflineNormal",
                parent=base_styles["Normal"],
                fontName=font_name,
                fontSize=11,
                leading=15,
                spaceAfter=6,
            )
            h1_style = ParagraphStyle("OfflineH1", parent=normal_style, fontSize=18, leading=22, textColor=colors.HexColor("#1F4E79"), spaceBefore=10, spaceAfter=6)
            h2_style = ParagraphStyle("OfflineH2", parent=normal_style, fontSize=14, leading=18, textColor=colors.HexColor("#2E75B6"), spaceBefore=8, spaceAfter=4)
            h3_style = ParagraphStyle("OfflineH3", parent=normal_style, fontSize=12, leading=16, textColor=colors.HexColor("#1F4E79"), spaceBefore=6, spaceAfter=4)

            story = []
            for s_idx, sec in enumerate(sections):
                if s_idx > 0:
                    story.append(PageBreak())
                for blk in sec.get("blocks") or []:
                    btype = blk.get("type")
                    if btype == "paragraph":
                        txt = "".join(
                            (r.get("text", "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))
                            for r in blk.get("runs", [])
                        )
                        if not txt.strip():
                            story.append(Spacer(1, 6))
                            continue
                        st = blk.get("style", "Normal")
                        pstyle = normal_style
                        if st in ("Heading1", "Title"):
                            pstyle = h1_style
                        elif st == "Heading2":
                            pstyle = h2_style
                        elif st.startswith("Heading"):
                            pstyle = h3_style
                        story.append(Paragraph(txt, pstyle))
                    elif btype == "table":
                        t_data = []
                        for row in blk.get("rows") or []:
                            r_cells = []
                            for cell in row.get("cells") or []:
                                c_txt = " ".join(
                                    "".join(r.get("text", "") for r in cb.get("runs", []))
                                    for cb in cell.get("blocks", [])
                                )
                                r_cells.append(Paragraph(c_txt.replace("&", "&amp;").replace("<", "&lt;"), normal_style))
                            if r_cells:
                                t_data.append(r_cells)
                        if t_data:
                            tbl = Table(t_data)
                            tbl.setStyle(TableStyle([
                                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F3F4F6")),
                            ]))
                            story.append(tbl)
                            story.append(Spacer(1, 8))
                    elif btype == "image":
                        src = blk.get("src", "")
                        img_path = None
                        if "/media/" in src:
                            rel = src.split("/media/", 1)[1]
                            cand = Path(settings.MEDIA_ROOT) / rel
                            if cand.exists():
                                img_path = cand
                        if img_path:
                            try:
                                w_pt = min(440, float(blk.get("width_px") or 300) * 0.75)
                                with Image.open(img_path) as im:
                                    iw, ih = im.size
                                h_pt = w_pt * (ih / iw) if iw else 200
                                story.append(RLImage(str(img_path), width=w_pt, height=h_pt))
                                story.append(Spacer(1, 6))
                            except Exception:
                                pass
                    elif btype == "page_break":
                        story.append(PageBreak())
                    elif btype == "equation":
                        story.append(Paragraph(f"<i>{blk.get('latex', '')}</i>", normal_style))

            if not story:
                story.append(Paragraph(" ", normal_style))
            doc_rl.build(story)

        # Optional page range filter (e.g. "1-2" or "1,3")
        if page_range and page_range.strip():
            try:
                selected = []
                for part in page_range.split(","):
                    part = part.strip()
                    if "-" in part:
                        a, b = part.split("-", 1)
                        selected.extend(range(int(a) - 1, int(b)))
                    elif part.isdigit():
                        selected.append(int(part) - 1)
                if selected:
                    with fitz.open(output_pdf_path) as src_pdf:
                        out_pdf = fitz.open()
                        for idx in selected:
                            if 0 <= idx < len(src_pdf):
                                out_pdf.insert_pdf(src_pdf, from_page=idx, to_page=idx)
                        if len(out_pdf) > 0:
                            out_pdf.save(output_pdf_path + ".tmp.pdf")
                            out_pdf.close()
                            Path(output_pdf_path + ".tmp.pdf").replace(output_pdf_path)
            except Exception:
                pass

        info = PdfEngineService.get_pdf_info(output_pdf_path)
        return {"engine": engine_used, "page_count": info["page_count"]}
