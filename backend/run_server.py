"""Standalone entrypoint for running the Offline Word Django backend."""

import os
import sys
import traceback
from pathlib import Path


def _ensure_streams(log_dir: Path) -> None:
    """Ensure sys.stdout and sys.stderr are writable when running under --noconsole."""
    if sys.stdout is None or sys.stderr is None:
        log_dir.mkdir(parents=True, exist_ok=True)
        log_file = open(log_dir / "backend.log", "a", encoding="utf-8", buffering=1)
        if sys.stdout is None:
            sys.stdout = log_file
        if sys.stderr is None:
            sys.stderr = log_file


def main() -> None:
    """Initialize Django, run pending migrations, and start the local HTTP server."""
    if getattr(sys, "frozen", False):
        base_dir = Path(getattr(sys, "_MEIPASS", Path(sys.executable).resolve().parent))
    else:
        base_dir = Path(__file__).resolve().parent

    data_dir = Path(os.environ.get("OFFLINE_WORD_DATA_DIR") or base_dir)
    _ensure_streams(data_dir)

    if str(base_dir) not in sys.path:
        sys.path.insert(0, str(base_dir))

    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

    try:
        import django
        from django.core.management import call_command

        django.setup()
        call_command("migrate", interactive=False, verbosity=0)

        port = os.environ.get("OFFLINE_WORD_PORT", "8000")
        call_command("runserver", f"127.0.0.1:{port}", use_reloader=False, insecure=True)
    except Exception:
        traceback.print_exc()
        raise


if __name__ == "__main__":
    main()
