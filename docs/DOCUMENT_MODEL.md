# Canonical Document Model Specification

The `DocumentModel` is the core intermediate representation separating the UI editor (`Tiptap/ProseMirror`) from file formats (`OOXML/DOCX`, `PDF`, `RTF`, `TXT`).

```json
{
  "version": "1.0",
  "metadata": {
    "title": "Untitled Document",
    "author": "Local User",
    "subject": "",
    "keywords": [],
    "created_at": "2026-12-20T09:00:00Z",
    "updated_at": "2026-12-20T09:00:00Z"
  },
  "sections": [
    {
      "id": "sec-1",
      "page_setup": {
        "paper_size": "A4",
        "width_mm": 210,
        "height_mm": 297,
        "orientation": "portrait",
        "margins_mm": { "top": 25.4, "bottom": 25.4, "left": 25.4, "right": 25.4 },
        "header_distance_mm": 12.7,
        "footer_distance_mm": 12.7,
        "columns": 1,
        "vertical_align": "top",
        "page_color": "#ffffff",
        "page_border": null,
        "different_first_page": false,
        "different_odd_even": false,
        "page_number_start": 1
      },
      "headers": {
        "default": [],
        "first": [],
        "even": []
      },
      "footers": {
        "default": [],
        "first": [],
        "even": []
      },
      "blocks": [
        {
          "type": "paragraph",
          "id": "p-1",
          "style": "Heading1",
          "align": "left",
          "indent_left_pt": 0,
          "indent_right_pt": 0,
          "first_line_indent_pt": 0,
          "space_before_pt": 12,
          "space_after_pt": 6,
          "line_spacing": 1.15,
          "keep_with_next": true,
          "page_break_before": false,
          "shading": null,
          "borders": null,
          "list": null,
          "runs": [
            {
              "type": "text",
              "text": "Sample Heading",
              "marks": {
                "bold": true,
                "italic": false,
                "underline": false,
                "strike": false,
                "subscript": false,
                "superscript": false,
                "font_family": "Calibri",
                "font_size_pt": 16,
                "color": "#1F4E79",
                "highlight": null,
                "letter_spacing_pt": 0,
                "hyperlink": null,
                "comment_id": null,
                "revision": null
              }
            }
          ]
        },
        {
          "type": "table",
          "id": "tbl-1",
          "width_pct": 100,
          "style": "TableGrid",
          "repeat_header_row": true,
          "rows": [
            {
              "height_pt": null,
              "is_header": true,
              "cells": [
                {
                  "colspan": 1,
                  "rowspan": 1,
                  "width_pct": 50,
                  "shading": "#F3F4F6",
                  "vertical_align": "top",
                  "borders": {},
                  "blocks": []
                }
              ]
            }
          ]
        },
        {
          "type": "image",
          "id": "img-1",
          "asset_id": "uuid",
          "src": "/media/assets/.../img.png",
          "width_px": 400,
          "height_px": 300,
          "align": "center",
          "rotation_deg": 0,
          "wrap": "inline",
          "border": null,
          "caption": "Figure 1"
        },
        { "type": "page_break" },
        { "type": "section_break", "break_type": "nextPage" },
        { "type": "toc", "title": "Table of Contents", "max_level": 3 },
        { "type": "equation", "latex": "E = mc^2" }
      ]
    }
  ],
  "footnotes": [
    { "id": "fn-1", "number": 1, "text": "Footnote content" }
  ],
  "endnotes": [],
  "styles": {},
  "ooxml_preservation": {
    "has_original_archive": false,
    "unparsed_parts": []
  }
}
```
