"""Compare real application geometry with independently supplied, pinned 1:1 PDFs.
Run from app root with Python 3.10+, pypdf and a directory of the eight starter PDFs.
Does not fetch, embed or redistribute any supplier drawings.
"""
from pathlib import Path
from hashlib import sha256
import json
import runpy
import subprocess
import argparse

ref = runpy.run_path(str(Path(__file__).with_name('check-rlb-reference.py')))
bbox, size, local = [ref[k] for k in ('bbox','size','origin_relative')]
measure, segments, match = [ref[k] for k in ('measurement','segments','match_segments')]
FILES = {
    "drawer-10x7x3in.pdf": "20f3e6f2550ede41fc72eb65722c2e4a7fc2fcdc3544cfb8b2a9a7c0e44fc51f",
    "drawer-4x4x2in.pdf": "b0d886d98b49d650a8fbfa99677ff14cf8f19443ba02dbdec4b8aeeb4922b16d",
    "drawer-6x4x2in.pdf": "ffa53619e8c3e5945efdd076ca935607b5b667dbc0d95920f89471ecffe705fb",
    "drawer-8x6x2.5in.pdf": "93efa996c443d78f7bd9ad640342ba02ff61d38ee0f17750af7fc5c9541a3f2c",
    "magnetic-10x8x3in.pdf": "77b4a3449774779785927ba5c159279fede84599869c7226034411ee8823d86e",
    "magnetic-12x9x4in.pdf": "3b2977d917d44d144dd86ab323c88739babd8575c8c0d577d8d8eb64b7870b4b",
    "magnetic-6x4x2in.pdf": "59b3bf265f603c06f22fbbff337b167b0343c591807751c0f04035ae3984af75",
    "magnetic-8x6x3in.pdf": "e5d37933b211fee128cd0d8c62c4182eaa636797cc341f9a0008bce4f4505b53"
}


def model(tpl, dims):
    program = """
import {geomOf} from './src/dieline/geom.js';
import {initialBox} from './src/dieline/templateChange.js';
const [tpl,L,W,H]=JSON.parse(process.argv[1]);
const g=geomOf({...initialBox(tpl),L,W,H},2);
console.log(JSON.stringify(g.rigidProduction));
"""
    return json.loads(subprocess.check_output(['node','--input-type=module','-e',program,json.dumps([tpl,*dims])]))


def examine(path):
    name = path.name
    digest = sha256(path.read_bytes()).hexdigest()
    assert digest == FILES[name], (name, digest)
    sheet = ref['PdfReader'](path)
    assert len(sheet.pages) == 1
    paths = [q for _,q in ref['paths'](sheet.pages[0])]
    family, label = name.removesuffix('in.pdf').split('-')
    book = family == 'magnetic'
    dims = [round(float(d)*25.4,4) for d in label.split('x')]
    p = model('rigid-book-magnetic' if book else 'rigid-drawer', dims)
    assert p['proofOnly'] and not p['productionAllowed'] and len(p['boards'])==9
    boards = {b['id']:[b['w'],b['h']] for b in p['boards']}
    papers = {b['id']:b for b in p['parts']}
    def compare(key, n, start, count):
        paper = papers[key]
        cut = paper['outline']
        outline = paths[n]
        result = dict(
            frame=measure([paper['w'],paper['h']], size(outline)),
            contour=match(segments([cut+[cut[0]]]),segments([local(outline,outline)])),
            guides=match(segments(paper['guides']),segments([local(g,outline) for g in paths[start:start+count]]))
        )
        # A shifted vertex must fail, even with the same count and bounding dimensions.
        bad = [q[:] for q in cut]
        bad[2][1] += .1
        try:
            match(segments([bad+[bad[0]]]),segments([local(outline,outline)]))
        except AssertionError:
            return result
        raise AssertionError('contour mismatch was not detected')
    names = ['book-case-bottom','book-spine','book-lid','book-magnetic-flap'] if book else [
        'rigid-sleeve-top','rigid-sleeve-left','rigid-sleeve-bottom','rigid-sleeve-right']
    first = 2 if book else 3
    result = {
        'sha256':digest, 'profile':p['designProfile'], 'insideMm':dims,
        'trayEnvelopeOnly':measure(papers['base-wrap']['netEnvelopeMm'],size(paths[6 if book else 2])),
        'tray':compare('base-wrap',8,19,16) if book else compare('base-wrap',7,21,16),
        'outer':compare('case-wrap',9,35,8) if book else compare('sleeve-wrap',9,37,8),
        'boards':{key:measure(boards[key],size(paths[first+i])) for i,key in enumerate(names)}
    }
    if book:
        liner = papers['case-liner']
        result['liner'] = measure([liner['w'],liner['h']],size(paths[7]))
        result['caseRegistration'] = [measure([x,y,x+w,y+h],bbox(local(paths[5-i],paths[9])))
            for i,(*_,x,y,w,h) in enumerate(papers['case-wrap']['zones'])]
        result['magnets'] = []
        # Strip side profiles from the V-groove blank. Reference front wall from its base fold.
        left = bbox(paths[45])[0]
        fold = max(bbox(paths[n])[1] for n in (43,44))
        for i,m in enumerate(p['fit']['magnets']):
            for n,key,x,y in [(51+i,'flapXmm',*bbox(paths[5])[:2]),(53+i,'trayXmm',left,fold)]:
                u,v,U,V = bbox(paths[n])
                result['magnets'].append(measure([m[key],m['fromFreeEdgeMm'],m['diameterMm'],m['diameterMm']],
                                                   [(u+U)/2-x,(v+V)/2-y,U-u,V-v]))
    return result


# QinPrinting supplies artwork, not greyboard cutters. Infer the guide grids only
# for these six inputs; none of these coordinates enable new designs.
QIN={
    'qin-rsn-150.pdf':(150,100,30,50,12,2.5),
    'qin-rsn-150-2.pdf':(150,100,30,50,12,2),
    'qin-rsn-200.pdf':(200,150,35,80,8,2),
    'qin-rcb-220.pdf':(220,160,70,2),
    'qin-rcb-220-3.pdf':(220,160,70,3),
    'qin-rcb-300.pdf':(300,210,85,2)
}


def artwork_grids(L,W,*dims):
    if len(dims)==4:
        lid,base,exposed,t=dims
        def long_strip(thickness):
            return [3,20,L+thickness,W+thickness,L+thickness,W+thickness,3]
        depth=W+4*t-20
        yield long_strip(4*t),[3,depth,20,lid+t,20,3],[
            (1,3,6,4),(2,2,3,5),(3,2,4,5),(4,1,5,5),(5,2,6,5)]
        yield long_strip(4*t),[3,20,base-exposed+2*t,20,depth,3],[
            (1,2,6,3),(2,1,3,4),(3,1,4,4),(4,1,5,5),(5,1,6,4)]
        yield long_strip(2*t),[3,20,base+t,20,3],[
            (1,2,6,3),(2,1,3,4),(3,1,4,4),(4,1,5,4),(5,1,6,4)]
    else:
        H,t=dims
        stack=[(1,n,2,n+1) for n in range(1,6)]
        yield [20,L+15,20],[20,H+3*t,W+5*t,H+3*t,W+4*t,H+2*t,20],stack
        yield [3,L+5,3],[3,H+2*t-5,W+3*t,H+t,W+2*t,H+t-5,3],stack
        for _ in range(2):
            yield [3,10,H+t,5,W+2*t,5,H+t,10,3],[3,H+2*t+20,H+t,20,3],[
                (1,1,8,4),(2,2,3,3),(4,2,5,3),(6,2,7,3)]


def qin_artwork(path,dims):
    from itertools import accumulate
    pdf=ref['PdfReader'](path)
    grids=list(artwork_grids(*dims))
    intro=pdf.pages[0].extract_text()
    assert 'Bleed Line' in intro and 'Folding Line' in intro and len(pdf.pages)==len(grids)+2
    records=[]
    for page,(widths,heights,rectangles) in zip(pdf.pages[2:],grids):
        xs,ys=[list(accumulate(parts,initial=0)) for parts in (widths,heights)]
        mm=lambda v:float(v)*25.4/72
        assert not page.rotation and page.user_unit==1 and list(page.mediabox)[:2]==[0,0]
        w,h=map(mm,(page.mediabox.width,page.mediabox.height))
        measure([xs[-1],ys[-1]],[w,h])
        colors=page['/Resources']['/ColorSpace']
        lines={'/RED':[],'/BLUE':[]}
        for args,op in page.get_contents().operations:
            if op==b'CS':
                color=colors[args[0]][1]
            if op in (b'm',b'l'):
                point=(mm(args[0]),h-mm(args[1]))
                if op==b'l':
                    lines[color].append((previous,point))
                previous=point
        def rectangle(x,y,X,Y):
            a,b,c,d=(xs[x],ys[y]),(xs[X],ys[y]),(xs[X],ys[Y]),(xs[x],ys[Y])
            return [(a,b),(b,c),(c,d),(d,a)]
        expected=[line for rect in rectangles for line in rectangle(*rect)]
        if len(rectangles)==4:
            expected.extend([((xs[2],ys[3]),(xs[3],ys[2])),((xs[6],ys[2]),(xs[7],ys[3]))])
        records.append(dict(page=page.page_number+1,frame=[xs[-1],ys[-1]],
            bleed=match(rectangle(0,0,-1,-1),lines['/RED']),fold=match(expected,lines['/BLUE'])))
    return dict(sha256=sha256(path.read_bytes()).hexdigest(),inputsMm=dims,pages=records,
                review='held',verifiedCutContour=False)


if __name__=='__main__':
    if not __debug__:
        raise RuntimeError('Run without -O so checks are active')
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('--qin',type=Path,help='Directory of optional shoulder and collapsible artwork grids')
    args=parser.parse_args()
    report={'unit':'mm','physicalTolerance':None,'samples':{n:examine(args.root/n) for n in FILES}}
    if args.qin:
        report['artworkOnly']={n:qin_artwork(args.qin/n,d) for n,d in QIN.items()}
    print(json.dumps(report,indent=2))
