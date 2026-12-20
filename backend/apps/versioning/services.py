import hashlib
import json
from .models import DocumentVersion


def compute_content_hash(document_model: dict, editor_content: dict) -> str:
    payload = json.dumps(
        {"document_model": document_model, "editor_content": editor_content},
        sort_keys=True,
        ensure_ascii=False,
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def create_version_snapshot(document, label: str = "Auto-save", is_autosave: bool = True):
    content_hash = compute_content_hash(document.document_model, document.editor_content)
    latest = document.versions.first()
    if latest and latest.content_hash == content_hash and latest.is_autosave == is_autosave:
        return latest

    next_num = (latest.version_number + 1) if latest else 1
    version = DocumentVersion.objects.create(
        document=document,
        version_number=next_num,
        label=label,
        is_autosave=is_autosave,
        document_model=document.document_model,
        editor_content=document.editor_content,
        content_hash=content_hash,
    )

    # Keep at most 30 autosave snapshots per document to avoid unbounded SQLite growth
    if is_autosave:
        autosaves = list(
            document.versions.filter(is_autosave=True).order_by("-created_at").values_list("id", flat=True)
        )
        if len(autosaves) > 30:
            DocumentVersion.objects.filter(id__in=autosaves[30:]).delete()

    return version
