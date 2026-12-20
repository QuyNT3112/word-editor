import uuid
from django.db import models


class PDFDocument(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255, default="Untitled PDF")
    file = models.FileField(upload_to="pdfs/")
    page_count = models.IntegerField(default=0)
    metadata = models.JSONField(default=dict)
    linked_document = models.ForeignKey(
        "documents.Document",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="source_pdfs",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
