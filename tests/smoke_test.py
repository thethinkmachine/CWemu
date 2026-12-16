"""Optional tests. Requires Python Playwright and Chromium. Uses a disposable context."""
from pathlib import Path
import hashlib, shutil, subprocess, sys, time
from playwright.sync_api import sync_playwright

def run(chromium):
    executable=shutil.which('chromium') or shutil.which('google-chrome')
    browser=chromium.launch(executable_path=executable,headless=True)
    page=browser.new_page()
    errors, urls=[],[]
    page.on('pageerror',lambda exc: errors.append(str(exc)))
    page.on('request',lambda req: urls.append(req.url))
    page.goto('http://127.0.0.1:8765/')
    def ready():
        page.locator('#message').wait_for(state='hidden',timeout=10000)
        assert page.locator('#fw').text_content()=='EY-005 A (608C)'
    def display():
        # One red-channel sample per native LCD dot before CSS scaling.
        data=page.evaluate("""()=>{const bytes=ctx.getImageData(0,0,768,252).data;
          const points=[]; for(let y=0;y<252;y+=4)for(let x=0;x<768;x+=4)
            points.push(bytes[(y*768+x)*4]);return points}""")
        return hashlib.sha256(bytes(data)).hexdigest()[:12]
    def expect(name,keys,expected):
        for key in keys.split():
            page.keyboard.press(key)
        for _ in range(25):
            page.wait_for_timeout(110)
            actual=display()
            if expected==actual:
                print('PASS',name,expected)
                return
        raise AssertionError((name,actual,expected))
    ready()
    assert page.locator('#keys button').count()==48
    for w,h in [(320,650),(390,844),(480,320),(844,390),(1366,768),(1440,950)]:
        page.set_viewport_size({'width':w,'height':h})
        assert page.evaluate("""()=>document.body.scrollWidth<=innerWidth && document.body.scrollHeight<=innerHeight &&
          [...document.querySelectorAll('#keys button')].every(b=>{
          const r=b.querySelector('.cap').getBoundingClientRect();
          return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})""")
    home, four='e93edb012148','5c8284d35157'
    expect('Home','',home)
    expect('2 + 2','Enter 2 + 2 Enter',four)
    page.wait_for_timeout(650)
    page.reload()
    ready()
    expect('Ans after reload','n Enter','4345a36cc58a')
    expect('fraction','a 1 / 2 Enter','d8e6dd314b15')
    expect('approximation','q Enter','10b8ed7d5a14')
    expect('square root of 81','a r 8 1 Enter','952f79b635f7')
    expect('sin 30 degrees','a s 3 0 ) Enter','2f19ebf11612')
    expect('QR display','q x','6912f2407821')
    expect('settings','a w','e475326fadaf')
    expect('return to Home','h',home)
    expect('statistics','ArrowRight Enter','0fc219340f44')
    expect('table','h ArrowDown Enter','7beb373e91eb')
    page.locator('[data-id="ff"]').click()
    page.wait_for_timeout(1500)
    ready()
    expect('ON retains Table','','7beb373e91eb')
    page.locator('#zoom').click()
    expect('zoom and keyboard','Home','3939887b69c7')
    with page.expect_download() as download:
        page.locator('#saveLCD').click()
    png=download.value.path().read_bytes()
    assert download.value.suggested_filename=='CWemu-EY005.png'
    assert png[:8]==bytes.fromhex('89504e470d0a1a0a') and png[16:24]==bytes.fromhex('00000300000000fc')
    print('PASS LCD snapshot name and pixel dimensions')
    page.keyboard.press('Escape')
    page.locator('#info').click()
    page.on('dialog',lambda dialog:dialog.accept())
    page.locator('#reset').click()
    page.wait_for_load_state()
    ready()
    expect('clear memory','',home)
    for key in ('36','10','30','10','60'):
        page.locator('[data-id="'+key+'"]').click()
    expect('pointer keypad','',four)
    page.keyboard.press('q')
    page.keyboard.press('a')
    page.locator('#panel.off').wait_for(timeout=3000)
    page.keyboard.press('7')
    assert page.locator('#panel.off').count()==1
    print('PASS Shift + AC blanks LCD until ON')
    page.locator('[data-id="ff"]').click()
    page.locator('#panel.off').wait_for(state='detached',timeout=5000)
    expect('Ans after wake','n Enter','4345a36cc58a')
    page.set_viewport_size({'width':390,'height':844})
    def change(target,via_key=False):
        if via_key:
            page.keyboard.press('m')
            page.keyboard.press('Enter')
        else:
            page.locator('#romBtn').click()
            page.wait_for_timeout(750)
            page.locator('.cart'+str(target)).click()
        page.locator('#unit:not(.flipped)').wait_for(state='attached',timeout=7000)
        page.wait_for_timeout(700)
        assert page.locator('#fw').text_content()==['EY-005 A (608C)','FY-523 A (1453)'][target]
    change(1)
    expect('Plus Home','','2b9684e18c3f')
    expect('Plus 7 + 8','Enter 7 + 8 Enter','f5fd59d9232f')
    page.emulate_media(reduced_motion='reduce')
    change(0,True)
    expect('991 screen preserved','','4345a36cc58a')
    change(1,True)
    expect('Plus screen preserved','','f5fd59d9232f')
    expect('Plus Shift + Catalog','a q k','6eb79e8531cc')
    page.wait_for_timeout(650)
    page.reload()
    page.locator('#message').wait_for(state='hidden',timeout=10000)
    assert page.locator('#fw').text_content()=='FY-523 A (1453)'
    expect('Plus Ans after reload','n Enter','b7175690c369')
    page.keyboard.press('m')
    page.keyboard.press('Escape')
    expect('Cancel swap','','b7175690c369')
    page.locator('#info').click()
    page.locator('#reset').click()
    page.locator('#message').wait_for(state='hidden',timeout=10000)
    expect('Clear Plus memory','','2b9684e18c3f')
    change(0,True)
    expect('991 memory isolated','n Enter','4345a36cc58a')
    assert not errors,errors
    assert all(url.removeprefix('blob:').startswith('http://127.0.0.1:8765/') for url in urls if not url.startswith('data:')), [url[:96] for url in urls]
    print('PASS no external requests or page errors')
    browser.close()

if __name__=='__main__':
    path=sys.argv[1] if len(sys.argv)>1 else 'CWemu.html'
    server=subprocess.Popen([sys.executable,str(Path(__file__).resolve().parent.parent/'serve.py'),path])
    try:
        time.sleep(.4)
        with sync_playwright() as p:
            if server.poll() is not None:
                sys.exit('Local server could not start. Check port 8765 and the HTML path.')
            run(p.chromium)
    finally:
        server.terminate()
        server.wait()
