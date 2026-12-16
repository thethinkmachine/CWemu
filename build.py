"""Build CWemu with Python 3.9+.

By default the page has the cartridges from cartridges.json and the simulator
built in. With --bare it contains only CWemu's own code: people add their own
simulator and ROM files in the page, which checks and stores them.
"""
from pathlib import Path
import hashlib, json, re, sys, base64, struct, zlib
from functools import lru_cache
source = Path(__file__).resolve().parent
src = source/'src'

# The pinned offline simulator: 49 model slots. Its profile tables live at these
# heap addresses once the module is instantiated. Each worker has a private
# heap, so every cartridge can borrow the same spare slot for its own profile.
RUNTIME = {'sha256':'39a51ac94a523fee6dd0d7dbfd1a6f4f395b35f99ddb97f3b283a4c80dd8858e',
           'slots':49, 'spare':48, 'tables':[(3328,4),(19105,32),(20673,16),(21457,32)]}
# The simulator files the page is built for, by SHA-256.
SIMULATOR = {'glue':'2d7ec20118596a345675493a77dc0c5d15b73ac1ae26551a7c2e635b4a5a1cbe',
             'wasm':RUNTIME['sha256']}
# Two generated embind helpers that use eval. bindings.js replaces them.
GLUE_CUTS = [('createNamedFunction','extendError'),('craftInvokerFunction','ensureOverloadTable')]
COLOR_KEYS = ('accent','plastic','paint','ink','wave','led','edge')
MANIFESTS = ('cartridges.json','cartridges.cw.json')

def read(name):
    return (source/name).read_text(encoding="utf-8")

def code(name):
    return (src/name).read_text(encoding="utf-8")

def encode(b):
    return base64.b64encode(b).decode('ascii')

def checked(path,expected):
    if not path.is_file():
        raise SystemExit(f'Missing {path}. See README.md for the local build layout.')
    data=path.read_bytes()
    if hashlib.sha256(data).hexdigest()!=expected:
        raise SystemExit(f'Unexpected file version: {path}. See README.md for the matching inputs.')
    return data

def model_hash(model_id):
    h=0
    for c in model_id.encode('ascii'):
        h=(h*31+c)&0xFFFFFFFF
    return h

def leb128(data,i):
    value=shift=0
    while True:
        b=data[i]; i+=1
        value|=(b&0x7f)<<shift; shift+=7
        if b<0x80: return value,i

def unscramble(data):
    """The module bytes of a simlib.wasm file: every byte after the first, inverted."""
    return data[1:].translate(bytes(reversed(range(256))))

def heap_reader(module):
    """Read bytes at a heap address from a module's active data segments."""
    segments=[]; i=8
    while i<len(module):
        kind=module[i]; size,i=leb128(module,i+1); end=i+size
        if kind==11:
            count,j=leb128(module,i)
            for _ in range(count):
                flag,j=leb128(module,j); at=None
                if flag!=1:
                    if flag==2: _,j=leb128(module,j)
                    if module[j]!=0x41: raise SystemExit('Unexpected data segment in lib/simlib.wasm.')
                    at,j=leb128(module,j+1); j+=1
                length,j=leb128(module,j); segments.append((at,j,length)); j+=length
        i=end
    def read(address,length):
        for at,start,size in segments:
            if at is not None and at<=address and address+length<=at+size:
                return module[start+address-at:start+address-at+length]
        return None
    return read

@lru_cache(maxsize=None)
def profile_layout(runtime,donor):
    """Find the four profile tables in a newer simulator build.

    The runtime knows some models the newer build also lists. Each shared
    model's three records occur once in the newer build, at offsets that fix the
    table positions and the slot count, so no build-specific offsets are needed.
    """
    read=heap_reader(runtime)
    (ids_at,_),*records=RUNTIME['tables']
    ids=struct.unpack('<%dI'%RUNTIME['slots'],read(ids_at,4*RUNTIME['slots']))
    found=set()
    for slot,model in enumerate(ids):
        if not model: continue
        recs=[read(at+slot*size,size) for at,size in records]
        if None in recs or any(donor.count(r)!=1 for r in recs): continue
        first,second,third=(donor.find(r) for r in recs)
        if (third-first)%48: continue
        slots=(third-first)//48
        if (32*slots-(second-first))%16: continue
        index=(32*slots-(second-first))//16
        table=first-32*index
        key=struct.pack('<I',model)
        at=donor.find(key)
        while at!=-1:
            found.add((at-4*index,slots,table)); at=donor.find(key,at+1)
    # Keep the layout every shared model agrees on and whose ID table checks out.
    for ids_start,slots,table in found:
        if ids_start<0 or ids_start+4*slots>len(donor): continue
        listed=set(struct.unpack_from('<%dI'%slots,donor,ids_start))
        if sum(1 for m in ids if m and m in listed)>=8:
            return {'slots':slots,'tables':[ids_start,table,table+32*slots,table+48*slots]}
    return None

def profile_fields(model_file,model_id,runtime):
    """Copy one model's profile records out of a newer simulator build."""
    if not model_file.is_file():
        raise SystemExit(f'Missing profile source {model_file}.')
    donor=unscramble(model_file.read_bytes())
    if donor[:4]!=b'\0asm':
        raise SystemExit(f'{model_file} is not a simlib.wasm file.')
    layout=profile_layout(runtime,donor)
    if not layout:
        raise SystemExit(f'No model profiles found in {model_file}.')
    # Neither input file is rewritten. Only the requested model's records are copied.
    ids=struct.unpack_from('<%dI'%layout['slots'],donor,layout['tables'][0])
    if model_hash(model_id) not in ids:
        raise SystemExit(f'{model_file} has no profile for {model_id}.')
    slot=ids.index(model_hash(model_id))
    fields=[]
    for src,(dst,size) in zip(layout['tables'],RUNTIME['tables']):
        a=src+slot*size
        fields.append([dst+RUNTIME['spare']*size,encode(donor[a:a+size])])
    return fields

@lru_cache(maxsize=None)
def runtime_module():
    return unscramble(checked(source/'lib/simlib.wasm',SIMULATOR['wasm']))

def load_manifest(path):
    if not path.is_file():
        raise SystemExit(f'Missing {path}.')
    carts=json.loads(path.read_text(encoding='utf-8')).get('cartridges') or []
    if not carts:
        raise SystemExit(f'{path} lists no cartridges.')
    roms, rom_index, out, keys = [], {}, [], set()
    for n,c in enumerate(carts):
        where=f'{path.name} cartridge {n+1}'
        for field in ('id','rom','sha256','firmware'):
            if not isinstance(c.get(field),str) or not c[field]:
                raise SystemExit(f'{where}: "{field}" is required.')
        if not re.fullmatch(r'[A-Z]{2}\d{3}S?',c['id']):
            raise SystemExit(f'{where}: "{c["id"]}" is not a CW-family model ID such as EY005.')
        sha=c['sha256'].lower()
        if sha not in rom_index:
            data=checked(source/c['rom'],sha)
            rom_index[sha]=len(roms)
            roms.append((data,c['rom']))
        data,rom_path=roms[rom_index[sha]]
        key=c.get('storage') or f"{c['id'].lower()}-{sha[:8]}-v1"
        if key in keys:
            raise SystemExit(f'{where}: storage key "{key}" is already used. Give each cartridge its own.')
        keys.add(key)
        theme=c.get('theme','')
        if theme and not re.fullmatch(r'[a-z][a-z0-9-]*',theme):
            raise SystemExit(f'{where}: theme must be a lower-case CSS class name.')
        colors=c.get('colors',{})
        for k,v in colors.items():
            if k not in COLOR_KEYS or not re.fullmatch(r'#[0-9a-fA-F]{3,8}',v):
                raise SystemExit(f'{where}: colors.{k} must be one of {COLOR_KEYS} with a hex colour.')
        labels=c.get('labels',{})
        if not all(re.fullmatch(r'[0-6][0-7]',k) and isinstance(v,str) for k,v in labels.items()):
            raise SystemExit(f'{where}: labels must map two-digit key IDs to text.')
        out.append({
            'id':c['id'], 'name':c.get('name') or c['id'], 'title':c.get('title') or c['id'],
            'fw':c['firmware'], 'key':key, 'rom':rom_index[sha],
            'file':Path(rom_path).as_posix().removeprefix('inputs/'),
            'bytes':f'{len(data):,}', 'crc':f'{zlib.crc32(data):08X}',
            'solar':bool(c.get('solar')), 'theme':theme, 'labels':labels, 'colors':colors,
            'hash':model_hash(c['id']),
            'profile':profile_fields(source/c['profile'],c['id'],runtime_module()) if c.get('profile') else None,
        })
    return out,[d for d,_ in roms]

def worker_source():
    wasm=encode(checked(source/'lib/simlib.wasm',SIMULATOR['wasm']))
    glue=checked(source/'lib/simlib.js',SIMULATOR['glue']).decode('utf-8')
    for start,end in GLUE_CUTS:
        glue=glue[:glue.index('function '+start+'(')]+glue[glue.index('function '+end+'('):]
    return '\n'.join([
        'const SIM_WASM=Uint8Array.from(atob("'+wasm+'"),c=>c.charCodeAt(0));',
        code('sim.js'),
        '(function(Module){',code('bindings.js'),glue,'}).call(self,Module);',
        'const PROFILE_IDS=%d, PROFILE_SLOTS=%d;'%(RUNTIME['tables'][0][0],RUNTIME['slots']),
        code('worker.js')
    ])

def library_config():
    """What a bare page needs to check, prepare and dress the files people add."""
    faces, known = {}, {}
    for name in MANIFESTS:
        if not (source/name).is_file(): continue
        for c in json.loads(read(name))['cartridges']:
            face={k:c[k] for k in ('theme','labels','solar','colors') if c.get(k)}
            if face: faces.setdefault(c['id'],face)
            known.setdefault(c['sha256'].lower(),{'id':c['id'],**({'storage':c['storage']} if c.get('storage') else {})})
    return {'bindings':code('bindings.js'), 'sim':code('sim.js'), 'worker':code('worker.js'),
            'simulator':SIMULATOR, 'glueCuts':GLUE_CUTS,
            'runtime':{k:RUNTIME[k] for k in ('slots','spare','tables')}, 'faces':faces, 'known':known}

def build(manifest,bare=False):
    if bare:
        carts,roms,worker,library=[],[],None,library_config()
    else:
        carts,roms=load_manifest(manifest)
        worker,library=worker_source(),None
    html=code('template.html').replace('<!--BAY-->',code('bay.html'))
    html=html.replace('/*APP*/',code('app.js')+'\n').replace('/*FACES*/',code('faces.js')).replace('/*MACHINES*/',code('machines.js'))
    html=html.replace('/*BAY_JS*/',code('bay.js')+'\n'+code('library.js'))
    html=html.replace('/*CSS*/','\n'.join(code(n) for n in ('style.css','bay.css','ui.css','library.css','faces.css')))
    licenses=read('LICENSE')+'\n\nOpen Sans Condensed Bold, subset for key labels\n'+code('fonts/LICENSE.txt')
    for name,value in [('WORKER',worker),('LICENSE',licenses),('ROM',list(map(encode,roms))),('CARTS',carts),('LIBRARY',library)]:
        html=html.replace('/*'+name+'*/',json.dumps(value).replace('<',r'\u003c'))
    html=html.replace('ICON_SVG',encode((source/'desktop/icon.svg').read_bytes()))
    return html.replace('LEGEND_TTF',encode((src/'fonts/legends.ttf').read_bytes()))

if __name__=='__main__':
    args=sys.argv[1:]
    manifest=source/'cartridges.json'
    bare='--bare' in args
    if bare: args.remove('--bare')
    if args[:1]==['--manifest'] and len(args)>=2 and not bare:
        manifest=Path(args[1]);args=args[2:]
    if len(args)>1 or any(a.startswith('-') for a in args):
        sys.exit('Usage: python3 build.py [--manifest cartridges.json | --bare] [output.html]')
    out=Path(args[0] if args else 'CWemu.html')
    if out.suffix.lower() != '.html':
        sys.exit('Please choose an HTML output filename.')
    out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(build(manifest,bare),encoding='utf-8')
    print('Built',out)
