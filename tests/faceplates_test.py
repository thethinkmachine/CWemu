"""Check every faceplate and physical key position without simulator files."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
cartridges = json.loads((root / 'cartridges.cw.json').read_text())['cartridges']

def run(page):
    page.goto('https://cwemu.test/')
    page.locator('#library:not([hidden])').wait_for()
    page.locator('#close').click()
    page.evaluate('document.fonts.ready')
    expected = sorted(c['id'] for c in cartridges)
    assert page.evaluate('Object.keys(faceplates).sort()') == expected
    # Use the same selection path as a swap but leave the workers offline.
    page.evaluate("""list=>{
      setMachines(list.map(c=>({...c,key:c.id,title:c.id,name:c.id})));
    }""", cartridges)
    for w, h in [(320,650),(844,390),(1280,1000)]:
        page.set_viewport_size({'width':w,'height':h})
        problems = page.evaluate("""()=>{
          const errors=[];
          for(let i=0;i<machines.length;i++){
            setFace(i);
            el('keys').inert=false; // No worker to unlock this test keypad.
            const code=machines[i].id;
            const assert=(ok,what)=>{if(!ok)errors.push([code,what])};
            assert(el('front').querySelector('h1').textContent===code,'model');
            assert(buttons.size===48,'matrix');
            assert(!buttons.get('16').querySelector('.legend').textContent,'back label');
            assert(buttons.get('16').getAttribute('aria-label')==='Back','accessible name');
            const caps=[...buttons.values()].map(b=>b.querySelector('.cap').getBoundingClientRect());
            let pos=0;
            for(const [id,b] of buttons){
              const cap=caps[pos++];
              assert(b.contains(document.elementFromPoint(cap.x+cap.width/2,cap.y+cap.height/2)),id+' hit target');
              const legend=b.querySelector('.legend').getBoundingClientRect();
              if(!legend.width)continue;
              // Ink must clear every round key, including the neighbouring row.
              for(const r of caps){
                const x=r.x+r.width/2,y=r.y+r.height/2;
                const dx=Math.max(0,legend.left-x,x-legend.right);
                const dy=Math.max(0,legend.top-y,y-legend.bottom);
                assert(Math.hypot(dx,dy)>=r.width/2-1.5,id+' legend overlaps key');
              }
            }
          }
          return errors;
        }""")
        assert not problems, problems[:8]
        print(f'PASS {len(expected)} faceplates, 48 keys and legend clearance at {w}px')

    def check(model, key, value, label):
        actual = page.evaluate("""([model,key])=>{
          setFace(machines.findIndex(m=>m.id===model));
          const action=inputs.get(key);
          return [action,buttons.get([action].flat().at(-1)).getAttribute('aria-label')];
        }""", [model,key])
        assert actual == [value,label], (model,key,actual)
    check('FY529','x','15','x')
    check('FY529','f',['05','15'],'x')
    check('FY535','v','25','Variable')
    check('FY546','j','15','QR')
    check('EY006',';','54','Semicolon')
    check('EY006',',','63','Comma')
    check('EY012','n',['05','03'],'Pi')
    check('EY090','n',['05','61'],'FORMAT')
    check('EY091','n',['05','31'],'×')
    check('FY506','n',['05','31'],'×')
    check('EY011','s','13','sen')
    check('FY521','h','17','Start')
    check('EY005','x','04','𝑥')
    check('EY005','v','15','Variable')
    check('EY005','f','25','f(x)')
    assert page.evaluate("!inputs.has('j') && !inputs.has(';')")
    print('PASS model-specific shortcuts, names and restoration after swaps')
    page.set_viewport_size({'width':320,'height':650})
    page.keyboard.press('Shift+L')
    page.locator('#findCart').fill('fy523')
    visible=page.locator('#libCarts li:visible')
    assert visible.count()==1 and visible.locator('b').text_content()=='FY523'
    page.locator('#findCart').fill('no such model')
    assert page.locator('#noMatches').is_visible()
    page.locator('#findCart').fill('')
    assert visible.count()==len(expected)
    print('PASS library search with all 36 model entries')

if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        html = Path(tmp) / 'bare.html'
        subprocess.run([sys.executable, str(root / 'build.py'), '--bare', str(html)], check=True)
        executable = shutil.which('chromium') or shutil.which('google-chrome')
        browser = p.chromium.launch(executable_path=executable)
        page = browser.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('https://cwemu.test/', lambda r:r.fulfill(path=html,content_type='text/html'))
        run(page)
        assert not errors, errors
        browser.close()
