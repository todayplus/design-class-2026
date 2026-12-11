"""물품목록 PDF(지식재산처 고시 제2026-23호)의 Type1 글꼴 glyph 이름 gNNNN → uniXXXX.
글꼴 계열마다 GID 배치가 달라 BaseFont 별로 오프셋을 둔다(글리프 그림으로 확인)."""
import pypdf, re, collections, sys
from pypdf.generic import NameObject, ArrayObject
KOPUB=dict(asc=29, hg=5607, sym={111:0xB7,145:0x153,272:0x201C,273:0x201D,549:0x2605,576:0x300C,577:0x300D,846:0xB7,
  1261:0x5177,1570:0x5668,1705:0x58FD,1857:0x5BA4,2477:0x64CD,2664:0x66F8,3588:0x7528,3817:0x796D,4321:0x8235,4390:0x8336,4614:0x8863,5040:0x9053,5105:0x9152})
FAM={'TTF41DBB82':dict(asc=-3,hg=4542,sym={16088:0xB7}),
     'TT2F91DCC6':dict(asc=-3,hg=4536,sym={}),
     'TT399EC4AD':dict(asc=31,hg=97,sym={11282:0xB7,11720:0x2605}),
     'TTF97B79EF':dict(asc=None,hg=None,sym={71:0x20,51063:0xE8,51064:0xE9,51072:0xF1,57265:0x25CF,57267:0x2022,57994:0xB7}),
     'TTBC756F71':dict(asc=29,hg=5607,sym={1:0x20})}
def fam(bf):
    for k,v in FAM.items():
        if k in bf: return v
    return KOPUB
def g2u(F,g):
    if g in F['sym']: return F['sym'][g]
    if F['asc'] is not None and 1<=g<=95+ (5 if F['asc']<0 else 0) and 32<=g+F['asc']<=126: return g+F['asc']
    if F['hg'] is not None and F['hg']<=g<=F['hg']+11171: return 0xAC00+g-F['hg']
    return None
SRC=sys.argv[1] if len(sys.argv)>1 else 'list.pdf'
r=pypdf.PdfReader(SRC); w=pypdf.PdfWriter(clone_from=r)
unk=collections.Counter(); done=set()
for p in w.pages:
    for k,fr in p.get('/Resources',{}).get('/Font',{}).items():
        f=fr.get_object()
        if id(f) in done: continue
        done.add(id(f)); enc=f.get('/Encoding')
        if enc is None or not hasattr(enc.get_object(),'get'): continue
        enc=enc.get_object(); d=enc.get('/Differences')
        if not d: continue
        bf=str(f.get('/BaseFont')); F=fam(bf); new=[]
        for x in d:
            m=re.fullmatch(r'/g(\d+)',x) if isinstance(x,NameObject) else None
            if m:
                g=int(m.group(1)); u=g2u(F,g)
                if u is None: unk[(bf.split('+')[-1],g)]+=1; u=0xF0000+g
                x=NameObject('/u%05X'%u if u>0xFFFF else '/uni%04X'%u)
            new.append(x)
        enc[NameObject('/Differences')]=ArrayObject(new)
w.write('fixed.pdf'); print('unknown',sorted(unk))
