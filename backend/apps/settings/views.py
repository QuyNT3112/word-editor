import os
import shutil
from pathlib import Path
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .models import AppSetting

DEFAULT_SETTINGS = {
    "author_name": "Local User",
    "autosave_interval_ms": 5000,
    "default_paper_size": "A4",
    "default_font_family": "Calibri",
    "default_font_size": "11pt",
    "show_ruler": True,
    "show_navigation_pane": True,
    "spellcheck_enabled": True,
}


def find_libreoffice() -> str | None:
    found = shutil.which("soffice")
    if found:
        return found
    candidates = [
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
    ]
    for path in candidates:
        if os.path.exists(path):
            return path
    return None


def find_tesseract() -> str | None:
    found = shutil.which("tesseract")
    if found:
        return found
    candidates = [
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
    ]
    for path in candidates:
        if os.path.exists(path):
            return path
    return None


def list_local_fonts() -> list[str]:
    base_fonts = [
        "Calibri",
        "Aptos",
        "Arial",
        "Times New Roman",
        "Cambria",
        "Georgia",
        "Verdana",
        "Tahoma",
        "Segoe UI",
        "Consolas",
        "Courier New",
    ]
    fonts_dir = Path(r"C:\Windows\Fonts")
    if fonts_dir.exists():
        # Include common Vietnamese-friendly fonts if present on disk
        extra_map = {
            "times.ttf": "Times New Roman",
            "arial.ttf": "Arial",
            "calibri.ttf": "Calibri",
            "segoeui.ttf": "Segoe UI",
            "tahoma.ttf": "Tahoma",
            "verdana.ttf": "Verdana",
            "cambria.ttc": "Cambria",
            "georgia.ttf": "Georgia",
            "consola.ttf": "Consolas",
        }
        for fname, display in extra_map.items():
            if (fonts_dir / fname).exists() and display not in base_fonts:
                base_fonts.append(display)
    return base_fonts


@api_view(["GET", "PATCH"])
def system_settings(request):
    if request.method == "PATCH":
        for key, value in request.data.items():
            if key in DEFAULT_SETTINGS or key.startswith("custom_"):
                AppSetting.objects.update_or_create(key=key, defaults={"value": value})

    stored = {s.key: s.value for s in AppSetting.objects.all()}
    merged = {**DEFAULT_SETTINGS, **stored}

    soffice_path = find_libreoffice()
    tesseract_path = find_tesseract()

    return Response(
        {
            "settings": merged,
            "capabilities": {
                "offline_mode": True,
                "libreoffice_available": bool(soffice_path),
                "libreoffice_path": soffice_path,
                "tesseract_available": bool(tesseract_path),
                "tesseract_path": tesseract_path,
                "installed_fonts": list_local_fonts(),
            },
        }
    )


@api_view(["GET"])
def health_check(request):
    return Response({"status": "ok", "offline": True, "service": "offline-word-backend"})
