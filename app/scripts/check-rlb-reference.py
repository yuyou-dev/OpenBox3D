"""Offline check against separately obtained supplier PDFs. No documents are redistributed.
Use Python 3.10+ with pypdf and run from the application root. Units are mm unless indicated.
"""
from pathlib import Path
from hashlib import sha256
from math import dist
import json
import subprocess
import sys

from pypdf import PdfReader, Transformation


FILES = {
    "jp2.pdf": "6bfea2ff1c43d366f18ff99a42f5ce7f6dcbf8849b39c0ab85dca0510eec37e8",
    "jp4.pdf": "37a271ad216eade1aa82f6e27757836b344284bd5686e369c36b30df419d93f2",
    "jp6.pdf": "7f936586d5e0a630be7feef92a3eed9744944c23ab4b7b6077581456ffd7a6fb",
    "jp8.pdf": "92d36ab3fd01dd4046950800e2a3be333cf882275aed22470429517e4ad476f4",
    "true-10x8x4.pdf": "e56613ec5e7b8ed2d4c960942c34c9580be8eeec4ba5fb3d3960d6b0890e3a74",
    "true-12x10x4.pdf": "74d462c84d4186780d1311667464a4023633e92777be6607032f79d758ed13b8",
    "true-6x6x3.pdf": "15113bab10f8337a10348dc767e1cf5631f4afd03d7a7e73a97e68c2b117e129",
    "true.pdf": "7e5fccfd7b2ed0938b9d22f7998000b0352cb657d97220e4a232176081b9f982"
}
# 0.001 pt PDF instructions, subtracting the local origin, multiple transforms.
# 0.001 mm is a digital comparison limit, never a tooling or print tolerance.
LIMIT = .001


def paths(page):
    assert page.rotation==0 and page.user_unit==1
    t=Transformation()
    stack=[]
    draw=None
    p=[]
    def pt(x,y):
        u,v=t.apply_on([float(x),float(y)])
        return [float(u)*25.4/72,-float(v)*25.4/72]
    for args,op in page.get_contents().operations:
        if op==b'q':stack.append((t,draw))
        if op==b'Q': t,draw=stack.pop()
        if op==b'cm':t=Transformation(tuple(map(float,args))).transform(t)
        if op in (b'K',b'RG',b'G'):draw=tuple(map(float,args))
        if op in (b'CS',b'SCN'):draw=None
        if op==b'm':p.append([pt(*args)])
        if op==b'l':p[-1].append(pt(*args))
        if op==b're':
            x,y,w,h=map(float,args)
            p.append([pt(x,y),pt(x+w,y),pt(x+w,y+h),pt(x,y+h),pt(x,y)])
        if op in (b'h',b's',b'b') and p and p[-1][-1]!=p[-1][0]:p[-1].append(p[-1][0])
        if op in (b'S',b's',b'B',b'B*',b'b',b'b*'):
            for q in p:yield draw,q
        if op in [b'f',b'f*',b'F',b'S',b's',b'B',b'B*',b'b',b'b*',b'n']:p=[]


def bbox(ps):
    x,y=zip(*ps)
    return min(x),min(y),max(x),max(y)


def origin_relative(points, frame):
    x, y, _, _ = bbox(frame)
    return [(a-x, b-y) for a, b in points]


def size(points):
    x, y, X, Y = bbox(points)
    return [X-x, Y-y]


def segments(path_list):
    return [(a,b) for p in path_list for a,b in zip(p,p[1:]) if dist(a,b) > LIMIT]


def match_segments(actual, expected):
    """One-to-one, including topology. Path origin, stroke direction and order do not matter."""
    assert len(actual) == len(expected), (len(actual),len(expected))
    remaining = list(expected)
    largest = 0.
    for a,b in actual:
        def err(pair):
            u,v = pair
            return min(max(dist(a,u),dist(b,v)),max(dist(a,v),dist(b,u)))
        nearest = min(remaining, key=err)
        largest = max(largest,err(nearest))
        remaining.remove(nearest)
    assert largest <= LIMIT, largest
    return {'segments':len(actual), 'maxErrorMm':round(largest,7)}


def measurement(value, reference):
    assert len(value)==len(reference)
    diff = [a-b for a,b in zip(value,reference)]
    assert max(map(abs,diff)) <= LIMIT, (value, reference)
    return dict(calculated=value, reference=reference, delta=diff)


def model(length, depth, height):
    # One independent data path through the actual application's public geometry entry.
    program = """
import {geomOf} from './src/dieline/geom.js';
import {initialFeatureValuesOf} from './src/dieline/featureParameters.js';
const tpl='rigid-lid-base', [L,W,H]=JSON.parse(process.argv[1]);
const parameterValues={...initialFeatureValuesOf(tpl),lidClearance:1.6};
const s={tpl,L,W,H,glue:H+2,matId:'grey20',bleed:3,parameterValues};
console.log(JSON.stringify(geomOf(s,2).rigidProduction));
"""
    return json.loads(subprocess.check_output(['node','--input-type=module','-e',program,
        json.dumps([length,depth,height])], cwd=Path(__file__).resolve().parents[1]))


def check_telescope(page, inches):
    dims = [round(v*25.4, 2) for v in inches]
    actual = model(*dims)
    data = list(paths(page))
    cuts = [q for c,q in data if c==(.066667,)*3 and len(q)==37]
    boards = [q for c,q in data if c==(.419608,.419608,.4) and len(q)>10]
    red = [q for c,q in data if c==(.898039,.196078,.176471) and len(q)==33]
    assert len(cuts)==len(boards)==len(red)==2
    result = {'insideMm':dims, 'nominalFit':actual['fit']}
    for index, key in enumerate(('base-wrap','lid-wrap')):
        part = next(p for p in actual['parts'] if p['id']==key)
        cut = cuts[index]
        x,y,X,Y = bbox(cut)
        blue = [origin_relative(q,cut) for c,q in data if c==(.121569,.435294,.921569)
                and all(x<=i<=X and y<=j<=Y for i,j in q)]
        assert len(blue)==16
        folds = sum(blue[:4],[])
        fw,fh = size(folds)
        # Use distances in the supplier's vector paths rather than assuming
        # the printed edge, return and half-inch tab annotations are exact.
        margin,turn_in = sorted([blue[8][0][0],blue[9][0][0]], reverse=True)
        edge = margin-turn_in
        tab = dist(cut[0],cut[1])
        side = min(i for i,j in folds)-margin
        contour = part['outline']
        result[key] = {
            'shell':measurement(part['shellMm'], [fw,fh,side]),
            'boardEnvelopeOnly':measurement(part['netEnvelopeMm'],size(boards[index])),
            'wrap':measurement([part['w'],part['h']],size(cut)),
            'edgeReturnTab':measurement([part['turn']-part['innerReturnMm'],part['innerReturnMm'],part['tabMm']],[edge,turn_in,tab]),
            'cut':match_segments(segments([contour+[contour[0]]]),segments([origin_relative(cut,cut)])),
            'guide':match_segments(segments(part['guides']),segments(blue)),
            'externalBleedMm':[(a-b)/2 for a,b in zip(size(red[index]),size(cut))]
        }
    lid,base=(result[key]['shell']['reference'] for key in ('lid-wrap','base-wrap'))
    # Remove the two 2 mm walls specified by the supplier.
    result['gap'] = measurement([actual['fit']['totalGapMm']]*2,[a-b-4 for a,b in zip(lid[:2],base[:2])])
    return result

def check_chocolate(pages, count):
    # Negative control. These factory sheets have a different corner treatment.
    # Compare offsets observed on 6 pieces against 2, 4, 8. Do not treat this
    # factory's finished dimensions as our clear inside dimensions.
    assert len(pages)==2
    result = {}
    for index,key in enumerate(('lid','base')):
        strokes = list(paths(pages[index]))
        green = sum([q for c,q in strokes if c==(1,0,1,0)], [])
        outline = [q for c,q in strokes if c==((1,1,1,0) if count==4 else (0,0,0,1))]
        black = sum(outline,[])
        assert len(segments(outline))==28
        central = []
        for axis in (0,1):
            # Intersect the guides with the two centre lines. The outer flaps on
            # the 2-piece drawing are inset 0.02 mm per side, unlike the centre.
            start, end = min(z[1-axis] for z in green), max(z[1-axis] for z in green)
            mid = (start+end)/2
            grid = sorted({round(u[axis],3) for u,v in segments([q for c,q in strokes if c==(1,0,1,0)])
                           if (u[1-axis]-mid)*(v[1-axis]-mid)<0})
            assert len(grid)==4, grid
            central.append(round(grid[2]-grid[1],3))
        wall = [24,33][index]
        mx,my = [(38,37.5),(62,61.5)][index]
        w,h = central
        W,H = w+2*mx, h+2*my
        # Compare the independent factory's local corner measurements. No artwork or dies are imported.
        measured = origin_relative([pt for edge in segments(outline) for pt in edge],black)
        offsets = [[min(x,W-x), min(y,H-y)] for x,y in measured]
        low = [7.5,22.5][index]
        profile = [[0,my],[mx-2.5,my],[mx-3.5,my-1],[mx-13.5,my-8.5],
                   [mx-13.5,low],[mx-.5,low],[mx-.5,0]]
        nearest = [min(range(7),key=lambda i:dist(v,profile[i])) for v in offsets]
        assert all(nearest.count(i)==8 for i in range(7))
        error = max(dist(v,profile[i]) for v,i in zip(offsets,nearest))
        assert error <= LIMIT and len(set(nearest))==7, (error,count,key)
        result[key] = dict(finished=central,
            expanded=measurement([w+2*wall,h+2*wall],size(green)),
            paper=measurement([W,H],size(black)), outsideEdgeAllowance=[mx-wall,my-wall],
            measuredSegments=28, cornerMaxErrorMm=round(error,7), matchesRlbProfile=False)
    return result


def main(folder):
    if not __debug__:
        raise RuntimeError('Assertions must be enabled')
    report = {'limitMm':LIMIT, 'purpose':'digital comparison only', 'samples':{}}
    for name,digest in FILES.items():
        path = folder/name
        if sha256(path.read_bytes()).hexdigest()!=digest:
            raise ValueError(f'{name}: source revision differs, review before use')
        pages = PdfReader(path).pages
        if name.startswith('true'):
            parts = path.stem.split('-')[-1] if '-' in name else '8x6x3'
            data = check_telescope(pages[0], tuple(map(int,parts.split('x'))))
        else:
            data = check_chocolate(pages, int(name[2]))
        report['samples'][name] = {'sha256':digest, **data}
    print(json.dumps(report, indent=2))


if __name__=='__main__':
    main(Path(sys.argv[1]))
