import shutil
import zipfile
from pathlib import Path
from django.conf import settings
from lxml import etree

KNOWN_STANDARD_PARTS = {
    "[Content_Types].xml",
    "_rels/.rels",
    "word/document.xml",
    "word/_rels/document.xml.rels",
    "word/styles.xml",
    "word/numbering.xml",
    "word/fontTable.xml",
    "word/settings.xml",
    "word/webSettings.xml",
    "word/footnotes.xml",
    "word/endnotes.xml",
    "word/comments.xml",
}


class OoxmlCompatibilityLayer:
    @staticmethod
    def archive_dir() -> Path:
        p = Path(settings.MEDIA_ROOT) / "ooxml_archives"
        p.mkdir(parents=True, exist_ok=True)
        return p

    @classmethod
    def store_original_archive(cls, doc_id: str, source_bytes: bytes) -> tuple[str, list[str]]:
        archive_path = cls.archive_dir() / f"{doc_id}.docx"
        archive_path.write_bytes(source_bytes)
        unparsed_parts = []
        try:
            with zipfile.ZipFile(archive_path, "r") as zf:
                for name in zf.namelist():
                    if (
                        name not in KNOWN_STANDARD_PARTS
                        and not name.startswith("word/media/")
                        and not name.startswith("word/header")
                        and not name.startswith("word/footer")
                    ):
                        unparsed_parts.append(name)
        except zipfile.BadZipFile:
            pass
        return str(archive_path), unparsed_parts

    @staticmethod
    def merge_preserved_parts(original_archive_path: str | None, exported_path: str) -> None:
        """
        Copies non-conflicting custom parts (e.g. customXml/*, docProps/*, word/theme/*)
        from the original DOCX into the exported DOCX if not already present.
        """
        if not original_archive_path or not Path(original_archive_path).exists():
            return
        try:
            with zipfile.ZipFile(original_archive_path, "r") as orig_zf:
                orig_names = set(orig_zf.namelist())
                custom_parts = [
                    n for n in orig_names
                    if n.startswith("customXml/") or n.startswith("word/theme/")
                ]
                if not custom_parts:
                    return

                temp_path = Path(exported_path).with_suffix(".tmp.docx")
                with zipfile.ZipFile(exported_path, "r") as exp_zf:
                    exp_names = set(exp_zf.namelist())
                    with zipfile.ZipFile(temp_path, "w", zipfile.ZIP_DEFLATED) as out_zf:
                        for item in exp_zf.infolist():
                            out_zf.writestr(item, exp_zf.read(item.filename))
                        for part in custom_parts:
                            if part not in exp_names:
                                out_zf.writestr(part, orig_zf.read(part))
                shutil.move(str(temp_path), exported_path)
        except Exception:
            # Never corrupt the exported DOCX if preservation merge fails
            pass

    @staticmethod
    def verify_docx_integrity(docx_path: str) -> dict:
        errors = []
        if not Path(docx_path).exists():
            return {"valid": False, "errors": ["Exported file does not exist."]}

        try:
            with zipfile.ZipFile(docx_path, "r") as zf:
                bad_file = zf.testzip()
                if bad_file is not None:
                    errors.append(f"Corrupted ZIP entry: {bad_file}")
                names = set(zf.namelist())
                for required in ("[Content_Types].xml", "word/document.xml"):
                    if required not in names:
                        errors.append(f"Missing required OOXML part: {required}")
                for xml_name in names:
                    if xml_name.endswith(".xml") or xml_name.endswith(".rels"):
                        try:
                            etree.fromstring(zf.read(xml_name))
                        except etree.XMLSyntaxError as exc:
                            errors.append(f"Invalid XML in {xml_name}: {exc}")
        except zipfile.BadZipFile as exc:
            errors.append(f"Invalid ZIP archive: {exc}")

        return {"valid": len(errors) == 0, "errors": errors}
