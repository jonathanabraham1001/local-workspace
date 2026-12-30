from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from xml.etree import ElementTree as ET
import sys
root = Path(sys.argv[1])
file = root / "Chess.docx"
types = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
rels = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
doc = f'<w:document xmlns:w="{ns}"><w:body><w:p><w:pPr><w:spacing w:after="420"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Georgia"/><w:color w:val="19483D"/><w:spacing w:val="64"/><w:sz w:val="38"/></w:rPr><w:t>THE OPENING</w:t></w:r></w:p><w:tbl><w:tblPr><w:tblW w:w="8960" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+8*'<w:gridCol w:w="1120"/>'+'</w:tblGrid>'
for r, row in enumerate(['♜♞♝♛♚♝♞♜','♟'*8]+[' '*8]*4+['♟'*8,'♜♞♝♛♚♝♞♜']):
    doc+='<w:tr><w:trPr><w:trHeight w:val="1120" w:hRule="exact"/></w:trPr>'
    for c,piece in enumerate(row):
        tile=['E4CBA0','538071'][(r+c)%2]
        color='182420' if r<2 else 'FFFDF2'
        doc+=f'<w:tc><w:tcPr><w:tcW w:w="1120" w:type="dxa"/><w:shd w:val="clear" w:fill="{tile}"/><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr>'
        if piece!=' ':
            doc+=f'<w:r><w:rPr><w:rFonts w:ascii="Segoe UI Symbol" w:hAnsi="Segoe UI Symbol"/><w:shadow/><w:color w:val="{color}"/><w:sz w:val="72"/></w:rPr><w:t>{piece}</w:t></w:r>'
        doc+='</w:p></w:tc>'
    doc+='</w:tr>'
doc+='</w:tbl><w:p/><w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="2040" w:left="1440" w:right="1440" w:bottom="1440"/></w:sectPr></w:body></w:document>'
with ZipFile(file,'x',ZIP_DEFLATED) as z:
    for name,xml in [('[Content_Types].xml',types),('_rels/.rels',rels),('word/document.xml',doc)]:
        ET.fromstring(xml)
        z.writestr(name,xml.encode())
with ZipFile(file) as z:
    tree=ET.fromstring(z.read('word/document.xml'))
    assert len(tree.findall('.//{'+ns+'}tc'))==64 and len(tree.findall('.//{'+ns+'}shadow'))==32
(root/'verified.txt').write_text('PASS')
