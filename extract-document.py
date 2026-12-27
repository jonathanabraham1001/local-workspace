import json
import pathlib
import sys
import zipfile
import xml.etree.ElementTree as ET

source = pathlib.Path(sys.argv[1])
suffix = source.suffix.lower()
limit = 24000
if suffix == ".pdf":
    sys.path.insert(0, str(pathlib.Path(__file__).parent / "state" / "python-deps"))
    from pypdf import PdfReader
    reader = PdfReader(source)
    if reader.is_encrypted:
        raise ValueError("Encrypted PDFs require manual decryption.")
    parts = []
    for page in reader.pages[:30]:
        parts.append(page.extract_text() or "")
        if sum(map(len, parts)) >= limit:
            break
    text = "\n\n".join(parts)
elif suffix == ".docx":
    with zipfile.ZipFile(source) as archive:
        entry = archive.getinfo("word/document.xml")
        if entry.file_size > 4_000_000:
            raise ValueError("Document text is too large.")
        document = ET.fromstring(archive.read(entry))
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    text = "\n".join("".join(node.itertext()) for node in document.findall(".//w:t", ns))
else:
    text = source.read_text(encoding="utf-8-sig", errors="replace")
print(json.dumps({"text": text[:limit], "truncated": len(text) > limit}, ensure_ascii=True))
