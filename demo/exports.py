from pathlib import Path
import sys, re, csv
sys.path[:0]=['.cache/pdfkit','.cache/acceptance/readers']
import pymupdf,openpyxl
d=Path('.cache')
rows=list(csv.reader((d/'demo-admin.csv').read_text(encoding='utf-8-sig').splitlines()))
codes={r[0] for r in rows if r and re.fullmatch('CR-[0-9]{8}',r[0])}
assert len(codes)>0
for role in ['admin','officer','receipt']:
    base=d/('demo-'+role)
    text=' '.join(p.get_text() for p in pymupdf.open(base.with_suffix('.pdf')))
    assert any(c in text for c in codes)
    if role=='receipt':continue
    wb=openpyxl.load_workbook(base.with_suffix('.xlsx'),read_only=True,data_only=True)
    cells=' '.join(str(c) for sheet in wb for row in sheet.values for c in row if c is not None)
    a={c for c in codes if c in text}
    b={c for c in codes if c in cells}
    assert a==b and (a==codes if role=='admin' else len(a)<len(codes))
    print(role,len(a),'records matched PDF and Excel')
    if role=='admin':
        total=re.search(r'recorded ([0-9,.]+)',str(rows)).group(1)
        assert total in text and total in cells
        print('Recorded INR',total)
