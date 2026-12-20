from datetime import datetime, timezone
from pathlib import Path
from django.conf import settings
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

SUPPORTED_EXTENSIONS = {".docx", ".pdf", ".txt", ".rtf", ".html", ".htm", ".odt"}


def is_path_allowed(target: Path) -> bool:
    try:
        resolved = target.resolve()
    except OSError:
        return False
    for root in settings.ALLOWED_BROWSE_ROOTS:
        try:
            resolved.relative_to(root.resolve())
            return True
        except ValueError:
            continue
    return False


@api_view(["GET"])
def browse_files(request):
    raw_path = request.query_params.get("path", "")
    if not raw_path:
        target = Path.home() / "Documents"
        if not target.exists():
            target = Path.home()
    else:
        target = Path(raw_path)

    if not is_path_allowed(target):
        return Response(
            {"error": "Access denied: path is outside allowed local directories."},
            status=status.HTTP_403_FORBIDDEN,
        )

    resolved = target.resolve()
    if not resolved.exists() or not resolved.is_dir():
        return Response({"error": "Directory not found."}, status=status.HTTP_404_NOT_FOUND)

    entries = []
    try:
        for item in sorted(resolved.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower())):
            if item.name.startswith("."):
                continue
            try:
                stat = item.stat()
                is_dir = item.is_dir()
                ext = item.suffix.lower() if not is_dir else ""
                if not is_dir and ext not in SUPPORTED_EXTENSIONS:
                    continue
                entries.append(
                    {
                        "name": item.name,
                        "path": str(item),
                        "is_dir": is_dir,
                        "extension": ext,
                        "size": 0 if is_dir else stat.st_size,
                        "modified_at": datetime.fromtimestamp(
                            stat.st_mtime, tz=timezone.utc
                        ).isoformat(),
                    }
                )
            except OSError:
                continue
    except PermissionError:
        return Response(
            {"error": "Permission denied reading directory."},
            status=status.HTTP_403_FORBIDDEN,
        )

    parent = str(resolved.parent) if resolved.parent != resolved and is_path_allowed(resolved.parent) else None

    return Response(
        {
            "current_path": str(resolved),
            "parent_path": parent,
            "entries": entries[:300],
        }
    )


@api_view(["GET"])
def file_metadata(request):
    raw_path = request.query_params.get("path", "")
    if not raw_path:
        return Response({"error": "Missing path parameter."}, status=status.HTTP_400_BAD_REQUEST)
    target = Path(raw_path)
    if not is_path_allowed(target):
        return Response({"error": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
    resolved = target.resolve()
    if not resolved.exists() or not resolved.is_file():
        return Response({"error": "File not found."}, status=status.HTTP_404_NOT_FOUND)

    stat = resolved.stat()
    return Response(
        {
            "name": resolved.name,
            "path": str(resolved),
            "extension": resolved.suffix.lower(),
            "size": stat.st_size,
            "modified_at": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
        }
    )
