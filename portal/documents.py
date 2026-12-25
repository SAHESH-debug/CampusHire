"""Read small text-layer résumés. No Office automation or external resource loading."""

import io
import re
from zipfile import ZipFile

from defusedxml.ElementTree import fromstring
from pypdf import PdfReader

MAX_TEXT = 32000


def extract(upload):
    ext = upload.filename.lower().split(".")[-1]
    raw = upload.read(5 * 1024 * 1024 + 1)
    if len(raw) > 5 * 1024 * 1024:
        raise ValueError("Choose a file under 5 MB.")
    if ext not in ("pdf", "txt", "docx"):
        raise ValueError("Choose a PDF, DOCX or UTF-8 text file.")
    try:
        if ext == "pdf":
            reader = PdfReader(io.BytesIO(raw))
            if reader.is_encrypted or len(reader.pages) > 12:
                raise RuntimeError()
            text = "\n".join(page.extract_text() for page in reader.pages)
        elif ext == "docx":
            with ZipFile(io.BytesIO(raw)) as doc:
                if (
                    len(doc.infolist()) > 1500
                    or doc.getinfo("word/document.xml").file_size > 4_000_000
                ):
                    raise RuntimeError()
                xml = fromstring(doc.read("word/document.xml"))
                ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
                text = "\n".join(
                    "".join(t.text or "" for t in p.iter(ns + "t")) for p in xml.iter(ns + "p")
                )
        else:
            text = raw.decode("utf-8-sig")
    except Exception as exc:
        raise ValueError(
            "Could not read the document. Try a text PDF (up to 12 pages), DOCX or UTF-8 text."
        ) from exc
    text = re.sub(r"[^\S\n]+", " ", text.replace("\x00", "")).strip()
    if len(text) < 20:
        raise ValueError(
            "No usable text found. For a scan, run OCR first or paste the résumé text."
        )
    if len(text) > MAX_TEXT:
        raise ValueError("Please shorten the résumé to 32,000 characters or fewer.")
    return text
