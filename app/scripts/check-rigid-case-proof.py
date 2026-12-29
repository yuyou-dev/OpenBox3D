"""Read the actual RDR & RBM L1 downloads, independently of the app.

New 6x4x2 in case, optional base liner & three cells, add proof, save,
download engineering file and three ZIPs per case from that same revision.
Name them rdr.boxproj, rdr-{paper,dxf,rgb}.zip, rbm.boxproj, rbm-*.zip.
Requires Python 3.10+, pypdf, ezdxf. Optional --render uses Poppler.
"""
from collections import Counter
from io import BytesIO
from pathlib import Path
import argparse
import json
import runpy
import subprocess
import xml.etree.ElementTree as XML

reader = runpy.run_path(str(Path(__file__).with_name('check-rlb-proof.py')))
TRAY = [(156.4,105.6)]+[(156.4,50.8)]*2+[(101.6,50.8)]*2
SHELL = {
    'rdr': [(111.2,156.4),(54.4,156.4)]*2,
    'rbm': [(159.575,d) for d in (107.1875,54.8,107.1875,52.8)]
}
INSERT = [(150.4,99.6)]+[(150.4,32.5)]*2+[(94.6,32.5)]*3+[(60.018,32.5)]
PAPERS = {
    'rdr': {'sleeve-wrap': (351.9,192.4),'base-wrap': (298,247.2),'base-liner': (99.6,150.4)},
    'rbm': {'case-wrap': (195.575,369.975),'case-liner': (153.225,327.625),
            'base-wrap': (298,247.2),'base-liner': (150.4,99.6)}
}
# Fixed reading frames on the printed side, not taken from the generated files.
REGIONS = {
    'rdr': {
        'sleeve-wrap': [('left',29.2,99.328,90,10),('top',120.672,96.2,0,10.12),
                        ('right',198.8,93.072,-90,10),('bottom',276.928,96.2,180,10.12)],
        'base-wrap': [('bottom',149,129.936,90,9.56),('left',152.128,44.4,0,10),
                      ('right',145.872,202.8,180,10),('back',44.4,121.488,-90,10),
                      ('front',253.6,125.712,90,10)],
        'base-liner': [('inside',49.8,75.2,0,99.6/9)]},
    'rbm': {
        'case-wrap': [('flap',107.362,44.4,180,10),('lid',107.362,128.39375,180,14.9575),
                      ('spine',88.213,213.3875,0,10),('bottom',107.362,298.38125,180,14.9575)],
        'case-liner': [('inside',76.6125,107.21875,0,13)],
        'base-wrap': [('front',152.128,44.4,0,10),('left',44.4,121.488,-90,10),
                      ('right',253.6,125.712,90,10)],
        'base-liner': [('inside',75.2,49.8,0,13)]}
}
MARKS = {'case-wrap': [(57.89375,28.16,6.35),(137.68125,28.16,6.35)],
         'base-wrap': [(109.10625,60.64,6.35),(188.89375,60.64,6.35)]}


def close(values, target):
    assert len(values)==len(target) and all(abs(v-t)<.00001 for v,t in zip(values,target)), (values,target)


def svg_outline(data,code,part):
    svg=XML.fromstring(data)
    key=part['id']
    w,h=PAPERS[code][key]
    close([float(svg.get(k).removesuffix('mm')) for k in ('width','height')],[w,h])
    assert 'DRAFT_UNVERIFIED' in svg.findtext('{*}title')
    circles=svg.findall('{*}circle')
    expected=MARKS.get(key,[]) if code=='rbm' else []
    assert len(circles)==len(expected)
    for circle,point in zip(circles,expected):
        close([float(circle.get(k)) for k in ('cx','cy','r')],point)
        assert 'DO NOT CUT' in circle.findtext('{*}title') and circle.get('stroke-dasharray')
    refs=svg.find('{*}path')
    assert refs.get('stroke')=='blue' and refs.get('stroke-dasharray')
    assert refs.get('d').count('M')=={'sleeve-wrap':8,'case-wrap':8,'base-wrap':16,
                                     'case-liner':6,'base-liner':0}[key]
    if key.endswith('liner'):
        assert svg.find('{*}rect') is not None
        return [(0,0),(w,0),(w,h),(0,h)]
    polygon=svg.find('{*}polygon')
    pts=[tuple(map(float,p.split(','))) for p in polygon.get('points').split()]
    assert len(pts)=={'sleeve-wrap':28,'case-wrap':8,'base-wrap':36}[key]
    assert [list(pt) for pt in pts]==part['outline'] and polygon.get('stroke')=='red'
    assert part['innerReturnMm']==16
    if key=='sleeve-wrap':
        close(part['seams'],[58.4,169.6,228,339.2])
        close(pts[13],[351.9,17.99746])
    elif key=='case-wrap':
        close(part['hinges'],[52.8,163.9875,222.7875])
        close(pts[0],[31.7573593,0])
    return pts


def bands(key,ink):
    if key.endswith('liner'):
        return
    if key=='sleeve-wrap':
        # Across all four faces and the lap. Y measured from the cut.
        points=[.5,58.4,169.6,228,339.2,351.4]
        lines=[(46.6,10.912),(56.52,2.3808)]
        pixel=lambda x,y:ink(y,x)
    else:
        w,h=PAPERS['rbm'][key]
        points=[.5,16,18,h/2,h-18,h-16,h-.5]
        if key=='case-wrap':
            points.extend([72.8,183.9875,242.7875])
        lines=[(w/2-54.74,10.4788),(w/2-45.356,2.346)]
        pixel=ink
    for centre,width in lines:
        colour=pixel(centre,points[0])
        for point in points:
            assert pixel(centre,point)==colour,(key,point,centre)
            for sign in [-1,1]:
                edge=centre+sign*width/2
                assert pixel(edge-sign*.11,point)==colour,(key,edge,point)
                assert pixel(edge+sign*.11,point)!=colour,(key,edge,point)


def inspect(root,code,render):
    files=list(reader['files_from']([root/f'{code}-{kind}.zip' for kind in ('dxf','paper','rgb')]))
    def one(suffix,key=''):
        entries=[v for k,v in files if k.endswith(suffix) and key in k]
        assert len(entries)==1,(key,suffix)
        return entries[0]
    m=json.loads(one('production-DRAFT_UNVERIFIED.json'))
    project=json.loads((root/(code+'.boxproj')).read_text())
    assert m['designProfile']==code.upper()+'-L1'
    assert m['productionStatus']=='DRAFT_UNVERIFIED' and m['productionAllowed'] is False and m['proofOnly']
    assert m['fit']['stackMeasured'] is False and m['unit']=='mm'
    assert project['meta']['id']==m['projectId']
    assert [project['box'][key] for key in ('L','W','H','matId','bleed')]==[152.4,101.6,50.8,'grey20',3]
    assert len(project['design']['layers'])=={'rdr':18,'rbm':19}[code]
    assert all(v['status']=='solid-extends-to-bleed' for v in m['bleedChecks'])
    reports=[json.loads(v) for k,v in files if k.endswith('delivery-unverified.json')]
    assert len(reports)==3 and all(r['projectId']==m['projectId'] for r in reports)
    revision=reports[0]['revision']
    for report in reports:
        gate=report['outputPolicy']
        assert report['revision']==revision and gate['proofOnly'] and gate['productionAllowed'] is False
        assert not gate['separations'] and gate['pdfModes']==['rgb']
    assert all('DRAFT_UNVERIFIED' in k for k,v in files if not k.endswith('.json'))
    def sizes(seq):
        return Counter((round(b['w'],5),round(b['h'],5)) for b in seq)
    boards=TRAY+SHELL[code]
    assert sizes(m['boards'])==Counter(boards)
    assert sizes(p for p in m['parts'] if p['kind']=='insert')==Counter(INSERT)
    cuts=reader['check_board'](one('.dxf'),boards+INSERT)
    rgb=reader['PdfReader'](BytesIO(one('review_RGB_DRAFT_UNVERIFIED.pdf')))
    assert len(rgb.pages)==1 and 'L1 PROOF ONLY / NOT FOR PRODUCTION' in rgb.pages[0].extract_text()
    papers={}
    for part in m['parts']:
        if part['kind']=='insert':
            continue
        key=part['id']
        pts=svg_outline(one('blank-reference.svg',key),code,part)
        pdf=one('CMYK.pdf',key)
        papers[key]=reader['check_pdf'](pdf,key,pts,paper=PAPERS[code],regions=REGIONS[code],
                                        header_mm=6,check_bands=bands)
        if render:
            render.mkdir(parents=True,exist_ok=True)
            subprocess.run(['pdftoppm','-scale-to','860','-singlefile','-png','-',str(render/f'{code}-{key}')],
                           input=pdf,check=True)
    assert papers.keys()==PAPERS[code].keys()
    return dict(revision=revision,productionAllowed=False,projectId=m['projectId'],cutRectanglesMm=cuts,papers=papers)


def spot_check(root,code):
    """Additional manual artwork, not the generated orientation sample.
    RDR: add 正面 A7 ↑ at bottom, change H to 63.5. RBM: add 前襟 B9 ↑ at bottom.
    Use 6 mm Noto Sans SC, #fdfcf7 and linked spot UV on both copies.
    """
    from PIL import Image, ImageOps
    drawer=code=='rdr'
    panel='base-wrap' if drawer else 'case-wrap'
    project=json.loads((root/f'{code}-spot.boxproj').read_text())
    art,plate=project['design']['layers'][-2:]
    assert art['content']==('正面 A7 ↑' if drawer else '前襟 B9 ↑')
    assert art['color'].lower()=='#fdfcf7' and art['size']==6
    assert art['placement']['faceId']==('base-right' if drawer else 'case-flap')
    assert art['rot']==(90 if drawer else 180)
    assert plate['finish']=='uv' and plate['finishLink']['sourceLayerId']==art['id']
    assert art['placement']==plate['placement'] and art['panelId']==plate['panelId']==panel
    assert project['box']['H']==(63.5 if drawer else 50.8)
    def image(kind,color,mode):
        files=list(reader['files_from']([root/f'{code}-spot-{kind}.zip']))
        diagnostic,=[json.loads(v) for name,v in files if name.endswith('delivery-unverified.json')]
        assert diagnostic['projectId']==project['meta']['id']
        assert not diagnostic['outputPolicy']['productionAllowed']
        data,=[v for name,v in files if panel in name and name.endswith('.pdf')]
        doc=reader['PdfReader'](BytesIO(data))
        assert len(doc.pages)==1 and 'DRAFT_UNVERIFIED' in doc.metadata.title
        page=doc.pages[0]
        ops=page.get_contents().operations
        assert [op for _,op in ops]==[b'q',b'cm',b'Do',b'Q',b'q',b'g' if mode=='L' else b'k',b'BT',b'Tf',b'Td',b'Tj',b'ET',b'Q']
        assert 'DO NOT PRINT' in ops[9][0][0] and float(ops[8][0][1])>float(page.bleedbox.top)
        assert abs(float(page.mediabox.top-page.bleedbox.top)*25.4/72-6)<.005
        boxes=[list(b) for b in (page.mediabox,page.cropbox,page.bleedbox,page.trimbox)]
        assert not page.rotation and page.user_unit==1
        matrix=ops[1][0]
        assert matrix==[page.bleedbox.right,0,0,page.bleedbox.top,0,0]
        bitmap=page['/Resources']['/XObject']['/Im0']
        assert bitmap['/ColorSpace']==color and bitmap['/BitsPerComponent']==8
        size=bitmap['/Width'],bitmap['/Height']
        assert all(abs(n*72/float(v)-300)<.18 for n,v in zip(size,[matrix[0],matrix[3]]))
        with reader['apply_configuration'](zlib_maximum_output_length=4*size[0]*size[1]+1):
            return (diagnostic['revision'],boxes,matrix,size),Image.frombytes(mode,size,bitmap.get_data())

    key,ink=image('print','/DeviceCMYK','CMYK')
    uv_key,mask=image('uv','/DeviceGray','L')
    assert key==uv_key
    x,y,r,b=ImageOps.invert(mask).getbbox()
    # Measure light lettering on dark proof artwork, not arbitrary jobs.
    # Midpoint K of a 50% blend with the green/navy background is about 80/88.
    region=(x-6,y-6,r+6,b+6)
    cmyk=ink.crop(region).getchannel('K').point(lambda v:255 if v<(80 if drawer else 89) else 0)
    uv=mask.crop(region).point(lambda v:255 if v<128 else 0)
    assert cmyk.getbbox()==uv.getbbox() and (b-y>r-x)==drawer
    pixels=lambda im:{i for i,n in enumerate(im.tobytes()) if n}
    a,d=pixels(cmyk),pixels(uv)
    overlap=len(a&d)/len(a|d)
    assert len(a)>1500 and overlap>.995,overlap
    return dict(revision=key[0],face=art['placement']['faceId'],rotation=art['rot'],rasterPx=key[3],
                inkBoundsPx=[x,y,r,b],samePageBoxesAndMatrix=True,maskIntersectionOverUnion=overlap)


if __name__=='__main__':
    if not __debug__:
        raise RuntimeError('Enable assertions for review')
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('--render',type=Path)
    parser.add_argument('--spot',action='store_true',help='Also check separate linked UV test copies with Pillow')
    args=parser.parse_args()
    results={k:inspect(args.root,k,args.render) for k in SHELL}
    if args.spot:
        for k in SHELL:
            results[k]['spot']=spot_check(args.root,k)
    print(json.dumps(results,indent=2))
