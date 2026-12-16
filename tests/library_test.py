"""Optional test of a bare build: adding, keeping, swapping and removing cartridges.

Needs Python Playwright and Chromium, plus the local inputs/ and lib/ files.
Builds dist/index.html with --bare, serves it, and uses a disposable profile.
"""
from pathlib import Path
import shutil, subprocess, sys, time
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent.parent

def check(name, cond):
    print(('PASS ' if cond else 'FAIL ') + name)
    assert cond, name

def until(page, expr, timeout=60):
    # The page's CSP forbids eval, so poll with ordinary function calls.
    end = time.time() + timeout
    while time.time() < end:
        if page.evaluate('()=>' + expr):
            return
        page.wait_for_timeout(200)
    raise AssertionError('Timed out waiting for ' + expr)

def run(chromium):
    executable = shutil.which('chromium') or shutil.which('google-chrome')
    browser = chromium.launch(executable_path=executable, headless=True)
    page = browser.new_page(viewport={'width': 640, 'height': 1100})
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.goto('http://127.0.0.1:8765/')
    page.locator('#library:not([hidden])').wait_for(timeout=5000)
    check('first run opens the Cartridges panel', page.locator('#libSim').text_content() == 'Not added')
    check('blank face says what to do', 'Cartridges' in page.locator('#message').text_content())

    # A ROM added before the simulator waits for it.
    page.locator('#libFiles').set_input_files(str(root / 'inputs/EY005/core.dat'))
    until(page, '!importing')
    check('ROM waits for the simulator', 'once simlib.js and simlib.wasm' in page.locator('#libLog').text_content())
    page.locator('#libFiles').set_input_files([str(root / p) for p in ('lib/simlib.js', 'lib/simlib.wasm')])
    until(page, 'machines.length===1')
    check('simulator files accepted', page.locator('#libSim').text_content() == 'Ready')
    check('waiting ROM added', page.evaluate('()=>machines[0].fw') == 'EY-005 A (608C)')

    # A folder with the extra profiles file. Without the hash list, the ROM is identified by its contents.
    page.evaluate('()=>{library.known={}}')
    page.locator('#libFolder').set_input_files(str(root / 'inputs/FY523'))
    until(page, 'machines.length===2')
    check('profiles file accepted', 'more models' in page.locator('#libDonor').text_content())
    check('ROM identified by its contents', page.evaluate('()=>machines[1].fw') == 'FY-523 A (1453)')

    page.evaluate("""async()=>{await addCartridge({path:'wrong.dat',bytes:machines[1].romBytes,sha:'0'.repeat(64)},'EY006')}""")
    check('wrong model ID refused', page.evaluate('()=>machines.length') == 2
          and 'did not start as EY006' in page.locator('#libLog').text_content())

    page.locator('#close').click()
    page.reload()
    page.locator('#message').wait_for(state='hidden', timeout=20000)
    check('cartridges kept after reload', page.evaluate("()=>machines.map(m=>m.id).join()") == 'EY005,FY523')
    for w, h in [(320, 650), (1440, 950)]:
        page.set_viewport_size({'width': w, 'height': h})
        check(f'page fits at {w}px with the Cartridges button',
              page.evaluate('()=>document.body.scrollWidth<=innerWidth'))
    page.set_viewport_size({'width': 640, 'height': 1100})

    target = page.evaluate('()=>machines[(active+1)%2].id')
    page.keyboard.press('m')
    page.wait_for_timeout(900)
    page.keyboard.press('Enter')
    page.locator('#unit:not(.flipped)').wait_for(state='attached', timeout=15000)
    page.wait_for_timeout(700)
    check('swap works', page.evaluate('()=>machines[active].id') == target)

    page.keyboard.press('Shift+L')
    page.get_by_role('button', name='Load EY005', exact=True).click()
    until(page, 'machines[active].id==="EY005"&&!swapping&&!bayOpen')
    check('load directly from library', page.evaluate('()=>online'))
    page.emulate_media(reduced_motion='reduce')
    page.locator('#libBtn').click()
    page.locator('#libCarts button[aria-label="Load FY523"]').click()
    until(page, 'machines[active].id==="FY523"&&!swapping&&!bayOpen')

    # Removing a lower slot renumbers surviving machines. Their workers
    # must still deliver fresh LCD frames to the currently selected face.
    page.locator('#libBtn').click()
    page.locator('#libCarts button[aria-label="Remove EY005"]').click()
    until(page, 'machines.length===1 && machines[0].id==="FY523"', 5)
    page.locator('#close').click()
    page.evaluate('window.beforeKey=canvas.toDataURL()')
    page.keyboard.press('Enter')
    until(page, 'canvas.toDataURL()!==window.beforeKey', 5)
    check('LCD still live after index change', page.locator('#romBtn').is_disabled())
    page.locator('#libBtn').click()
    page.locator('#undo').click()
    until(page, 'machines.length===2', 5)
    check('undo restores order and keeps active cartridge',
          page.evaluate('()=>active===1 && machines[active].id==="FY523" && machines[0].id==="EY005"'))
    page.locator('#libCarts button[aria-label="Remove FY523"]').click()
    until(page, 'machines.length===1', 5)
    page.reload()
    page.locator('#message').wait_for(state='hidden', timeout=20000)
    check('removal kept after reload', page.evaluate("()=>machines.map(m=>m.id).join()") == 'EY005')
    assert not errors, errors
    print('PASS no page errors')
    browser.close()

if __name__ == '__main__':
    out = root / 'dist' / 'index.html'
    subprocess.run([sys.executable, str(root / 'build.py'), '--bare', str(out)], check=True)
    server = subprocess.Popen([sys.executable, str(root / 'serve.py'), str(out)])
    try:
        time.sleep(.4)
        with sync_playwright() as p:
            if server.poll() is not None:
                sys.exit('Local server could not start. Check port 8765.')
            run(p.chromium)
    finally:
        server.terminate()
        server.wait()
