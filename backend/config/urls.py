from django.conf import settings
from django.conf.urls.static import static
from django.urls import include, path

urlpatterns = [
    path("api/documents/", include("apps.documents.urls")),
    path("api/pdf/", include("apps.pdf_engine.urls")),
    path("api/files/", include("apps.file_manager.urls")),
    path("api/system/", include("apps.settings.urls")),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
