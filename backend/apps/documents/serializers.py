from rest_framework import serializers
from .models import Document, DocumentAsset, DocumentComment


class DocumentCommentSerializer(serializers.ModelSerializer):
    class Meta:
        model = DocumentComment
        fields = [
            "id",
            "author",
            "content",
            "anchor_text",
            "anchor_id",
            "resolved",
            "created_at",
            "updated_at",
        ]


class DocumentAssetSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = DocumentAsset
        fields = ["id", "filename", "mime_type", "url", "width", "height", "created_at"]

    def get_url(self, obj):
        return obj.file.url if obj.file else ""


class DocumentListSerializer(serializers.ModelSerializer):
    class Meta:
        model = Document
        fields = [
            "id",
            "title",
            "file_format",
            "source_path",
            "word_count",
            "char_count",
            "paragraph_count",
            "is_template",
            "created_at",
            "updated_at",
            "last_opened_at",
        ]


class DocumentDetailSerializer(serializers.ModelSerializer):
    comments = DocumentCommentSerializer(many=True, read_only=True)
    assets = DocumentAssetSerializer(many=True, read_only=True)

    class Meta:
        model = Document
        fields = [
            "id",
            "title",
            "file_format",
            "source_path",
            "document_model",
            "editor_content",
            "page_setup",
            "styles_config",
            "word_count",
            "char_count",
            "paragraph_count",
            "is_template",
            "comments",
            "assets",
            "created_at",
            "updated_at",
            "last_opened_at",
        ]
