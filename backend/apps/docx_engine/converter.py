import uuid
from copy import deepcopy


def _extract_runs_from_inline(nodes: list) -> list:
    runs = []
    for node in nodes or []:
        ntype = node.get("type")
        if ntype == "text":
            marks_dict = {}
            for mark in node.get("marks", []):
                mtype = mark.get("type")
                attrs = mark.get("attrs") or {}
                if mtype == "bold":
                    marks_dict["bold"] = True
                elif mtype == "italic":
                    marks_dict["italic"] = True
                elif mtype == "underline":
                    marks_dict["underline"] = True
                elif mtype == "strike":
                    marks_dict["strike"] = True
                elif mtype == "subscript":
                    marks_dict["subscript"] = True
                elif mtype == "superscript":
                    marks_dict["superscript"] = True
                elif mtype == "textStyle":
                    if attrs.get("fontFamily"):
                        marks_dict["font_family"] = attrs["fontFamily"]
                    if attrs.get("fontSize"):
                        marks_dict["font_size"] = attrs["fontSize"]
                    if attrs.get("color"):
                        marks_dict["color"] = attrs["color"]
                    if attrs.get("letterSpacing"):
                        marks_dict["letter_spacing"] = attrs["letterSpacing"]
                elif mtype == "highlight":
                    marks_dict["highlight"] = attrs.get("color", "#ffff00")
                elif mtype == "link":
                    marks_dict["hyperlink"] = attrs.get("href", "")
                elif mtype == "commentMark":
                    marks_dict["comment_id"] = attrs.get("commentId")
                elif mtype == "trackInsert":
                    marks_dict["revision"] = {"type": "insert", "author": attrs.get("author", "Local User"), "date": attrs.get("date", "")}
                elif mtype == "trackDelete":
                    marks_dict["revision"] = {"type": "delete", "author": attrs.get("author", "Local User"), "date": attrs.get("date", "")}
            runs.append({"type": "text", "text": node.get("text", ""), "marks": marks_dict})
        elif ntype == "hardBreak":
            runs.append({"type": "break", "text": "\n", "marks": {}})
        elif ntype == "footnoteRef":
            attrs = node.get("attrs") or {}
            runs.append({
                "type": "footnote_ref",
                "id": attrs.get("id", ""),
                "number": attrs.get("number", 1),
                "text": attrs.get("text", ""),
                "marks": {},
            })
    return runs


def _inline_from_runs(runs: list) -> list:
    inline = []
    for run in runs or []:
        rtype = run.get("type", "text")
        if rtype == "break":
            inline.append({"type": "hardBreak"})
            continue
        if rtype == "footnote_ref":
            inline.append({
                "type": "footnoteRef",
                "attrs": {
                    "id": run.get("id", ""),
                    "number": run.get("number", 1),
                    "text": run.get("text", ""),
                },
            })
            continue

        text = run.get("text", "")
        if not text:
            continue
        marks_dict = run.get("marks") or {}
        marks = []
        if marks_dict.get("bold"):
            marks.append({"type": "bold"})
        if marks_dict.get("italic"):
            marks.append({"type": "italic"})
        if marks_dict.get("underline"):
            marks.append({"type": "underline"})
        if marks_dict.get("strike"):
            marks.append({"type": "strike"})
        if marks_dict.get("subscript"):
            marks.append({"type": "subscript"})
        if marks_dict.get("superscript"):
            marks.append({"type": "superscript"})

        text_style_attrs = {}
        if marks_dict.get("font_family"):
            text_style_attrs["fontFamily"] = marks_dict["font_family"]
        if marks_dict.get("font_size"):
            text_style_attrs["fontSize"] = marks_dict["font_size"]
        if marks_dict.get("color"):
            text_style_attrs["color"] = marks_dict["color"]
        if marks_dict.get("letter_spacing"):
            text_style_attrs["letterSpacing"] = marks_dict["letter_spacing"]
        if text_style_attrs:
            marks.append({"type": "textStyle", "attrs": text_style_attrs})

        if marks_dict.get("highlight"):
            marks.append({"type": "highlight", "attrs": {"color": marks_dict["highlight"]}})
        if marks_dict.get("hyperlink"):
            marks.append({"type": "link", "attrs": {"href": marks_dict["hyperlink"], "target": "_blank"}})
        if marks_dict.get("comment_id"):
            marks.append({"type": "commentMark", "attrs": {"commentId": marks_dict["comment_id"]}})
        rev = marks_dict.get("revision")
        if rev:
            if rev.get("type") == "insert":
                marks.append({"type": "trackInsert", "attrs": {"author": rev.get("author", "Local User"), "date": rev.get("date", "")}})
            elif rev.get("type") == "delete":
                marks.append({"type": "trackDelete", "attrs": {"author": rev.get("author", "Local User"), "date": rev.get("date", "")}})

        node = {"type": "text", "text": text}
        if marks:
            node["marks"] = marks
        inline.append(node)
    return inline


def _block_from_editor_node(node: dict, list_type: str | None = None, list_level: int = 0) -> list[dict]:
    ntype = node.get("type")
    attrs = node.get("attrs") or {}
    blocks = []

    if ntype in ("paragraph", "heading", "blockquote"):
        style = attrs.get("style") or "Normal"
        if ntype == "heading":
            level = attrs.get("level", 1)
            style = f"Heading{level}"
        elif ntype == "blockquote":
            # blockquote wraps paragraphs
            inner = node.get("content") or []
            for child in inner:
                sub_blocks = _block_from_editor_node(child)
                for sb in sub_blocks:
                    if sb.get("style") == "Normal":
                        sb["style"] = "Quote"
                    blocks.append(sb)
            return blocks

        blocks.append({
            "type": "paragraph",
            "id": attrs.get("id") or f"p-{uuid.uuid4().hex[:8]}",
            "style": style,
            "align": attrs.get("textAlign") or "left",
            "line_spacing": attrs.get("lineHeight") or 1.15,
            "indent_left_pt": attrs.get("indentLeft") or 0,
            "space_before_pt": attrs.get("spaceBefore") or 0,
            "space_after_pt": attrs.get("spaceAfter") or 6,
            "shading": attrs.get("backgroundColor"),
            "border": attrs.get("border"),
            "keep_with_next": bool(attrs.get("keepWithNext", False)),
            "page_break_before": bool(attrs.get("pageBreakBefore", False)),
            "list": {"type": list_type, "level": list_level} if list_type else None,
            "runs": _extract_runs_from_inline(node.get("content") or []),
        })
    elif ntype in ("bulletList", "orderedList"):
        ltype = "bullet" if ntype == "bulletList" else "ordered"
        for li in node.get("content") or []:
            for child in li.get("content") or []:
                if child.get("type") in ("bulletList", "orderedList"):
                    blocks.extend(_block_from_editor_node(child, ltype, list_level + 1))
                else:
                    blocks.extend(_block_from_editor_node(child, ltype, list_level))
    elif ntype == "table":
        rows = []
        for row_idx, rnode in enumerate(node.get("content") or []):
            cells = []
            is_header_row = False
            for cnode in rnode.get("content") or []:
                ctype = cnode.get("type")
                if ctype == "tableHeader":
                    is_header_row = True
                cattrs = cnode.get("attrs") or {}
                cell_blocks = []
                for cb in cnode.get("content") or []:
                    cell_blocks.extend(_block_from_editor_node(cb))
                cells.append({
                    "colspan": cattrs.get("colspan", 1),
                    "rowspan": cattrs.get("rowspan", 1),
                    "shading": cattrs.get("backgroundColor"),
                    "align": cattrs.get("verticalAlign", "top"),
                    "colwidth": cattrs.get("colwidth"),
                    "blocks": cell_blocks,
                })
            rows.append({"is_header": is_header_row or (row_idx == 0 and any(c.get("type") == "tableHeader" for c in (rnode.get("content") or []))), "cells": cells})
        blocks.append({
            "type": "table",
            "id": f"tbl-{uuid.uuid4().hex[:8]}",
            "rows": rows,
        })
    elif ntype == "image":
        blocks.append({
            "type": "image",
            "id": attrs.get("id") or f"img-{uuid.uuid4().hex[:8]}",
            "src": attrs.get("src", ""),
            "alt": attrs.get("alt", ""),
            "width_px": attrs.get("width"),
            "height_px": attrs.get("height"),
            "align": attrs.get("align", "center"),
            "rotation_deg": attrs.get("rotation", 0),
            "caption": attrs.get("caption", ""),
        })
    elif ntype == "pageBreak":
        blocks.append({"type": "page_break"})
    elif ntype == "sectionBreak":
        blocks.append({"type": "section_break", "break_type": attrs.get("breakType", "nextPage")})
    elif ntype == "tocBlock":
        blocks.append({"type": "toc", "title": attrs.get("title", "Table of Contents"), "max_level": attrs.get("maxLevel", 3)})
    elif ntype == "equationBlock":
        blocks.append({"type": "equation", "latex": attrs.get("latex", "")})
    elif ntype == "horizontalRule":
        blocks.append({"type": "horizontal_rule"})
    elif ntype == "codeBlock":
        text = "".join(c.get("text", "") for c in (node.get("content") or []))
        blocks.append({
            "type": "paragraph",
            "id": f"p-{uuid.uuid4().hex[:8]}",
            "style": "Normal",
            "align": "left",
            "runs": [{"type": "text", "text": text, "marks": {"font_family": "Consolas", "font_size": "10pt"}}],
        })
    return blocks


def editor_to_document_model(
    editor_content: dict,
    page_setup: dict,
    styles_config: dict,
    metadata: dict | None = None,
    existing_doc_model: dict | None = None,
) -> dict:
    doc_model = deepcopy(existing_doc_model) if existing_doc_model else {
        "version": "1.0",
        "metadata": metadata or {"title": "Untitled Document", "author": "Local User"},
        "sections": [],
        "footnotes": [],
        "endnotes": [],
        "citations": [],
        "styles": styles_config or {},
        "ooxml_preservation": {"has_original_archive": False, "unparsed_parts": []},
    }

    if metadata:
        doc_model["metadata"] = {**doc_model.get("metadata", {}), **metadata}
    if styles_config:
        doc_model["styles"] = styles_config

    all_blocks = []
    for node in (editor_content or {}).get("content", []):
        all_blocks.extend(_block_from_editor_node(node))

    # Split into sections on section_break blocks
    sections = []
    current_blocks = []
    prev_sections = doc_model.get("sections") or []
    sec_idx = 0

    for blk in all_blocks:
        if blk.get("type") == "section_break":
            prev_sec = prev_sections[sec_idx] if sec_idx < len(prev_sections) else {}
            sections.append({
                "id": prev_sec.get("id") or f"sec-{sec_idx + 1}",
                "page_setup": prev_sec.get("page_setup") or page_setup,
                "headers": prev_sec.get("headers") or {"default": [], "first": [], "even": []},
                "footers": prev_sec.get("footers") or {"default": [], "first": [], "even": []},
                "blocks": current_blocks,
            })
            current_blocks = []
            sec_idx += 1
        else:
            current_blocks.append(blk)

    prev_sec = prev_sections[sec_idx] if sec_idx < len(prev_sections) else {}
    sections.append({
        "id": prev_sec.get("id") or f"sec-{sec_idx + 1}",
        "page_setup": page_setup or prev_sec.get("page_setup") or {},
        "headers": prev_sec.get("headers") or {"default": [], "first": [], "even": []},
        "footers": prev_sec.get("footers") or {"default": [], "first": [], "even": []},
        "blocks": current_blocks,
    })

    doc_model["sections"] = sections

    # Collect footnotes from runs
    footnotes = []
    seen_fn = set()
    for sec in sections:
        for blk in sec.get("blocks", []):
            if blk.get("type") == "paragraph":
                for r in blk.get("runs", []):
                    if r.get("type") == "footnote_ref" and r.get("id") not in seen_fn:
                        seen_fn.add(r.get("id"))
                        footnotes.append({
                            "id": r.get("id"),
                            "number": r.get("number", len(footnotes) + 1),
                            "text": r.get("text", ""),
                        })
    if footnotes:
        doc_model["footnotes"] = footnotes

    return doc_model


def _paragraph_to_editor_node(blk: dict) -> dict:
    style = blk.get("style", "Normal")
    attrs = {}
    if blk.get("align") and blk["align"] != "left":
        attrs["textAlign"] = blk["align"]
    if blk.get("line_spacing") and blk["line_spacing"] != 1.15:
        attrs["lineHeight"] = blk["line_spacing"]
    if blk.get("indent_left_pt"):
        attrs["indentLeft"] = blk["indent_left_pt"]
    if blk.get("space_before_pt"):
        attrs["spaceBefore"] = blk["space_before_pt"]
    if blk.get("space_after_pt") is not None:
        attrs["spaceAfter"] = blk["space_after_pt"]
    if blk.get("shading"):
        attrs["backgroundColor"] = blk["shading"]
    if blk.get("keep_with_next"):
        attrs["keepWithNext"] = True
    if blk.get("page_break_before"):
        attrs["pageBreakBefore"] = True

    inline = _inline_from_runs(blk.get("runs", []))

    if style.startswith("Heading"):
        try:
            level = int(style.replace("Heading", ""))
        except ValueError:
            level = 1
        level = max(1, min(6, level))
        attrs["level"] = level
        attrs["style"] = style
        node = {"type": "heading", "attrs": attrs}
        if inline:
            node["content"] = inline
        return node

    if style != "Normal":
        attrs["style"] = style

    node = {"type": "paragraph"}
    if attrs:
        node["attrs"] = attrs
    if inline:
        node["content"] = inline
    return node


def document_model_to_editor(document_model: dict) -> dict:
    content = []
    sections = document_model.get("sections") or []

    for s_idx, sec in enumerate(sections):
        if s_idx > 0:
            content.append({"type": "sectionBreak", "attrs": {"breakType": "nextPage"}})

        blocks = sec.get("blocks") or []
        i = 0
        while i < len(blocks):
            blk = blocks[i]
            btype = blk.get("type")

            if btype == "paragraph" and blk.get("list"):
                # Group consecutive list items of the same type
                ltype = blk["list"].get("type", "bullet")
                list_node_type = "bulletList" if ltype == "bullet" else "orderedList"
                items = []
                while i < len(blocks) and blocks[i].get("type") == "paragraph" and blocks[i].get("list") and blocks[i]["list"].get("type", "bullet") == ltype:
                    p_node = _paragraph_to_editor_node(blocks[i])
                    items.append({"type": "listItem", "content": [p_node]})
                    i += 1
                content.append({"type": list_node_type, "content": items})
                continue

            if btype == "paragraph":
                content.append(_paragraph_to_editor_node(blk))
            elif btype == "table":
                t_rows = []
                for row in blk.get("rows") or []:
                    is_hdr = row.get("is_header", False)
                    t_cells = []
                    for cell in row.get("cells") or []:
                        cell_content = [_paragraph_to_editor_node(cb) for cb in (cell.get("blocks") or []) if cb.get("type") == "paragraph"]
                        if not cell_content:
                            cell_content = [{"type": "paragraph"}]
                        cattrs = {
                            "colspan": cell.get("colspan", 1),
                            "rowspan": cell.get("rowspan", 1),
                        }
                        if cell.get("shading"):
                            cattrs["backgroundColor"] = cell["shading"]
                        if cell.get("colwidth"):
                            cattrs["colwidth"] = cell["colwidth"]
                        t_cells.append({
                            "type": "tableHeader" if is_hdr else "tableCell",
                            "attrs": cattrs,
                            "content": cell_content,
                        })
                    t_rows.append({"type": "tableRow", "content": t_cells})
                content.append({"type": "table", "content": t_rows})
            elif btype == "image":
                attrs = {"src": blk.get("src", ""), "alt": blk.get("alt", "")}
                if blk.get("width_px"):
                    attrs["width"] = blk["width_px"]
                if blk.get("height_px"):
                    attrs["height"] = blk["height_px"]
                if blk.get("align"):
                    attrs["align"] = blk["align"]
                if blk.get("rotation_deg"):
                    attrs["rotation"] = blk["rotation_deg"]
                if blk.get("caption"):
                    attrs["caption"] = blk["caption"]
                content.append({"type": "image", "attrs": attrs})
            elif btype == "page_break":
                content.append({"type": "pageBreak"})
            elif btype == "toc":
                content.append({"type": "tocBlock", "attrs": {"title": blk.get("title", "Table of Contents"), "maxLevel": blk.get("max_level", 3)}})
            elif btype == "equation":
                content.append({"type": "equationBlock", "attrs": {"latex": blk.get("latex", "")}})
            elif btype == "horizontal_rule":
                content.append({"type": "horizontalRule"})

            i += 1

    if not content:
        content = [{"type": "paragraph"}]

    return {"type": "doc", "content": content}


def compute_document_stats(editor_content: dict) -> dict:
    texts = []
    paragraph_count = 0

    def walk(node):
        nonlocal paragraph_count
        ntype = node.get("type")
        if ntype in ("paragraph", "heading"):
            paragraph_count += 1
        if ntype == "text":
            texts.append(node.get("text", ""))
        for child in node.get("content") or []:
            walk(child)

    walk(editor_content or {})
    full_text = " ".join(texts)
    words = [w for w in full_text.split() if w.strip()]
    char_count = sum(len(t) for t in texts)
    return {
        "word_count": len(words),
        "char_count": char_count,
        "paragraph_count": max(1, paragraph_count),
    }
