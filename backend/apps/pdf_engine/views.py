from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, parser_classes
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from .models import PDFDocument
from .services import PdfEngineService


@api_view(["POST"])
@parser_classes([MultiPartParser])
def open_pdf(request):
    uploaded = request.FILES.get("file")
    if not uploaded:
        return Response({"error": "No PDF file provided."}, status=status.HTTP_400_BAD_REQUEST)
    if not uploaded.name.lower().endswith(".pdf"):
        return Response({"error": "File must be a .pdf"}, status=status.HTTP_400_BAD_REQUEST)

    pdf_doc = PDFDocument.objects.create(title=uploaded.name, file=uploaded)
    info = PdfEngineService.get_pdf_info(pdf_doc.file.path)
    pdf_doc.page_count = info["page_count"]
    pdf_doc.metadata = info["metadata"]
    pdf_doc.save()

    return Response(
        {
            "id": str(pdf_doc.id),
            "title": pdf_doc.title,
            "page_count": pdf_doc.page_count,
            "metadata": pdf_doc.metadata,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET"])
def pdf_detail(request, pdf_id):
    pdf_doc = get_object_or_404(PDFDocument, id=pdf_id)
    return Response(
        {
            "id": str(pdf_doc.id),
            "title": pdf_doc.title,
            "page_count": pdf_doc.page_count,
            "metadata": pdf_doc.metadata,
            "file_url": pdf_doc.file.url,
        }
    )


@api_view(["GET"])
def pdf_page(request, pdf_id, page_num):
    pdf_doc = get_object_or_404(PDFDocument, id=pdf_id)
    zoom = float(request.query_params.get("zoom", 1.0))
    try:
        data = PdfEngineService.render_page(pdf_doc.file.path, int(page_num), zoom=zoom)
        return Response(data)
    except ValueError as exc:
        return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(["GET"])
def pdf_thumbnail(request, pdf_id, page_num):
    pdf_doc = get_object_or_404(PDFDocument, id=pdf_id)
    try:
        png_bytes = PdfEngineService.render_thumbnail(pdf_doc.file.path, int(page_num))
        return HttpResponse(png_bytes, content_type="image/png")
    except Exception as exc:
        return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(["GET"])
def pdf_search(request, pdf_id):
    pdf_doc = get_object_or_404(PDFDocument, id=pdf_id)
    query = request.query_params.get("q", "")
    results = PdfEngineService.search_pdf(pdf_doc.file.path, query)
    return Response({"query": query, "results": results})
