from django.urls import path
from .views import open_pdf, pdf_detail, pdf_page, pdf_search, pdf_thumbnail

urlpatterns = [
    path("open/", open_pdf, name="pdf-open"),
    path("<uuid:pdf_id>/", pdf_detail, name="pdf-detail"),
    path("<uuid:pdf_id>/pages/<int:page_num>/", pdf_page, name="pdf-page"),
    path("<uuid:pdf_id>/thumbnail/<int:page_num>/", pdf_thumbnail, name="pdf-thumbnail"),
    path("<uuid:pdf_id>/search/", pdf_search, name="pdf-search"),
]
