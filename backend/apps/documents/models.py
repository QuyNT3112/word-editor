import uuid
from django.db import models


def default_page_setup():
    return {
        "paper_size": "A4",
        "width_mm": 210,
        "height_mm": 297,
        "orientation": "portrait",
        "margins_mm": {"top": 25.4, "bottom": 25.4, "left": 25.4, "right": 25.4},
        "header_distance_mm": 12.7,
        "footer_distance_mm": 12.7,
        "columns": 1,
        "vertical_align": "top",
        "page_color": "#ffffff",
        "page_border": None,
        "different_first_page": False,
        "different_odd_even": False,
        "page_number_start": 1,
    }


def default_styles_config():
    return {
        "Normal": {"fontFamily": "Calibri", "fontSize": "11pt", "color": "#111827", "lineHeight": "1.15"},
        "Title": {"fontFamily": "Calibri", "fontSize": "26pt", "bold": True, "color": "#1F4E79"},
        "Subtitle": {"fontFamily": "Calibri", "fontSize": "14pt", "italic": True, "color": "#4B5563"},
        "Heading1": {"fontFamily": "Calibri", "fontSize": "16pt", "bold": True, "color": "#1F4E79"},
        "Heading2": {"fontFamily": "Calibri", "fontSize": "13pt", "bold": True, "color": "#2E75B6"},
        "Heading3": {"fontFamily": "Calibri", "fontSize": "12pt", "bold": True, "color": "#1F4E79"},
        "Quote": {"fontFamily": "Calibri", "fontSize": "11pt", "italic": True, "color": "#374151"},
        "IntenseQuote": {"fontFamily": "Calibri", "fontSize": "11pt", "bold": True, "italic": True, "color": "#1F4E79"},
        "Caption": {"fontFamily": "Calibri", "fontSize": "9pt", "italic": True, "color": "#4B5563"},
    }


def default_document_model():
    return {
        "version": "1.0",
        "metadata": {
            "title": "Untitled Document",
            "author": "Local User",
            "subject": "",
            "keywords": [],
        },
        "sections": [
            {
                "id": "sec-1",
                "page_setup": default_page_setup(),
                "headers": {"default": [], "first": [], "even": []},
                "footers": {"default": [], "first": [], "even": []},
                "blocks": [
                    {
                        "type": "paragraph",
                        "id": "p-1",
                        "style": "Normal",
                        "align": "left",
                        "runs": [],
                    }
                ],
            }
        ],
        "footnotes": [],
        "endnotes": [],
        "citations": [],
        "styles": default_styles_config(),
        "ooxml_preservation": {
            "has_original_archive": False,
            "unparsed_parts": [],
        },
    }


def default_editor_content():
    return {
        "type": "doc",
        "content": [
            {
                "type": "paragraph",
                "content": [],
            }
        ],
    }


class Document(models.Model):
    FORMAT_CHOICES = [
        ("internal", "Internal"),
        ("docx", "DOCX"),
        ("pdf", "PDF"),
        ("txt", "TXT"),
        ("rtf", "RTF"),
        ("html", "HTML"),
        ("odt", "ODT"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255, default="Untitled Document")
    file_format = models.CharField(max_length=16, choices=FORMAT_CHOICES, default="docx")
    source_path = models.TextField(blank=True, null=True)
    stored_file = models.FileField(upload_to="documents/", blank=True, null=True)
    document_model = models.JSONField(default=default_document_model)
    editor_content = models.JSONField(default=default_editor_content)
    page_setup = models.JSONField(default=default_page_setup)
    styles_config = models.JSONField(default=default_styles_config)
    ooxml_archive_path = models.TextField(blank=True, null=True)
    word_count = models.IntegerField(default=0)
    char_count = models.IntegerField(default=0)
    paragraph_count = models.IntegerField(default=1)
    is_template = models.BooleanField(default=False)
    is_deleted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    last_opened_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return f"{self.title} ({self.id})"


def asset_upload_path(instance, filename):
    return f"assets/{instance.document_id}/{filename}"


class DocumentAsset(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name="assets")
    filename = models.CharField(max_length=255)
    mime_type = models.CharField(max_length=100, default="image/png")
    file = models.FileField(upload_to=asset_upload_path)
    width = models.IntegerField(blank=True, null=True)
    height = models.IntegerField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)


class DocumentComment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name="comments")
    author = models.CharField(max_length=120, default="Local User")
    content = models.TextField()
    anchor_text = models.TextField(blank=True, default="")
    anchor_id = models.CharField(max_length=64, blank=True, default="")
    resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at"]
