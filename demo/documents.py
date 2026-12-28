"""Render A4 documents in memory. Sensitive inputs arrive only by pipe."""
import sys, json, os, textwrap, secrets, datetime
from pathlib import Path
sys.path.insert(0, '.cache/pdfkit')
import pymupdf as pdf
src=json.loads(Path('demo/district.json').read_text())
args=json.load(sys.stdin)
private=Path(args['dir'])
out=private.parent/'Reports'
out.mkdir(exist_ok=True)
navy=(.045,.14,.25)
teal=(.02,.42,.43)
white=(1,1,1)
date=datetime.date.today().isoformat()
class Book:
    def __init__(self,name,title,sub,secret=False):
        self.path=(private if secret else out)/('CivicRoads_'+name+'.pdf')
        self.doc=pdf.open()
        self.secret=secret
        self.title=title
        self.new()
        self.page.draw_rect((0,65,595,330),fill=navy,color=navy)
        self.put(40,138,'CIVICROADS     /     TELANGANA',13,white)
        self.put(40,207,title,27,white)
        self.put(40,255,sub,13,white)
        self.y=389
        self.section('Medchal-Malkajgiri    /    '+date)
        self.line('Academic demonstration only. All staff accounts and service areas are fictional. Postal groups do not establish government jurisdiction.')
    def put(self,x,y,text,size=11,color=navy,font='hebo'):
        assert pdf.get_text_length(text,fontname=font,fontsize=size)+x<578 and y<832
        self.page.insert_text((x,y),text,fontsize=size,fontname=font,color=color)
    def new(self):
        self.page=self.doc.new_page(width=595,height=842)
        self.put(38,36,'CivicRoads    /    '+self.title,11)
        self.put(433,36,'CONFIDENTIAL' if self.secret else 'ACADEMIC EDITION',9,teal)
        self.page.draw_line((38,50),(555,50),color=teal,width=2)
        self.put(38,817,'LOCAL DEMONSTRATION     /     '+date,9,teal)
        self.put(495,817,'Page '+str(len(self.doc)),9)
        self.y=82
    def room(self,n):
        if self.y+n>785:self.new()
    def section(self,title):
        self.room(88)
        self.y+=9
        self.put(38,self.y,title,14,teal)
        self.y+=24
    def line(self,s,mono=False):
        for t in textwrap.wrap(s,width=76 if mono else 81,break_on_hyphens=False):
            self.room(17)
            self.put(40,self.y,t,10.5,navy,'cour' if mono else 'helv')
            self.y+=16
        self.y+=5
    def save(self,required=()):
        key=args['key'] if self.secret else ''
        if sys.argv[1]=='write':
            data=self.doc.tobytes(deflate=True,encryption=pdf.PDF_ENCRYPT_AES_256 if key else pdf.PDF_ENCRYPT_NONE,user_pw=key,owner_pw=secrets.token_urlsafe(24) if key else '')
        else:data=self.path.read_bytes()
        check=pdf.open(stream=data,filetype='pdf')
        assert bool(check.needs_pass)==self.secret
        if key:assert not check.authenticate('') and check.authenticate(key)
        assert len(check)==len(self.doc)
        pages=[p.get_text() for p in check]
        for i,page in enumerate(check):
            assert 'Page '+str(i+1) in pages[i]
            for x,y,x1,y1,*_ in page.get_text('words'):assert 0<x<x1<595 and 0<y<y1<842
            if not self.secret:page.get_pixmap(matrix=pdf.Matrix(.4,.4))
        text='\n'.join(pages)
        for token in required:assert token in text
        if sys.argv[1]=='write':
            tmp=self.path.with_suffix('.new')
            tmp.write_bytes(data)
            os.replace(tmp,self.path)
        print(self.path.name,len(check),'pages checked')
zones=args['zones']
staff=[a for z in zones for a in z['staff']]
rows=src['rows']
review=[r for r in rows if not r['offices']]
b=Book('Municipality_Directory','Municipality directory','Postal coverage and officer allocation')
b.section(f"{len(zones)} zones    /    {len(zones)} PINs    /    {len(staff)} municipal officers")
b.line(f"{len(rows)} listed village entries. {len(rows)-len(review)} supported locality matches. {len(review)} left for review. Coverage by list entry is {(1-len(review)/len(rows))*100:.1f}%. Mandal overlaps remain separate.")
b.line('District list and India Post snapshot dated 12 November 2020 for postal evidence. Verify current delivery before operational use.')
for k in ['villages','mandals','post','campus']:b.line(src[k])
b.new()
for z in zones:
    b.room(180)
    b.section(z['code']+'    /    '+z['name'])
    for r in z['rows']:b.line(r['mandal']+'   /   '+r['village']+'   /   '+', '.join(o['name'] for o in r['offices']))
    for a in z['staff']:b.line(a['employeeId']+'    '+a['name'],True)
b.new()
b.section('Review queue   /   mandal and village')
b.line('Missing, ambiguous or unmatched postal evidence. Do not infer delivery from proximity.')
for r in review:b.line(r['mandal']+'   /   '+r['village'])
b.save([a['employeeId'] for a in staff]+[r['village'] for r in rows])
b=Book('Officer_Credentials','Staff credentials','CONFIDENTIAL    /    Local access only',True)
b.section('Sign in')
b.line('Open the URL shown for the account. Enter the email and initial password exactly. Change the password in Profile and sign out after use. Changed passwords supersede this document. Never share this file, even during a presentation.')
b.line('Use independent browser profiles for simultaneous logins. Engineers are directory records only.')
b.new()
b.section('Quick access    /    administrator and college officers')
for a in [args['admin']]+sorted(staff,key=lambda a:a['pin']!='501401'):
    b.room(157)
    z=next((z for z in zones if z['pin']==a['pin']),None)
    b.section(a['name']+'    /    '+a['employeeId']+'    /    Active')
    b.line(z['code']+'   '+z['name']+'   /   PIN '+a['pin'] if z else 'Administrator    /    All demonstration zones')
    b.line(args.get('origin','http://127.0.0.1:5191')+'/'+a['role'].lower()+'/login')
    b.line('Email     '+a['email'],True)
    b.line('Initial   '+(a['password'] or '[changed - use current password]'),True)
b.save([v for a in [args['admin']]+staff for v in [a['email'],a['password'],a['employeeId']] if v])
for file,title,name in [('FINAL_PROJECT_REPORT','Project completion report','Project_Completion_Report'),('DEMO_SETUP','Demonstration guide','Demonstration_Guide'),('DEMO_TESTS','Final testing report','Final_Testing_Report')]:
    path=Path('docs/testing') / (file+'.md')
    if path.exists():
        b=Book(name,title,'CivicRoads    /    Pothole reporting and repair')
        for line in path.read_text(encoding='utf8').splitlines()[1:]:
            if line.startswith('#'):b.section(line.strip('# '))
            elif line:b.line(line.replace(chr(96),''))
        b.save()
