import difflib
import io
import tempfile
from pathlib import Path
from django.db import transaction
from django.http import FileResponse, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.decorators import api_view, parser_classes
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.docx_engine.converter import (
    compute_document_stats,
    document_model_to_editor,
    editor_to_document_model,
)
from apps.docx_engine.exporter import DocxExporter
from apps.docx_engine.importer import DocxImporter
from apps.pdf_engine.services import PdfEngineService
from apps.versioning.models import DocumentVersion
from apps.versioning.services import create_version_snapshot
from .models import Document, DocumentAsset, DocumentComment
from .serializers import (
    DocumentCommentSerializer,
    DocumentDetailSerializer,
    DocumentListSerializer,
)


def _seed_builtin_templates():
    if Document.objects.filter(is_template=True, is_deleted=False).exists():
        return
    templates = [
        {
            "title": "Business Report Template",
            "content": {
                "type": "doc",
                "content": [
                    {"type": "heading", "attrs": {"level": 1, "style": "Title"}, "content": [{"type": "text", "text": "Annual Business Report"}]},
                    {"type": "paragraph", "attrs": {"style": "Subtitle"}, "content": [{"type": "text", "text": "Executive Summary & Key Findings"}]},
                    {"type": "heading", "attrs": {"level": 2, "style": "Heading2"}, "content": [{"type": "text", "text": "1. Overview"}]},
                    {"type": "paragraph", "content": [{"type": "text", "text": "Write your executive overview here."}]},
                ],
            },
        },
        {
            "title": "Academic Paper (Vietnamese / English)",
            "content": {
                "type": "doc",
                "content": [
                    {"type": "heading", "attrs": {"level": 1, "style": "Title"}, "content": [{"type": "text", "text": "Báo Cáo Nghiên Cứu Khoa Học"}]},
                    {"type": "paragraph", "content": [{"type": "text", "text": "Tác giả: ..."}]},
                    {"type": "heading", "attrs": {"level": 2, "style": "Heading2"}, "content": [{"type": "text", "text": "1. Giới thiệu"}]},
                    {"type": "paragraph", "content": [{"type": "text", "text": "Nội dung nghiên cứu..."}]},
                ],
            },
        },
    ]
    for tpl in templates:
        doc = Document.objects.create(title=tpl["title"], is_template=True, editor_content=tpl["content"])
        doc.document_model = editor_to_document_model(tpl["content"], doc.page_setup, doc.styles_config, {"title": doc.title})
        stats = compute_document_stats(tpl["content"])
        doc.word_count = stats["word_count"]
        doc.char_count = stats["char_count"]
        doc.paragraph_count = stats["paragraph_count"]
        doc.save()


@api_view(["GET", "POST"])
def document_list_create(request):
    if request.method == "GET":
        _seed_builtin_templates()
        qs = Document.objects.filter(is_deleted=False)
        if request.query_params.get("templates") == "true":
            qs = qs.filter(is_template=True)
        else:
            qs = qs.filter(is_template=False)

        q = request.query_params.get("q", "").strip()
        if q:
            qs = qs.filter(title__icontains=q)
        if request.query_params.get("recent") == "true":
            qs = qs.order_by("-last_opened_at")[:20]

        serializer = DocumentListSerializer(qs, many=True)
        return Response(serializer.data)

    # POST: create blank or from template
    title = request.data.get("title", "Untitled Document")
    template_id = request.data.get("template_id")
    doc = Document(title=title)
    if template_id:
        tpl = get_object_or_404(Document, id=template_id, is_deleted=False)
        doc.editor_content = tpl.editor_content
        doc.page_setup = tpl.page_setup
        doc.styles_config = tpl.styles_config
    doc.document_model = editor_to_document_model(
        doc.editor_content, doc.page_setup, doc.styles_config, {"title": doc.title}
    )
    stats = compute_document_stats(doc.editor_content)
    doc.word_count = stats["word_count"]
    doc.char_count = stats["char_count"]
    doc.paragraph_count = stats["paragraph_count"]
    doc.save()
    create_version_snapshot(doc, label="Initial", is_autosave=False)
    return Response(DocumentDetailSerializer(doc).data, status=status.HTTP_201_CREATED)


@api_view(["GET", "PATCH", "DELETE"])
def document_detail(request, doc_id):
    doc = get_object_or_404(Document, id=doc_id, is_deleted=False)

    if request.method == "GET":
        doc.last_opened_at = timezone.now()
        doc.save(update_fields=["last_opened_at"])
        return Response(DocumentDetailSerializer(doc).data)

    if request.method == "PATCH":
        for field in ("title", "page_setup", "styles_config", "is_template"):
            if field in request.data:
                setattr(doc, field, request.data[field])
        doc.document_model = editor_to_document_model(
            doc.editor_content,
            doc.page_setup,
            doc.styles_config,
            {"title": doc.title},
            doc.document_model,
        )
        doc.save()
        return Response(DocumentDetailSerializer(doc).data)

    # DELETE
    if request.query_params.get("hard") == "true":
        doc.delete()
    else:
        doc.is_deleted = True
        doc.save(update_fields=["is_deleted"])
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
def document_save(request, doc_id):
    doc = get_object_or_404(Document, id=doc_id, is_deleted=False)
    expected_updated_at = request.data.get("expected_updated_at")
    if expected_updated_at and str(doc.updated_at.isoformat()) != str(expected_updated_at):
        # Conflict detection if force != True
        if not request.data.get("force"):
            return Response(
                {
                    "error": "Conflict detected: document was modified elsewhere.",
                    "server_updated_at": doc.updated_at.isoformat(),
                },
                status=status.HTTP_409_CONFLICT,
            )

    editor_content = request.data.get("editor_content", doc.editor_content)
    page_setup = request.data.get("page_setup", doc.page_setup)
    styles_config = request.data.get("styles_config", doc.styles_config)
    title = request.data.get("title", doc.title)
    is_autosave = bool(request.data.get("is_autosave", False))
    label = request.data.get("label") or ("Auto-save" if is_autosave else "Manual Save")

    with transaction.atomic():
        doc.title = title
        doc.editor_content = editor_content
        doc.page_setup = page_setup
        doc.styles_config = styles_config
        doc.document_model = editor_to_document_model(
            editor_content,
            page_setup,
            styles_config,
            {"title": title},
            doc.document_model,
        )
        stats = compute_document_stats(editor_content)
        doc.word_count = stats["word_count"]
        doc.char_count = stats["char_count"]
        doc.paragraph_count = stats["paragraph_count"]
        doc.save()

        version = create_version_snapshot(doc, label=label, is_autosave=is_autosave)

    return Response(
        {
            "id": str(doc.id),
            "title": doc.title,
            "updated_at": doc.updated_at.isoformat(),
            "word_count": doc.word_count,
            "char_count": doc.char_count,
            "paragraph_count": doc.paragraph_count,
            "version_id": str(version.id),
            "version_number": version.version_number,
        }
    )


@api_view(["POST"])
def document_duplicate(request, doc_id):
    src = get_object_or_404(Document, id=doc_id, is_deleted=False)
    new_title = request.data.get("title") or f"{src.title} (Copy)"
    copy_doc = Document.objects.create(
        title=new_title,
        file_format=src.file_format,
        document_model=src.document_model,
        editor_content=src.editor_content,
        page_setup=src.page_setup,
        styles_config=src.styles_config,
        word_count=src.word_count,
        char_count=src.char_count,
        paragraph_count=src.paragraph_count,
    )
    create_version_snapshot(copy_doc, label="Copied from " + src.title, is_autosave=False)
    return Response(DocumentDetailSerializer(copy_doc).data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@parser_classes([MultiPartParser])
def document_upload_image(request, doc_id):
    doc = get_object_or_404(Document, id=doc_id, is_deleted=False)
    uploaded = request.FILES.get("file")
    if not uploaded:
        return Response({"error": "No image file provided."}, status=status.HTTP_400_BAD_REQUEST)

    w_px, h_px = None, None
    try:
        with Image.open(uploaded) as im:
            w_px, h_px = im.size
        uploaded.seek(0)
    except Exception:
        return Response({"error": "Invalid image file."}, status=status.HTTP_400_BAD_REQUEST)

    asset = DocumentAsset.objects.create(
        document=doc,
        filename=uploaded.name,
        mime_type=uploaded.content_type or "image/png",
        file=uploaded,
        width=w_px,
        height=h_px,
    )
    return Response(
        {
            "id": str(asset.id),
            "url": asset.file.url,
            "width": asset.width,
            "height": asset.height,
            "filename": asset.filename,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@parser_classes([MultiPartParser])
def import_docx(request):
    uploaded = request.FILES.get("file")
    if not uploaded:
        return Response({"error": "No file provided."}, status=status.HTTP_400_BAD_REQUEST)

    ext = Path(uploaded.name).suffix.lower()
    supported = {".docx", ".txt", ".rtf", ".html", ".htm", ".odt"}
    if ext not in supported:
        return Response(
            {"error": f"Unsupported file format '{ext}'. Supported: {', '.join(sorted(supported))}"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    raw_bytes = uploaded.read()
    doc = Document.objects.create(
        title=Path(uploaded.name).stem,
        file_format=ext.lstrip("."),
    )
    try:
        if ext == ".docx":
            parsed = DocxImporter.import_docx(raw_bytes, doc, uploaded.name)
        else:
            parsed = DocxImporter.import_plain_or_structured(raw_bytes, ext, uploaded.name)
    except Exception as exc:
        doc.delete()
        return Response({"error": f"Failed to parse {ext} file: {exc}"}, status=status.HTTP_400_BAD_REQUEST)

    doc.document_model = parsed["document_model"]
    doc.editor_content = parsed["editor_content"]
    doc.page_setup = parsed["page_setup"]
    stats = compute_document_stats(doc.editor_content)
    doc.word_count = stats["word_count"]
    doc.char_count = stats["char_count"]
    doc.paragraph_count = stats["paragraph_count"]
    doc.save()
    create_version_snapshot(doc, label=f"Imported {uploaded.name}", is_autosave=False)

    return Response(DocumentDetailSerializer(doc).data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@parser_classes([MultiPartParser])
def import_pdf(request):
    uploaded = request.FILES.get("file")
    if not uploaded:
        return Response({"error": "No PDF file provided."}, status=status.HTTP_400_BAD_REQUEST)
    if not uploaded.name.lower().endswith(".pdf"):
        return Response({"error": "File must be a .pdf"}, status=status.HTTP_400_BAD_REQUEST)

    use_ocr = str(request.data.get("use_ocr", "false")).lower() == "true"
    raw_bytes = uploaded.read()
    doc = Document.objects.create(title=Path(uploaded.name).stem, file_format="pdf")
    try:
        parsed = PdfEngineService.import_pdf_to_document(raw_bytes, doc, uploaded.name, use_ocr=use_ocr)
    except Exception as exc:
        doc.delete()
        return Response({"error": f"Failed to import PDF: {exc}"}, status=status.HTTP_400_BAD_REQUEST)

    doc.document_model = parsed["document_model"]
    doc.editor_content = parsed["editor_content"]
    doc.page_setup = parsed["page_setup"]
    stats = compute_document_stats(doc.editor_content)
    doc.word_count = stats["word_count"]
    doc.char_count = stats["char_count"]
    doc.paragraph_count = stats["paragraph_count"]
    doc.save()
    create_version_snapshot(doc, label=f"Imported PDF {uploaded.name}", is_autosave=False)

    return Response(
        {
            "document": DocumentDetailSerializer(doc).data,
            "warnings": parsed["warnings"],
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET"])
def export_docx(request, doc_id):
    doc = get_object_or_404(Document, id=doc_id, is_deleted=False)
    doc_model = editor_to_document_model(
        doc.editor_content,
        doc.page_setup,
        doc.styles_config,
        {"title": doc.title},
        doc.document_model,
    )

    tmp = tempfile.NamedTemporaryFile(suffix=".docx", delete=False)
    tmp.close()
    try:
        integrity = DocxExporter.export_docx(doc_model, tmp.name, doc.ooxml_archive_path)
        if not integrity.get("valid"):
            return Response(
                {"error": "Exported DOCX failed integrity check.", "details": integrity["errors"]},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        data = Path(tmp.name).read_bytes()
    finally:
        Path(tmp.name).unlink(missing_ok=True)

    safe_name = "".join(c if c.isalnum() or c in " -_." else "_" for c in doc.title).strip() or "document"
    response = HttpResponse(
        data,
        content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )
    response["Content-Disposition"] = f'attachment; filename="{safe_name}.docx"'
    return response


@api_view(["POST"])
def export_pdf(request, doc_id):
    doc = get_object_or_404(Document, id=doc_id, is_deleted=False)
    doc_model = editor_to_document_model(
        doc.editor_content,
        doc.page_setup,
        doc.styles_config,
        {"title": doc.title},
        doc.document_model,
    )
    paper_size = request.data.get("paper_size")
    page_range = request.data.get("page_range")

    tmp = tempfile.NamedTemporaryFile(suffix=".pdf", delete=False)
    tmp.close()
    try:
        meta = PdfEngineService.export_pdf(
            doc_model,
            tmp.name,
            doc.ooxml_archive_path,
            paper_size=paper_size,
            page_range=page_range,
        )
        data = Path(tmp.name).read_bytes()
    finally:
        Path(tmp.name).unlink(missing_ok=True)

    safe_name = "".join(c if c.isalnum() or c in " -_." else "_" for c in doc.title).strip() or "document"
    response = HttpResponse(data, content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{safe_name}.pdf"'
    response["X-PDF-Engine"] = meta.get("engine", "unknown")
    response["X-PDF-Pages"] = str(meta.get("page_count", 1))
    return response


@api_view(["GET"])
def export_other(request, doc_id, fmt):
    doc = get_object_or_404(Document, id=doc_id, is_deleted=False)
    doc_model = editor_to_document_model(
        doc.editor_content,
        doc.page_setup,
        doc.styles_config,
        {"title": doc.title},
        doc.document_model,
    )
    safe_name = "".join(c if c.isalnum() or c in " -_." else "_" for c in doc.title).strip() or "document"
    if fmt == "txt":
        content = DocxExporter.export_txt(doc_model)
        resp = HttpResponse(content, content_type="text/plain; charset=utf-8")
        resp["Content-Disposition"] = f'attachment; filename="{safe_name}.txt"'
        return resp
    if fmt == "rtf":
        content = DocxExporter.export_rtf(doc_model)
        resp = HttpResponse(content, content_type="application/rtf")
        resp["Content-Disposition"] = f'attachment; filename="{safe_name}.rtf"'
        return resp
    if fmt == "html":
        content = DocxExporter.export_html(doc_model)
        resp = HttpResponse(content, content_type="text/html; charset=utf-8")
        resp["Content-Disposition"] = f'attachment; filename="{safe_name}.html"'
        return resp
    return Response({"error": "Unsupported export format."}, status=status.HTTP_400_BAD_REQUEST)


@api_view(["GET", "POST"])
def comments_list_create(request, doc_id):
    doc = get_object_or_404(Document, id=doc_id, is_deleted=False)
    if request.method == "GET":
        return Response(DocumentCommentSerializer(doc.comments.all(), many=True).data)
    serializer = DocumentCommentSerializer(data=request.data)
    if serializer.is_valid():
        serializer.save(document=doc)
        return Response(serializer.data, status=status.HTTP_201_CREATED)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(["PATCH", "DELETE"])
def comment_detail(request, doc_id, comment_id):
    comment = get_object_or_404(DocumentComment, id=comment_id, document_id=doc_id)
    if request.method == "PATCH":
        serializer = DocumentCommentSerializer(comment, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    comment.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET", "POST"])
def versions_list_create(request, doc_id):
    doc = get_object_or_404(Document, id=doc_id, is_deleted=False)
    if request.method == "GET":
        versions = doc.versions.all()[:50]
        return Response(
            [
                {
                    "id": str(v.id),
                    "version_number": v.version_number,
                    "label": v.label,
                    "is_autosave": v.is_autosave,
                    "created_at": v.created_at.isoformat(),
                }
                for v in versions
            ]
        )
    label = request.data.get("label", "Manual Snapshot")
    v = create_version_snapshot(doc, label=label, is_autosave=False)
    return Response(
        {
            "id": str(v.id),
            "version_number": v.version_number,
            "label": v.label,
            "is_autosave": v.is_autosave,
            "created_at": v.created_at.isoformat(),
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
def version_restore(request, doc_id):
    doc = get_object_or_404(Document, id=doc_id, is_deleted=False)
    version_id = request.data.get("version_id")
    v = get_object_or_404(DocumentVersion, id=version_id, document=doc)
    doc.document_model = v.document_model
    doc.editor_content = v.editor_content
    stats = compute_document_stats(doc.editor_content)
    doc.word_count = stats["word_count"]
    doc.char_count = stats["char_count"]
    doc.paragraph_count = stats["paragraph_count"]
    doc.save()
    return Response(DocumentDetailSerializer(doc).data)


@api_view(["POST"])
def compare_documents(request, doc_id):
    doc1 = get_object_or_404(Document, id=doc_id, is_deleted=False)
    other_id = request.data.get("other_document_id")
    doc2 = get_object_or_404(Document, id=other_id, is_deleted=False)

    txt1 = DocxExporter.export_txt(doc1.document_model).splitlines()
    txt2 = DocxExporter.export_txt(doc2.document_model).splitlines()
    diff = list(difflib.unified_diff(txt1, txt2, fromfile=doc1.title, tofile=doc2.title, lineterm=""))
    return Response({"diff": diff, "from_title": doc1.title, "to_title": doc2.title})
