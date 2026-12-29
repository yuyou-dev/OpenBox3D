"""Check a saved L1 orientation proof without importing the application.

Reproduction fixture: new RLB, default dimensions + both liners + three cells,
"Add orientation proof". Supply directories or browser-exported ZIPs from ONE
revision. Requires pypdf and ezdxf. Optional preview rendering uses pdftoppm.
"""
from collections import Counter, defaultdict
from hashlib import sha256
from io import BytesIO
from math import hypot
from pathlib import Path
import argparse
import json
import subprocess
import xml.etree.ElementTree as XML
import zipfile

from pypdf import PdfReader, apply_configuration
import ezdxf

# Reference mm, independently transcribed/derived. See the RLB audit.
PAPER = {'lid-wrap': (321,271), 'base-wrap': (404,354),
         'lid-liner': (205,155), 'base-liner': (198,148)}
BOARD = [(204,154)]+[(204,80)]*2+[(150,80)]*2+[(211,161)]+[(211,35)]*2+[(157,35)]*2
INSERT = [(198,148)]+[(198,32.5)]*2+[(143,32.5)]*3+[(80.01,32.5)]
PPI = 300
BLEED = 3


def files_from(inputs):
    for src in inputs:
        for path in (src.rglob('*') if src.is_dir() else [src]):
            if not path.is_file():
                continue
            if path.suffix.lower()=='.zip':
                with zipfile.ZipFile(path) as archive:
                    for item in archive.infolist():
                        if not item.is_dir():
                            yield Path(item.filename).name, archive.read(item)
            else:
                yield path.name, path.read_bytes()


def check_board(data, expected=None):
    expected = BOARD+INSERT if expected is None else expected
    # ASCII DXF. Check the actual cut graph and units, ignoring entity order.
    from io import StringIO
    assert b'DRAFT_UNVERIFIED' in data
    drawing=ezdxf.read(StringIO(data.decode('ascii')))
    assert drawing.units==4
    graph=defaultdict(set)
    entities=list(drawing.modelspace())
    assert len(entities)==4*len(expected)
    for e in entities:
        assert (e.dxftype(),e.dxf.layer)==('LINE','CUT')
        a,b=tuple(e.dxf.start),tuple(e.dxf.end)
        assert a[2]==b[2]==0 and (a[0]==b[0])!=(a[1]==b[1])
        graph[a].add(b)
        graph[b].add(a)
    assert all(len(v)==2 for v in graph.values())
    rectangles=[]
    while graph:
        stack=[next(iter(graph))]
        seen=set()
        while stack:
            pt=stack.pop()
            if pt in graph:
                seen.add(pt)
                stack.extend(graph.pop(pt))
        assert len(seen)==4
        x,y,_=zip(*seen)
        rectangles.append((round(max(x)-min(x),5),round(max(y)-min(y),5)))
    assert Counter(rectangles)==Counter((round(w,5),round(h,5)) for w,h in expected), rectangles
    return sorted(rectangles)


def check_paper_svg(data, part):
    svg=XML.fromstring(data)
    w,h=PAPER[part['id']]
    assert [float(svg.get(k).removesuffix('mm')) for k in ('width','height')]==[w,h]
    assert 'DRAFT_UNVERIFIED' in svg.findtext('{*}title')
    if part['kind']=='liner':
        assert svg.find('{*}rect') is not None
        return [(0,0),(w,0),(w,h),(0,h)]
    outline=svg.find('{*}polygon')
    pts=[tuple(map(float,t.split(','))) for t in outline.get('points').split()]
    assert len(pts)==36 and [list(p) for p in pts]==part['outline']
    assert svg.find('{*}path').get('d').count('M')==16
    assert (part['innerReturnMm'],part['tabMm'])==(16,12.7)
    # Opposing front/back walls, four 45 degree reliefs and no extra rectangles.
    edges=[(abs(a-c),abs(b-d)) for (a,b),(c,d) in zip(pts,pts[1:]+pts[:1])]
    assert [(round(x,4),round(y,4)) for x,y in edges if min(x,y)>.001]==[(12.7,12.7)]*4
    assert svg.find('{*}rect') is None
    return pts


def read_arrows(key, ink, regions=None):
    # Centres and clockwise rotations are fixed from the published size,
    # the target reading convention and this test card. Work in physical mm.
    regions = regions or {
        'lid-wrap': [('top',173.16,135.5,0,19),('front',164.72,234.5,0,10),
                     ('back',156.28,36.5,180,10),('left',36.5,138.72,90,10),
                     ('right',284.5,132.28,-90,10)],
        'base-wrap':[('bottom',214.24,177,0,19),('front',206.08,76.5,0,10),
                     ('back',197.92,277.5,180,10),('left',76.5,173.92,-90,10),
                     ('right',327.5,180.08,90,10)],
        'lid-liner':[('inside',102.5,77.5,0,13)],
        'base-liner':[('inside',99,74,0,13)]
    }
    result = {}
    for face,x,y,angle,size in regions[key]:
        ax,ay = {0:(1,0),90:(0,1),180:(-1,0),-90:(0,-1)}[angle]
        # Scan from the right in reading coordinates. The rightmost mark is
        # an upward arrow, with a wide head and a single narrow vertical stem.
        columns = []
        for i in range(round(size*30), 0, -1):
            column = set()
            for j in range(-round(size*10),round(size*10)):
                k = ink(x+(i*ax-j*ay)/10, y+(j*ax+i*ay)/10)[3]
                if (k>100 if key.endswith('liner') else k<65):
                    column.add(j)
            if column:
                columns.append(column)
            elif columns:
                break
        assert columns, (key,face,'missing arrow')
        marks = set.union(*columns)
        height = max(marks)-min(marks)+1
        assert 7*size<height<14*size and 2*size<len(columns)<6*size,(key,face,'arrow shape')
        spans = []
        for j in range(min(marks),max(marks)+1):
            row=[i for i,c in enumerate(columns) if j in c]
            spans.append(max(row)-min(row)+1 if row else 0)
        assert max(spans[:height//2])>.85*len(columns), (key,face,'arrow head')
        assert 0<spans[height*3//4]<.45*len(columns), (key,face,'arrow stem')
        result[face]=angle
    return result


def check_pdf(data,key,outline,*,paper=PAPER,regions=None,header_mm=0,check_bands=None):
    doc=PdfReader(BytesIO(data))
    assert len(doc.pages)==1 and 'DRAFT_UNVERIFIED' in doc.metadata.title
    page=doc.pages[0]
    assert not page.rotation and page.user_unit==1
    assert '/OutputIntents' not in doc.trailer['/Root']
    assert '/ColorSpace' not in page['/Resources']
    box=list(map(float,page.mediabox))
    media=list(map(float,page.bleedbox))
    assert box[:3]==media[:3] and media[:2]==[0,0]
    assert list(map(float,page.cropbox))==box
    assert abs((box[3]-media[3])*25.4/72-header_mm)<.005
    trim=list(map(float,page.trimbox))
    mm=lambda n:n*25.4/72
    size=[mm(trim[2]-trim[0]), mm(trim[3]-trim[1])]
    insets=[mm(abs(a-b)) for a,b in zip(media,trim)]
    width,height=paper[key]
    assert max(abs(a-b) for a,b in zip(size,paper[key]))<.005
    assert max(abs(v-BLEED) for v in insets)<.005
    images=list(page['/Resources']['/XObject'].get_object().values())
    assert len(images)==1
    image=images[0].get_object()
    assert image['/ColorSpace']=='/DeviceCMYK' and image['/BitsPerComponent']==8
    w,h=image['/Width'],image['/Height']
    dpi=[w*72/media[2],h*72/media[3]]
    assert max(abs(v-PPI) for v in dpi)<.18
    ops=page.get_contents().operations
    assert [op for _,op in ops][:4]==[b'q',b'cm',b'Do',b'Q']
    assert list(map(float,ops[1][0]))==[media[2],0,0,media[3],0,0]
    assert not any(op in (b'S',b's',b'B',b'b',b'SCN') for _,op in ops)
    # The 410 × 360 mm CMYK raster exceeds the library's default 75 MB.
    # Validate dimensions above and cap this one decode to the exact byte count.
    with apply_configuration(zlib_maximum_output_length=4*w*h+1):
        raw=image.get_data()
    assert len(raw)==4*w*h
    def ink(x,y):
        i=int((x+BLEED)*w/(width+2*BLEED))
        j=int((y+BLEED)*h/(height+2*BLEED))
        assert 0<=i<w and 0<=j<h
        offset=4*(j*w+i)
        return raw[offset:offset+4]
    # Sample ink normal to each cut edge, including re-entrant reliefs.
    edges=list(zip(outline,outline[1:]+outline[:1]))
    assert sum(x*Y-y*X for (x,y),(X,Y) in edges)>0
    samples=0
    for (x,y),(X,Y) in edges:
        dx,dy=X-x,Y-y
        length=hypot(dx,dy)
        for along in (.12,.5,.88):
            for out in (.2,1.5,2.85):
                assert any(ink(x+dx*along+dy*out/length,y+dy*along-dx*out/length)),(key,x,y,along,out)
                samples+=1
    if header_mm:
        assert 'L1 PROOF ONLY - DO NOT PRINT' in page.extract_text()
        [origin]=[args for args,op in ops if op==b'Td']
        assert media[3]<float(origin[1])<box[3]-8
    if check_bands:
        check_bands(key,ink)
    elif key.endswith('wrap'):
        assert 'DO NOT PRINT' in page.extract_text()
        assert not any(ink(10,10))
        # Both wraps use the same centre datum, even though the lid is wider.
        band=width/2-71.4
        for offset,span in ((71.4,13.668),(59.16,3.06)):
            centre=width/2-offset
            step=(width+2*BLEED)/w
            for sign in (-1,1):
                edge=centre+sign*span/2
                assert ink(edge-sign*step,.5)==ink(centre,.5)
                assert ink(edge+sign*step,.5)!=ink(centre,.5)
        colours=[ink(band,y) for y in (.5,height*.25,height*.5,height*.75,height-.5)]
        assert len(set(colours))==1 and colours[0]!=ink(width/2,.5),key
    return {'trimMm':size,'insetsMm':insets,'ppi':dpi,'pixels':[w,h],
            'inkSamples':samples,'readingDegrees':read_arrows(key,ink,regions),'sha256':sha256(data).hexdigest()}

def main():
    if not __debug__:
        raise RuntimeError('Enable assertions for review')
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('files',type=Path,nargs='+')
    parser.add_argument('--render',type=Path)
    args=parser.parse_args()
    files=list(files_from(args.files))
    def one(suffix, key=''):
        results=[data for name,data in files if key in name and name.endswith(suffix)]
        assert len(results)==1,(key,suffix,len(results))
        return results[0]
    manifest=json.loads(one('production-DRAFT_UNVERIFIED.json'))
    assert manifest['productionStatus']=='DRAFT_UNVERIFIED'
    assert manifest['productionAllowed'] is False and manifest['proofOnly'] is True
    assert manifest['fit']['stackMeasured'] is False and manifest['unit']=='mm'
    assert [(b['w'],b['h']) for b in manifest['boards']]==BOARD
    assert sorted((p['w'],p['h']) for p in manifest['parts'] if p['kind']=='insert')==sorted(INSERT)
    reports=[json.loads(v) for k,v in files if k.endswith('delivery-unverified.json')]
    assert reports and all(r['projectId']==manifest['projectId'] for r in reports)
    assert len({r.get('revision') for r in reports})==1
    for report in reports:
        gate=report['outputPolicy']
        assert gate['proofOnly'] and gate['productionAllowed'] is False
        assert not gate['separations'] and gate['pdfModes']==['rgb']
    result={'productionAllowed':False,'projectId':manifest['projectId'],'revision':reports[0].get('revision'),
            'diagnostics':len(reports),'papers':{}}
    for part in manifest['parts']:
        if part['kind']=='insert':
            continue
        key=part['id']
        outline=check_paper_svg(one('blank-reference.svg',key),part)
        pdf=one('CMYK.pdf',key)
        result['papers'][key]=check_pdf(pdf,key,outline)
        if args.render:
            args.render.mkdir(parents=True,exist_ok=True)
            subprocess.run(['pdftoppm','-scale-to','860','-singlefile','-png','-',str(args.render/key)],
                           input=pdf,check=True)
    assert result['papers'].keys()==PAPER.keys()
    result['cutRectanglesMm']=check_board(one('.dxf'))
    rgb=PdfReader(BytesIO(one('review_RGB_DRAFT_UNVERIFIED.pdf')))
    assert len(rgb.pages)==1 and 'L1 PROOF ONLY / NOT FOR PRODUCTION' in rgb.pages[0].extract_text()
    assert '/ColorSpace' not in rgb.pages[0]['/Resources']
    result['reviewPages']=len(rgb.pages)
    print(json.dumps(result, indent=2))


if __name__=='__main__':
    main()
