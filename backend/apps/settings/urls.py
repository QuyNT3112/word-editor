from django.urls import path
from .views import health_check, system_settings

urlpatterns = [
    path("settings/", system_settings, name="system-settings"),
    path("health/", health_check, name="system-health"),
]
