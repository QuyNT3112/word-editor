import io
import uuid
import zipfile
from pathlib import Path
from django.core.files.base import ContentFile
from docx import Document as PythonDocxDocument
from docx.oxml.ns import qn
from lxml import etree
from PIL import Image
from striprtf.striprtf import rtf_to_text

from apps.documents.models import DocumentAsset, DocumentComment, default_page_setup, default_styles_config
from .converter import document_model_to_editor
from .ooxml_layer import OoxmlCompatibilityLayer

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
WP_NS = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"


def _emu_to_px(emu: int | None) -> int | None:
    if not emu:
        return None
    return max(24, int(round(emu / 9525)))


def _emu_to_mm(emu: int | None, default_mm: float) -> float:
    if not emu:
        return default_mm
    return round(emu / 36000.0, 1)


def _extract_footnotes(docx_bytes: bytes) -> dict[str, dict]:
    footnotes = {}
    try:
        with zipfile.ZipFile(io.BytesIO(docx_bytes), "r") as zf:
            if "word/footnotes.xml" in zf.namelist():
                root = etree.fromstring(zf.read("word/footnotes.xml"))
                for fn in root.findall(f"{{{W_NS}}}footnote"):
                    fn_id = fn.get(f"{{{W_NS}}}id")
                    if fn_id in (None, "-1", "0"):
                        continue
                    texts = [t.text for t in fn.findall(f".//{{{W_NS}}}t") if t.text]
                    footnotes[fn_id] = {
                        "id": f"fn-{fn_id}",
                        "number": int(fn_id) if fn_id.isdigit() else len(footnotes) + 1,
                        "text": "".join(texts).strip(),
                    }
    except Exception:
        pass
    return footnotes


def _extract_comments(docx_bytes: bytes) -> list[dict]:
    comments = []
    try:
        with zipfile.ZipFile(io.BytesIO(docx_bytes), "r") as zf:
            if "word/comments.xml" in zf.namelist():
                root = etree.fromstring(zf.read("word/comments.xml"))
                for cm in root.findall(f"{{{W_NS}}}comment"):
                    cid = cm.get(f"{{{W_NS}}}id") or uuid.uuid4().hex[:8]
                    author = cm.get(f"{{{W_NS}}}author") or "DOCX Author"
                    texts = [t.text for t in cm.findall(f".//{{{W_NS}}}t") if t.text]
                    comments.append({
                        "anchor_id": f"cm-{cid}",
                        "author": author,
                        "content": "".join(texts).strip(),
                    })
    except Exception:
        pass
    return comments


def _parse_run_element(r_elem, part, doc_obj, extracted_assets: dict, footnotes_map: dict, revision: dict | None = None) -> tuple[list[dict], list[dict]]:
    """Returns (runs, inline_image_blocks)."""
    runs = []
    images = []

    rPr = r_elem.find(f"{{{W_NS}}}rPr")
    marks = {}
    if revision:
        marks["revision"] = revision

    if rPr is not None:
        if rPr.find(f"{{{W_NS}}}b") is not None:
            b_val = rPr.find(f"{{{W_NS}}}b").get(f"{{{W_NS}}}val")
            if b_val not in ("0", "false"):
                marks["bold"] = True
        if rPr.find(f"{{{W_NS}}}i") is not None:
            i_val = rPr.find(f"{{{W_NS}}}i").get(f"{{{W_NS}}}val")
            if i_val not in ("0", "false"):
                marks["italic"] = True
        if rPr.find(f"{{{W_NS}}}u") is not None:
            u_val = rPr.find(f"{{{W_NS}}}u").get(f"{{{W_NS}}}val")
            if u_val != "none":
                marks["underline"] = True
        if rPr.find(f"{{{W_NS}}}strike") is not None:
            marks["strike"] = True
        vert = rPr.find(f"{{{W_NS}}}vertAlign")
        if vert is not None:
            v_val = vert.get(f"{{{W_NS}}}val")
            if v_val == "subscript":
                marks["subscript"] = True
            elif v_val == "superscript":
                marks["superscript"] = True
        rFonts = rPr.find(f"{{{W_NS}}}rFonts")
        if rFonts is not None:
            ff = rFonts.get(f"{{{W_NS}}}ascii") or rFonts.get(f"{{{W_NS}}}hAnsi")
            if ff:
                marks["font_family"] = ff
        sz = rPr.find(f"{{{W_NS}}}sz")
        if sz is not None and sz.get(f"{{{W_NS}}}val"):
            try:
                pt = int(sz.get(f"{{{W_NS}}}val")) / 2.0
                marks["font_size"] = f"{int(pt) if pt.is_integer() else pt}pt"
            except ValueError:
                pass
        color = rPr.find(f"{{{W_NS}}}color")
        if color is not None:
            cval = color.get(f"{{{W_NS}}}val")
            if cval and cval != "auto":
                marks["color"] = f"#{cval}"
        hl = rPr.find(f"{{{W_NS}}}highlight")
        if hl is not None and hl.get(f"{{{W_NS}}}val"):
            hl_map = {
                "yellow": "#FEF08A",
                "green": "#BBF7D0",
                "cyan": "#A5F3FC",
                "magenta": "#F5D0FE",
                "red": "#FECACA",
                "blue": "#BFDBFE",
            }
            marks["highlight"] = hl_map.get(hl.get(f"{{{W_NS}}}val"), "#FEF08A")

    # Check drawings/images inside run
    for blip in r_elem.findall(f".//{{{A_NS}}}blip"):
        rId = blip.get(f"{{{R_NS}}}embed")
        if rId and part and rId in part.rels:
            rel = part.rels[rId]
            if hasattr(rel, "target_part"):
                img_bytes = rel.target_part.blob
                ext = Path(rel.target_ref).suffix or ".png"
                asset_key = f"{rId}_{len(img_bytes)}"
                if asset_key not in extracted_assets:
                    w_px, h_px = None, None
                    try:
                        with Image.open(io.BytesIO(img_bytes)) as im:
                            w_px, h_px = im.size
                    except Exception:
                        pass
                    asset = DocumentAsset(
                        document=doc_obj,
                        filename=f"image_{uuid.uuid4().hex[:8]}{ext}",
                        mime_type=getattr(rel.target_part, "content_type", "image/png"),
                        width=w_px,
                        height=h_px,
                    )
                    asset.file.save(asset.filename, ContentFile(img_bytes), save=True)
                    extracted_assets[asset_key] = asset
                asset = extracted_assets[asset_key]
                extent = r_elem.find(f".//{{{WP_NS}}}extent")
                cx = _emu_to_px(int(extent.get("cx"))) if extent is not None and extent.get("cx") else asset.width
                cy = _emu_to_px(int(extent.get("cy"))) if extent is not None and extent.get("cy") else asset.height
                images.append({
                    "type": "image",
                    "id": f"img-{uuid.uuid4().hex[:8]}",
                    "asset_id": str(asset.id),
                    "src": asset.file.url,
                    "width_px": cx or 320,
                    "height_px": cy or 240,
                    "align": "center",
                })

    # Check footnote references
    for fn_ref in r_elem.findall(f"{{{W_NS}}}footnoteReference"):
        fn_id = fn_ref.get(f"{{{W_NS}}}id")
        if fn_id in footnotes_map:
            fn = footnotes_map[fn_id]
            runs.append({
                "type": "footnote_ref",
                "id": fn["id"],
                "number": fn["number"],
                "text": fn["text"],
                "marks": {},
            })

    # Text and delText
    for child in r_elem:
        tag = etree.QName(child).localname
        if tag in ("t", "delText") and child.text:
            runs.append({"type": "text", "text": child.text, "marks": dict(marks)})
        elif tag == "tab":
            runs.append({"type": "text", "text": "\t", "marks": dict(marks)})
        elif tag == "br":
            btype = child.get(f"{{{W_NS}}}type")
            if btype == "page":
                images.append({"type": "page_break"})
            else:
                runs.append({"type": "break", "text": "\n", "marks": {}})

    return runs, images


def _parse_paragraph_element(p_elem, part, doc_obj, extracted_assets: dict, footnotes_map: dict) -> list[dict]:
    pPr = p_elem.find(f"{{{W_NS}}}pPr")
    style = "Normal"
    align = "left"
    list_info = None
    space_before = 0
    space_after = 6
    indent_left = 0
    keep_with_next = False
    page_break_before = False
    shading = None

    if pPr is not None:
        pStyle = pPr.find(f"{{{W_NS}}}pStyle")
        if pStyle is not None:
            sval = pStyle.get(f"{{{W_NS}}}val") or "Normal"
            style_map = {
                "Heading1": "Heading1", "Heading 1": "Heading1",
                "Heading2": "Heading2", "Heading 2": "Heading2",
                "Heading3": "Heading3", "Heading 3": "Heading3",
                "Heading4": "Heading4", "Heading 4": "Heading4",
                "Heading5": "Heading5", "Heading 5": "Heading5",
                "Heading6": "Heading6", "Heading 6": "Heading6",
                "Title": "Title",
                "Subtitle": "Subtitle",
                "Quote": "Quote",
                "IntenseQuote": "IntenseQuote",
                "Caption": "Caption",
            }
            style = style_map.get(sval, sval if sval.startswith("Heading") else "Normal")

        jc = pPr.find(f"{{{W_NS}}}jc")
        if jc is not None:
            jval = jc.get(f"{{{W_NS}}}val")
            align_map = {"left": "left", "center": "center", "right": "right", "both": "justify", "justify": "justify"}
            align = align_map.get(jval, "left")

        numPr = pPr.find(f"{{{W_NS}}}numPr")
        if numPr is not None:
            ilvl = numPr.find(f"{{{W_NS}}}ilvl")
            numId = numPr.find(f"{{{W_NS}}}numId")
            lvl = int(ilvl.get(f"{{{W_NS}}}val", "0")) if ilvl is not None else 0
            nid = numId.get(f"{{{W_NS}}}val", "1") if numId is not None else "1"
            list_info = {"type": "ordered" if nid == "2" else "bullet", "level": lvl}

        spacing = pPr.find(f"{{{W_NS}}}spacing")
        if spacing is not None:
            if spacing.get(f"{{{W_NS}}}before"):
                try:
                    space_before = round(int(spacing.get(f"{{{W_NS}}}before")) / 20.0, 1)
                except ValueError:
                    pass
            if spacing.get(f"{{{W_NS}}}after"):
                try:
                    space_after = round(int(spacing.get(f"{{{W_NS}}}after")) / 20.0, 1)
                except ValueError:
                    pass

        ind = pPr.find(f"{{{W_NS}}}ind")
        if ind is not None and ind.get(f"{{{W_NS}}}left"):
            try:
                indent_left = round(int(ind.get(f"{{{W_NS}}}left")) / 20.0, 1)
            except ValueError:
                pass

        if pPr.find(f"{{{W_NS}}}keepNext") is not None:
            keep_with_next = True
        if pPr.find(f"{{{W_NS}}}pageBreakBefore") is not None:
            page_break_before = True
        shd = pPr.find(f"{{{W_NS}}}shd")
        if shd is not None and shd.get(f"{{{W_NS}}}fill") not in (None, "auto", "clear"):
            shading = f"#{shd.get(f'{{{W_NS}}}fill')}"

    runs = []
    extra_blocks = []

    for child in p_elem:
        tag = etree.QName(child).localname
        if tag == "r":
            r_runs, r_imgs = _parse_run_element(child, part, doc_obj, extracted_assets, footnotes_map)
            runs.extend(r_runs)
            extra_blocks.extend(r_imgs)
        elif tag == "hyperlink":
            rId = child.get(f"{{{R_NS}}}id")
            href = ""
            if rId and part and rId in part.rels:
                href = part.rels[rId].target_ref
            for sub_r in child.findall(f"{{{W_NS}}}r"):
                r_runs, _ = _parse_run_element(sub_r, part, doc_obj, extracted_assets, footnotes_map)
                for rr in r_runs:
                    rr.setdefault("marks", {})["hyperlink"] = href
                runs.extend(r_runs)
        elif tag == "ins":
            author = child.get(f"{{{W_NS}}}author") or "DOCX Author"
            date = child.get(f"{{{W_NS}}}date") or ""
            for sub_r in child.findall(f"{{{W_NS}}}r"):
                r_runs, _ = _parse_run_element(
                    sub_r, part, doc_obj, extracted_assets, footnotes_map,
                    revision={"type": "insert", "author": author, "date": date},
                )
                runs.extend(r_runs)
        elif tag == "del":
            author = child.get(f"{{{W_NS}}}author") or "DOCX Author"
            date = child.get(f"{{{W_NS}}}date") or ""
            for sub_r in child.findall(f"{{{W_NS}}}r"):
                r_runs, _ = _parse_run_element(
                    sub_r, part, doc_obj, extracted_assets, footnotes_map,
                    revision={"type": "delete", "author": author, "date": date},
                )
                runs.extend(r_runs)

    blocks = []
    if page_break_before:
        blocks.append({"type": "page_break"})

    p_block = {
        "type": "paragraph",
        "id": f"p-{uuid.uuid4().hex[:8]}",
        "style": style,
        "align": align,
        "line_spacing": 1.15,
        "indent_left_pt": indent_left,
        "space_before_pt": space_before,
        "space_after_pt": space_after,
        "shading": shading,
        "keep_with_next": keep_with_next,
        "page_break_before": page_break_before,
        "list": list_info,
        "runs": runs,
    }
    blocks.append(p_block)
    blocks.extend(extra_blocks)
    return blocks


def _parse_table_element(tbl_elem, part, doc_obj, extracted_assets: dict, footnotes_map: dict) -> dict:
    rows = []
    tr_elems = tbl_elem.findall(f"{{{W_NS}}}tr")
    # Track vertical merges (vMerge) to compute rowspan
    vmerge_owners: dict[int, dict] = {}

    for r_idx, tr in enumerate(tr_elems):
        trPr = tr.find(f"{{{W_NS}}}trPr")
        is_header = trPr is not None and trPr.find(f"{{{W_NS}}}tblHeader") is not None
        cells = []
        col_cursor = 0

        for tc in tr.findall(f"{{{W_NS}}}tc"):
            tcPr = tc.find(f"{{{W_NS}}}tcPr")
            colspan = 1
            shading = None
            vmerge_val = None

            if tcPr is not None:
                gridSpan = tcPr.find(f"{{{W_NS}}}gridSpan")
                if gridSpan is not None and gridSpan.get(f"{{{W_NS}}}val"):
                    try:
                        colspan = int(gridSpan.get(f"{{{W_NS}}}val"))
                    except ValueError:
                        colspan = 1
                shd = tcPr.find(f"{{{W_NS}}}shd")
                if shd is not None and shd.get(f"{{{W_NS}}}fill") not in (None, "auto", "clear"):
                    shading = f"#{shd.get(f'{{{W_NS}}}fill')}"
                vMerge = tcPr.find(f"{{{W_NS}}}vMerge")
                if vMerge is not None:
                    vmerge_val = vMerge.get(f"{{{W_NS}}}val") or "continue"

            if vmerge_val == "continue" and col_cursor in vmerge_owners:
                vmerge_owners[col_cursor]["rowspan"] += 1
                col_cursor += colspan
                continue

            cell_blocks = []
            for p_elem in tc.findall(f"{{{W_NS}}}p"):
                cell_blocks.extend(_parse_paragraph_element(p_elem, part, doc_obj, extracted_assets, footnotes_map))

            cell_dict = {
                "colspan": colspan,
                "rowspan": 1,
                "shading": shading,
                "blocks": cell_blocks,
            }
            if vmerge_val == "restart":
                vmerge_owners[col_cursor] = cell_dict
            else:
                vmerge_owners.pop(col_cursor, None)

            cells.append(cell_dict)
            col_cursor += colspan

        rows.append({"is_header": is_header, "cells": cells})

    return {"type": "table", "id": f"tbl-{uuid.uuid4().hex[:8]}", "rows": rows}


class DocxImporter:
    @staticmethod
    def import_docx(docx_bytes: bytes, doc_obj, filename: str = "imported.docx") -> dict:
        archive_path, unparsed_parts = OoxmlCompatibilityLayer.store_original_archive(
            str(doc_obj.id), docx_bytes
        )
        doc_obj.ooxml_archive_path = archive_path

        py_doc = PythonDocxDocument(io.BytesIO(docx_bytes))
        footnotes_map = _extract_footnotes(docx_bytes)
        comments_list = _extract_comments(docx_bytes)

        for cm in comments_list:
            DocumentComment.objects.create(
                document=doc_obj,
                author=cm["author"],
                content=cm["content"],
                anchor_id=cm["anchor_id"],
            )

        extracted_assets = {}
        sections_data = []

        # Extract page setup from sections
        first_page_setup = default_page_setup()
        for idx, sec in enumerate(py_doc.sections):
            w_mm = _emu_to_mm(sec.page_width, 210)
            h_mm = _emu_to_mm(sec.page_height, 297)
            orient = "landscape" if w_mm > h_mm else "portrait"
            paper_size = "A4"
            if abs(min(w_mm, h_mm) - 215.9) < 3 and abs(max(w_mm, h_mm) - 279.4) < 3:
                paper_size = "Letter"
            elif abs(min(w_mm, h_mm) - 215.9) < 3 and abs(max(w_mm, h_mm) - 355.6) < 3:
                paper_size = "Legal"

            sec_setup = {
                **default_page_setup(),
                "paper_size": paper_size,
                "width_mm": w_mm,
                "height_mm": h_mm,
                "orientation": orient,
                "margins_mm": {
                    "top": _emu_to_mm(sec.top_margin, 25.4),
                    "bottom": _emu_to_mm(sec.bottom_margin, 25.4),
                    "left": _emu_to_mm(sec.left_margin, 25.4),
                    "right": _emu_to_mm(sec.right_margin, 25.4),
                },
                "header_distance_mm": _emu_to_mm(sec.header_distance, 12.7),
                "footer_distance_mm": _emu_to_mm(sec.footer_distance, 12.7),
                "different_first_page": bool(sec.different_first_page_header_footer),
            }
            if idx == 0:
                first_page_setup = sec_setup

            hdr_texts = [p.text for p in sec.header.paragraphs if p.text.strip()] if sec.header else []
            ftr_texts = [p.text for p in sec.footer.paragraphs if p.text.strip()] if sec.footer else []

            sections_data.append({
                "id": f"sec-{idx + 1}",
                "page_setup": sec_setup,
                "headers": {"default": hdr_texts, "first": [], "even": []},
                "footers": {"default": ftr_texts, "first": [], "even": []},
                "blocks": [],
            })

        if not sections_data:
            sections_data.append({
                "id": "sec-1",
                "page_setup": first_page_setup,
                "headers": {"default": [], "first": [], "even": []},
                "footers": {"default": [], "first": [], "even": []},
                "blocks": [],
            })

        # Walk body children in exact document order
        body = py_doc.element.body
        part = py_doc.part
        current_sec_idx = 0

        for child in body:
            tag = etree.QName(child).localname
            if tag == "p":
                pPr = child.find(f"{{{W_NS}}}pPr")
                blocks = _parse_paragraph_element(child, part, doc_obj, extracted_assets, footnotes_map)
                sections_data[current_sec_idx]["blocks"].extend(blocks)
                if pPr is not None and pPr.find(f"{{{W_NS}}}sectPr") is not None:
                    if current_sec_idx + 1 < len(sections_data):
                        current_sec_idx += 1
            elif tag == "tbl":
                tbl_block = _parse_table_element(child, part, doc_obj, extracted_assets, footnotes_map)
                sections_data[current_sec_idx]["blocks"].append(tbl_block)

        doc_model = {
            "version": "1.0",
            "metadata": {
                "title": Path(filename).stem,
                "author": py_doc.core_properties.author or "Local User",
                "subject": py_doc.core_properties.subject or "",
            },
            "sections": sections_data,
            "footnotes": list(footnotes_map.values()),
            "endnotes": [],
            "citations": [],
            "styles": default_styles_config(),
            "ooxml_preservation": {
                "has_original_archive": True,
                "unparsed_parts": unparsed_parts,
            },
        }

        editor_content = document_model_to_editor(doc_model)
        return {
            "document_model": doc_model,
            "editor_content": editor_content,
            "page_setup": first_page_setup,
        }

    @staticmethod
    def import_plain_or_structured(raw_bytes: bytes, ext: str, filename: str) -> dict:
        text = ""
        if ext == ".txt":
            text = raw_bytes.decode("utf-8", errors="replace")
        elif ext == ".rtf":
            text = rtf_to_text(raw_bytes.decode("latin-1", errors="replace"))
        elif ext in (".html", ".htm"):
            html_str = raw_bytes.decode("utf-8", errors="replace")
            try:
                root = etree.HTML(html_str)
                text = "\n".join(root.itertext()) if root is not None else html_str
            except Exception:
                text = html_str
        elif ext == ".odt":
            try:
                with zipfile.ZipFile(io.BytesIO(raw_bytes), "r") as zf:
                    if "content.xml" in zf.namelist():
                        root = etree.fromstring(zf.read("content.xml"))
                        paras = []
                        for p in root.iter("{urn:oasis:names:tc:opendocument:xmlns:text:1.0}p"):
                            paras.append("".join(p.itertext()))
                        text = "\n".join(paras)
            except Exception:
                text = ""

        lines = text.splitlines() or [""]
        blocks = [
            {
                "type": "paragraph",
                "id": f"p-{uuid.uuid4().hex[:8]}",
                "style": "Normal",
                "align": "left",
                "runs": [{"type": "text", "text": line, "marks": {}}] if line else [],
            }
            for line in lines
        ]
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
        }
