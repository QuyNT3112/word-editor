import uuid
from django.db import models


class DocumentVersion(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    document = models.ForeignKey(
        "documents.Document", on_delete=models.CASCADE, related_name="versions"
    )
    version_number = models.IntegerField(default=1)
    label = models.CharField(max_length=255, default="Auto-save")
    is_autosave = models.BooleanField(default=True)
    document_model = models.JSONField(default=dict)
    editor_content = models.JSONField(default=dict)
    content_hash = models.CharField(max_length=64, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
