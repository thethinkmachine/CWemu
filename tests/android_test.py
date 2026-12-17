"""Android layout and touch regression tests. No SDK or user files needed."""
from desktop_test import firmware, root
from playwright.sync_api import sync_playwright
import subprocess
import shutil


def run(page):
    page.add_init_script("""window.taps=0;
        window.CWAndroid={ready(){},feedback(){taps++},
            preferences(light,awake){window.prefs=[light,awake]}};""")
    page.route('https://cwemu.test/', lambda r:r.fulfill(
        path=root/'dist-android/index.html',content_type='text/html'))
    page.goto('https://cwemu.test/')
    page.locator('#pickFiles').wait_for()
    assert page.locator('#pickFolder').is_hidden()
    assert page.evaluate('cwBack()')
    page.evaluate(r"""async fake=>{
      workerSource=['const SIM_WASM=null;',library.sim,library.worker,fake,
        'device.saveRAM=()=>new Uint8Array(CW.RAM_LEN);'].join('\n');
      const records=['EY005','FY523','FY535'].map(id=>({
        id,key:id,name:id,title:id,fw:'test',sha256:id,profile:[]}));
      for(const m of records)await store.put('rom:'+m.id,new Uint8Array(1));
      await store.put('carts',records);
      setMachines(await loadRecords());buildCarts();setFace(0);placeCards();
      start(0);
    }""",firmware)
    page.locator('#fw',has_text='test').wait_for(state='attached')
    page.evaluate("machines[0].worker.postMessage({ready:true})")
    page.locator('#message').wait_for(state='hidden')
    assert page.evaluate('machines[0].lazyROM')
    for width,height in [(320,640),(412,915),(844,390),(640,360),(800,1280),(1140,800)]:
        page.set_viewport_size({'width':width,'height':height})
        page.evaluate('cwInsets(8,25,8,19)')
        page.wait_for_timeout(120)
        assert page.evaluate("""()=>[el('front'),...buttons.values()].every(b=>{
          const r=b.getBoundingClientRect();
          return r.top>=25 && r.bottom<=innerHeight-18 && r.left>=7 && r.right<=innerWidth-7;
        })"""),(width,height)
    assert page.locator('#shelf').is_visible()
    page.locator('#handle').tap()
    page.locator('#surface').select_option('black')
    page.locator('#awake').tap()
    assert page.evaluate("prefs.join()")== 'false,true'
    page.locator('#sidebar').tap()
    assert page.locator('#shelf').is_hidden()
    assert page.evaluate("cwBack()")
    page.locator('[data-id="02"]').tap()
    assert page.evaluate('taps')==1
    page.wait_for_function('()=>machines[0].screen.pixels[257]===3')
    arrow=page.locator('[data-id="37"]')
    arrow.hover()
    page.mouse.down()
    page.wait_for_function('()=>machines[0].screen.pixels[259]===3',timeout=3000)
    page.mouse.up()
    page.evaluate("""()=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
    }""")
    assert page.evaluate('machines[0].paused && !prefs[1]')
    page.evaluate("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))")
    assert page.evaluate('!machines[0].paused && prefs[1]')
    page.evaluate("""()=>{
      const b=el('panel');
      for(const [type,x] of [['pointerdown',200],['pointerup',40]])
        b.dispatchEvent(new PointerEvent(type,{bubbles:true,clientX:x,clientY:110}));
    }""")
    page.wait_for_function('()=>!!machines[1].worker')
    page.evaluate("machines[1].worker.postMessage({ready:true})")
    page.wait_for_function('()=>active===1&&!swapping')
    assert page.evaluate("machines[0].paused||!machines[0].worker")
    assert page.evaluate("readLocal(preference)==='FY523'")
    page.evaluate("flip(true)")
    assert page.evaluate("cwBack()&&!bayOpen")
    assert not page.evaluate('cwBack()')
    page.evaluate("removeCartridge('FY535')")
    page.evaluate("el('undo').onclick()")
    assert page.evaluate("store.get('rom:FY535').then(x=>x.length===1)")
    print('PASS Android layouts, insets, preferences, haptics, gestures, Back and cartridge memory')


if __name__=='__main__':
    subprocess.run(['node','build-web.mjs','--android'],cwd=root/'desktop',check=True)
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'))
        page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        run(page)
        assert not errors,errors
        browser.close()
