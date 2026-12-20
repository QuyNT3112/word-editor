from django.urls import path
from .views import browse_files, file_metadata

urlpatterns = [
    path("browse/", browse_files, name="files-browse"),
    path("metadata/", file_metadata, name="files-metadata"),
]
