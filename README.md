<p align="center"><img src="desktop/app-icon.png" width="94" alt="CWemu calculator logo"></p>
<h1 align="center">CWemu</h1>
<p align="center">An offline scientific calculator emulator for the browser, desktop and Android.<br>Load your own firmware, swap cartridges and keep a separate memory for each calculator.</p>
<p align="center"><a href="#quick-start">Quick start</a> · <a href="#model-directory">36 models</a> · <a href="#controls">Controls</a> · <a href="#android-app">Android app</a> · <a href="#desktop-app">Desktop app</a></p>

![The EY005 faceplate, two-cartridge library and FY523 in landscape](docs/cwemu.jpg)

CWemu sends each key press to the calculator firmware and draws the LCD it returns. Each cartridge runs in a separate Web Worker. Flip the calculator over to swap ROMs, or pick one directly from **Cartridges**.

> [!IMPORTANT]
> Bring your own firmware and simulator files. Only use files you have the right to use. Keep them and any builds that contain them out of public repositories, issues and pull requests.

## Quick start

Build the import page with Python 3.9 or newer. The build uses only the standard library.

```sh
git clone https://github.com/thethinkmachine/CWemu.git
cd CWemu
python3 build.py --bare
python3 serve.py
```

1. Open [localhost on port 8765](http://127.0.0.1:8765/). On Windows, you can use `py` in place of `python3`.
2. Drop your files onto **Cartridges**, or a folder that holds them: `simlib.js`, `simlib.wasm` and any number of ROMs. Names and order don't matter. CWemu recognises each file by its contents and works out which model each ROM is for.
3. For models marked **Extra**, also add a newer `simlib.wasm`. Rename it, for example to `profiles.wasm`, so it can sit beside the first. ROMs that need it wait and are added as soon as it arrives.
4. Select **Open**. From the home menu, press **Enter**, type **2 + 2** and press **Enter** again.

CWemu runs one simulator build, recognised by the SHA-256 hashes in [docs/build.md](docs/build.md#simulator-files). It starts each ROM once before storing it in this browser. Your calculator files stay on the device. Press Ctrl+C to stop the local server.

## Model directory

Search this page for the name printed on your calculator. **EY005** is the fx-991CW and **FY523** is the fx-880BTG PLUS.

**Standard** uses the two simulator files above. **Extra** also needs a newer `simlib.wasm` that lists the model. CWemu copies only that model's profile from it.

### EY series

| Loader ID | Calculator | Profile |
| :--- | :--- | :--- |
| `EY001` | fx-82CW · Also covers fx-85CW, fx-350CW | Standard |
| `EY005` | fx-991CW · Also covers fx-570CW | Standard |
| `EY006` | fx-92 Collège | Standard |
| `EY007` | fx-92B Secondaire | Standard |
| `EY008` | fx-82SP CW · Also covers fx-85SP CW | Standard |
| `EY011` | fx-991SP CW · Also covers fx-570SP CW | Standard |
| `EY012` | fx-82DE CW · Also covers fx-85DE CW | Standard |
| `EY014` | fx-87DE CW | Standard |
| `EY015` | fx-991DE CW | Standard |
| `EY016` | fx-800DE CW | Standard |
| `EY021` | fx-82NL | Standard |
| `EY023` | fx-880BTG | Standard |
| `EY029` | fx-JP500CW | Extra |
| `EY030` | fx-JP700CW | Extra |
| `EY031` | fx-JP900CW | Extra |
| `EY032` | fx-550AZ | Extra |
| `EY036` | fx-82LA CW | Standard |
| `EY039` | fx-991LA CW · Also covers fx-570LA CW | Standard |
| `EY041` | fx-85GT CW · Also covers fx-83GT CW | Standard |
| `EY044` | fx-8200 AU | Standard |
| `EY047` | fx-810DE CW | Extra |
| `EY090` | GRAPH LIGHT | Extra |
| `EY091` | GRAPH LIGHT+ | Extra |

### FY series

| Loader ID | Calculator | Profile |
| :--- | :--- | :--- |
| `FY505` | fx-9910CW | Extra |
| `FY506` | fx-92+ Collège | Extra |
| `FY521` | fx-82NL+ | Extra |
| `FY523` | fx-880BTG PLUS | Extra |
| `FY529` | fx-JP500CWS * | Extra |
| `FY530` | fx-JP700CWS * | Extra |
| `FY531` | fx-JP900CWS * | Extra |
| `FY532` | fx-550AZS | Extra |
| `FY535` | fx-97SG CW | Extra |
| `FY540` | fx-83GT CW+ / fx-85GT CW+ | Extra |
| `FY542` | fx-991CW+ UK | Extra |
| `FY544` | fx-8200 AU II | Extra |
| `FY546` | fx-570MY CW | Extra |

“Also covers” identifies other models in the same manual. A shared manual does not establish that physical ROMs are interchangeable. The directory lists model IDs. For example, EY014 and EY015 have separate entries even though they share a manual.

\* The FY529–FY531 Japanese variants are matched by the calculator menus, the QR key and the published manuals for those models.

All 36 entries in the [extended manifest](cartridges.cw.json) have reached their home menu. EY005 and FY523 have the most extensive calculation and memory tests. Faceplates use original vectors, lettering and CSS based on model-specific keypad layouts. Case colors and solar windows may differ from retail versions.

## Controls

| Action | Keyboard |
| --- | --- |
| Open the cartridge library | Shift + L |
| Turn over the calculator | M |
| Choose and insert a cartridge | ← or →, then Enter |
| Cancel a swap or go back | Esc |
| Home / OK / EXE | H / O / Enter |
| Shift / AC | Q / A |
| Standby / wake | Q then A / F4 |
| Enlarge or restore the LCD | Z |
| See shortcuts for the current keypad | ? |

- **Swap** with M, then Enter. Repeat to return to the previous calculator. The bay has optional sound and respects reduced motion.
- **Save a display** by tapping the LCD and choosing **Save PNG**. The 768 × 252 image captures the calculator’s pixels.
- **Find a cartridge** by model ID or firmware when the library has at least five entries. **Undo** restores the last removed cartridge.

<details>
<summary>Watch a cartridge swap</summary>

<p align="center"><img src="docs/cartridge-swap.gif" width="320" alt="Cartridge exchange from EY005 to FY523"></p>
</details>

### Memory

CWemu saves 16 KiB per cartridge when browser storage is available. Up to three calculators stay live. Opening a fourth suspends the least recently used one. Answers and variables survive a restart, while an unfinished expression or the current screen can be lost.

Removing a cartridge keeps its saved memory. **About → Clear memory and restart** resets only the active calculator. Clearing site data also deletes imported files, so keep your originals.

## Android app

The [Android build and controls guide](docs/android.md) covers APK installation, importing files, gestures, the tablet sidebar and display settings.

## Desktop app

The [Tauri 2 app](desktop/) opens the import page in a frameless window. Drag the top strip to move it or double-click to maximize and restore. Window controls stay available while Cartridges is open. The LCD shows the model starting until the first nonblank frame arrives.

Install Node.js, Rust and the [system prerequisites](https://v2.tauri.app/start/prerequisites/), then run the following from the repository root.

```sh
cd desktop
npm ci
npm run dev
```

Run `npm run build` in `desktop/` to create installers under `src-tauri/target/release/bundle/`.

## Development

For a private, self-contained HTML file, follow the [build and cartridge guide](docs/build.md). It covers the default two-cartridge build, the full manifest and custom model settings.

## Test

With port 8765 free, run the optional browser tests in a Python environment with Playwright and Chromium.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/faceplates_test.py
python3 tests/desktop_test.py
python3 tests/android_test.py
python3 tests/smoke_test.py
python3 tests/library_test.py
```

`tests/faceplates_test.py` needs no ROMs or simulator files. It checks model coverage, keypad layout, hit targets and shortcuts on the bare page.

`tests/desktop_test.py` uses Node.js to build the desktop page. It checks the window controls, startup and key handling with stand-ins for Tauri and the firmware.

`tests/smoke_test.py` uses the default two-cartridge build. `tests/library_test.py` uses the bring-your-own-files build: it adds a ROM before the simulator, identifies a ROM by its contents, checks that cartridges survive a reload, tries a wrong model ID, and removes a cartridge. Together they compare LCD pixels, check keyboard and pointer input, and check that memory stays separate across swaps, resets and reloads.

## Credits and license

Created by [Shreyan Chaubey](https://github.com/thethinkmachine) · [thethinkmachine/CWemu](https://github.com/thethinkmachine/CWemu)

See the [GNU AGPL v3 license](LICENSE). The key legends use a subset of Open Sans Condensed Bold under the [Apache 2.0 license](src/fonts/LICENSE.txt).

CWemu is an independent, non-commercial educational project. It is not affiliated with, endorsed by or sponsored by any calculator manufacturer. Model names and IDs are used only to say which firmware a cartridge runs; they are trademarks of their owners. CWemu includes no firmware or simulator binaries, and the face, wordmark and icons are original designs. Firmware and simulator files remain subject to their owners' terms. Use only files you have the right to use.
