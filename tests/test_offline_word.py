import io
import json
import zipfile
from pathlib import Path
import pymupdf
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

from apps.documents.models import Document
from apps.docx_engine.converter import (
    compute_document_stats,
    document_model_to_editor,
    editor_to_document_model,
)
from apps.docx_engine.ooxml_layer import OoxmlCompatibilityLayer


@pytest.fixture
def api_client():
    return APIClient()


def _make_png_bytes(width=120, height=80, color=(24, 90, 189)) -> bytes:
    buf = io.BytesIO()
    im = Image.new("RGB", (width, height), color=color)
    im.save(buf, format="PNG")
    return buf.getvalue()


@pytest.mark.django_db
class TestDocumentModelAndConverter:
    def test_editor_round_trip_vietnamese_and_rich_nodes(self):
        editor_content = {
            "type": "doc",
            "content": [
                {
                    "type": "heading",
                    "attrs": {"level": 1, "style": "Heading1", "textAlign": "center"},
                    "content": [{"type": "text", "text": "Báo Cáo Tổng Hợp Tiếng Việt Có Dấu"}],
                },
                {
                    "type": "paragraph",
                    "content": [
                        {"type": "text", "text": "Đoạn văn bản mẫu: ", "marks": [{"type": "bold"}]},
                        {"type": "text", "text": "ă â đ ê ô ơ ư Ă Â Đ Ê Ô Ơ Ư", "marks": [{"type": "italic"}, {"type": "underline"}]},
                        {"type": "footnoteRef", "attrs": {"id": "fn-1", "number": 1, "text": "Ghi chú tiếng Việt"}},
                    ],
                },
                {"type": "equationBlock", "attrs": {"latex": "E = mc^2"}},
                {"type": "pageBreak"},
                {
                    "type": "table",
                    "content": [
                        {
                            "type": "tableRow",
                            "content": [
                                {"type": "tableHeader", "attrs": {"colspan": 2, "rowspan": 1}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Tiêu đề gộp"}]}]},
                            ],
                        },
                        {
                            "type": "tableRow",
                            "content": [
                                {"type": "tableCell", "attrs": {"colspan": 1, "rowspan": 1}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Cột 1"}]}]},
                                {"type": "tableCell", "attrs": {"colspan": 1, "rowspan": 1}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Cột 2"}]}]},
                            ],
                        },
                    ],
                },
            ],
        }
        page_setup = {"paper_size": "A4", "orientation": "portrait", "margins_mm": {"top": 25.4, "bottom": 25.4, "left": 25.4, "right": 25.4}}
        doc_model = editor_to_document_model(editor_content, page_setup, {}, {"title": "Test VN"})
        assert doc_model["metadata"]["title"] == "Test VN"
        assert len(doc_model["footnotes"]) == 1
        assert doc_model["sections"][0]["blocks"][0]["style"] == "Heading1"

        rebuilt = document_model_to_editor(doc_model)
        assert rebuilt["type"] == "doc"
        assert rebuilt["content"][0]["type"] == "heading"
        assert rebuilt["content"][0]["content"][0]["text"] == "Báo Cáo Tổng Hợp Tiếng Việt Có Dấu"

        stats = compute_document_stats(rebuilt)
        assert stats["word_count"] > 10
        assert stats["paragraph_count"] >= 4


@pytest.mark.django_db
class TestDocxRoundTripAndIntegrity:
    def test_docx_create_edit_export_reimport_round_trip(self, api_client):
        # 1. Create document via API
        res = api_client.post("/api/documents/", {"title": "Tài Liệu Kiểm Thử DOCX"}, format="json")
        assert res.status_code == 201
        doc_id = res.data["id"]

        # 2. Upload an image asset
        png_bytes = _make_png_bytes()
        img_file = SimpleUploadedFile("chart.png", png_bytes, content_type="image/png")
        up_res = api_client.post(f"/api/documents/{doc_id}/upload-image/", {"file": img_file}, format="multipart")
        assert up_res.status_code == 201
        img_url = up_res.data["url"]

        # 3. Build rich content with Vietnamese, 10x4 large table, image, page break, track changes
        large_table_rows = [
            {
                "type": "tableRow",
                "content": [
                    {"type": "tableHeader", "attrs": {"colspan": 1, "rowspan": 1}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": f"Cột {c+1}"}]}]}
                    for c in range(4)
                ],
            }
        ]
        for r in range(10):
            large_table_rows.append({
                "type": "tableRow",
                "content": [
                    {"type": "tableCell", "attrs": {"colspan": 1, "rowspan": 1}, "content": [{"type": "paragraph", "content": [{"type": "text", "text": f"Dòng {r+1} - Ô {c+1}"}]}]}
                    for c in range(4)
                ],
            })

        editor_content = {
            "type": "doc",
            "content": [
                {"type": "heading", "attrs": {"level": 1, "style": "Heading1"}, "content": [{"type": "text", "text": "Chương 1: Giới Thiệu Hệ Thống"}]},
                {
                    "type": "paragraph",
                    "content": [
                        {"type": "text", "text": "Nội dung chính thức bằng tiếng Việt có dấu đầy đủ. "},
                        {"type": "text", "text": "Phần bổ sung", "marks": [{"type": "trackInsert", "attrs": {"author": "Tester", "date": "2026-12-20"}}]},
                    ],
                },
                {"type": "table", "content": large_table_rows},
                {"type": "image", "attrs": {"src": img_url, "alt": "chart.png", "width": 120, "height": 80}},
                {"type": "pageBreak"},
                {"type": "heading", "attrs": {"level": 2, "style": "Heading2"}, "content": [{"type": "text", "text": "Chương 2: Kết Luận"}]},
            ],
        }

        save_res = api_client.post(
            f"/api/documents/{doc_id}/save/",
            {
                "title": "Tài Liệu Kiểm Thử DOCX",
                "editor_content": editor_content,
                "page_setup": res.data["page_setup"],
                "styles_config": res.data["styles_config"],
                "is_autosave": False,
            },
            format="json",
        )
        assert save_res.status_code == 200
        assert save_res.data["word_count"] > 20

        # 4. Export DOCX
        exp_res = api_client.get(f"/api/documents/{doc_id}/export/docx/")
        assert exp_res.status_code == 200
        docx_bytes = exp_res.content
        assert len(docx_bytes) > 2000

        # Verify ZIP & OOXML structure
        with zipfile.ZipFile(io.BytesIO(docx_bytes), "r") as zf:
            assert zf.testzip() is None
            names = set(zf.namelist())
            assert "word/document.xml" in names
            doc_xml = zf.read("word/document.xml").decode("utf-8")
            assert "Chương 1: Giới Thiệu Hệ Thống" in doc_xml
            assert "w:ins" in doc_xml

        # 5. Re-import exported DOCX (Round-trip)
        reimp_file = SimpleUploadedFile("roundtrip.docx", docx_bytes, content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document")
        reimp_res = api_client.post("/api/documents/import/docx/", {"file": reimp_file}, format="multipart")
        assert reimp_res.status_code == 201
        reimp_blocks = reimp_res.data["document_model"]["sections"][0]["blocks"]

        # Verify headings, table (11 rows), and image survived round-trip
        texts = []
        table_count = 0
        image_count = 0
        for b in reimp_blocks:
            if b["type"] == "paragraph":
                texts.append("".join(r.get("text", "") for r in b.get("runs", [])))
            elif b["type"] == "table":
                table_count += 1
                assert len(b["rows"]) == 11
            elif b["type"] == "image":
                image_count += 1

        joined = "\n".join(texts)
        assert "Chương 1: Giới Thiệu Hệ Thống" in joined
        assert "Chương 2: Kết Luận" in joined
        assert table_count == 1
        assert image_count == 1

        # 6. Export TXT, RTF, HTML
        for fmt in ("txt", "rtf", "html"):
            r_fmt = api_client.get(f"/api/documents/{doc_id}/export/{fmt}/")
            assert r_fmt.status_code == 200
            assert len(r_fmt.content) > 20


@pytest.mark.django_db
class TestPdfEngineRoundTrip:
    def test_pdf_export_viewer_search_and_import(self, api_client):
        # 1. Create document with multi-page Vietnamese + English content
        res = api_client.post("/api/documents/", {"title": "PDF Roundtrip Test"}, format="json")
        doc_id = res.data["id"]

        editor_content = {
            "type": "doc",
            "content": [
                {"type": "heading", "attrs": {"level": 1, "style": "Heading1"}, "content": [{"type": "text", "text": "Offline Word PDF Report"}]},
                {"type": "paragraph", "content": [{"type": "text", "text": "Kiểm thử xuất PDF tiếng Việt có dấu: Hà Nội, Đà Nẵng, TP. Hồ Chí Minh."}]},
                {"type": "pageBreak"},
                {"type": "heading", "attrs": {"level": 2, "style": "Heading2"}, "content": [{"type": "text", "text": "Page Two Keyword: ANTIGRAVITY_SEARCH_TOKEN"}]},
            ],
        }
        api_client.post(
            f"/api/documents/{doc_id}/save/",
            {
                "title": "PDF Roundtrip Test",
                "editor_content": editor_content,
                "page_setup": res.data["page_setup"],
                "styles_config": res.data["styles_config"],
                "is_autosave": False,
            },
            format="json",
        )

        # 2. Export PDF
        pdf_res = api_client.post(f"/api/documents/{doc_id}/export/pdf/", {"paper_size": "A4"}, format="json")
        assert pdf_res.status_code == 200
        pdf_bytes = pdf_res.content
        assert pdf_bytes.startswith(b"%PDF-")

        with pymupdf.open(stream=pdf_bytes, filetype="pdf") as pdf:
            assert len(pdf) >= 2
            full_text = "\n".join(p.get_text("text") for p in pdf)
            assert "Offline Word PDF Report" in full_text
            assert "ANTIGRAVITY_SEARCH_TOKEN" in full_text

        # 3. Open in PDF Viewer
        pdf_upload = SimpleUploadedFile("exported.pdf", pdf_bytes, content_type="application/pdf")
        open_res = api_client.post("/api/pdf/open/", {"file": pdf_upload}, format="multipart")
        assert open_res.status_code == 201
        pdf_id = open_res.data["id"]
        assert open_res.data["page_count"] >= 2

        # Render page 1 + spans + thumbnail + search
        p1_res = api_client.get(f"/api/pdf/{pdf_id}/pages/1/?zoom=1.2")
        assert p1_res.status_code == 200
        assert p1_res.data["image_base64"].startswith("data:image/png;base64,")
        assert len(p1_res.data["spans"]) > 0

        thumb_res = api_client.get(f"/api/pdf/{pdf_id}/thumbnail/1/")
        assert thumb_res.status_code == 200
        assert thumb_res["Content-Type"] == "image/png"

        search_res = api_client.get(f"/api/pdf/{pdf_id}/search/?q=ANTIGRAVITY_SEARCH_TOKEN")
        assert search_res.status_code == 200
        assert len(search_res.data["results"]) == 1
        assert search_res.data["results"][0]["page"] == 2

        # 4. Import PDF as Editable Document
        pdf_upload_2 = SimpleUploadedFile("editable.pdf", pdf_bytes, content_type="application/pdf")
        imp_res = api_client.post("/api/documents/import/pdf/", {"file": pdf_upload_2, "use_ocr": "false"}, format="multipart")
        assert imp_res.status_code == 201
        assert len(imp_res.data["warnings"]) >= 1
        assert imp_res.data["document"]["word_count"] > 5


@pytest.mark.django_db
class TestVersioningCommentsSecurityAndSettings:
    def test_autosave_conflict_version_restore_comments_and_security(self, api_client):
        res = api_client.post("/api/documents/", {"title": "Versioned Doc"}, format="json")
        doc_id = res.data["id"]

        # Autosave v2
        s1 = api_client.post(
            f"/api/documents/{doc_id}/save/",
            {
                "title": "Versioned Doc",
                "editor_content": {"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Version 2 text"}]}]},
                "page_setup": res.data["page_setup"],
                "styles_config": res.data["styles_config"],
                "is_autosave": True,
            },
            format="json",
        )
        assert s1.status_code == 200

        # Conflict detection with stale updated_at
        conflict = api_client.post(
            f"/api/documents/{doc_id}/save/",
            {
                "title": "Versioned Doc",
                "editor_content": {"type": "doc", "content": []},
                "expected_updated_at": "2000-01-01T00:00:00+00:00",
            },
            format="json",
        )
        assert conflict.status_code == 409

        # List versions & restore initial v1
        vers = api_client.get(f"/api/documents/{doc_id}/versions/")
        assert vers.status_code == 200
        assert len(vers.data) >= 2
        v1_id = vers.data[-1]["id"]
        restored = api_client.post(f"/api/documents/{doc_id}/restore/", {"version_id": v1_id}, format="json")
        assert restored.status_code == 200

        # Comments CRUD
        cm = api_client.post(
            f"/api/documents/{doc_id}/comments/",
            {"author": "Reviewer", "content": "Cần kiểm tra lại đoạn này", "anchor_text": "Version", "anchor_id": "cm-1"},
            format="json",
        )
        assert cm.status_code == 201
        cm_id = cm.data["id"]
        patch_cm = api_client.patch(f"/api/documents/{doc_id}/comments/{cm_id}/", {"resolved": True}, format="json")
        assert patch_cm.status_code == 200
        assert patch_cm.data["resolved"] is True

        # Path traversal guard
        sec_res = api_client.get("/api/files/browse/?path=C:\\Windows\\System32")
        assert sec_res.status_code == 403

        # System settings offline check
        sys_res = api_client.get("/api/system/settings/")
        assert sys_res.status_code == 200
        assert sys_res.data["capabilities"]["offline_mode"] is True
