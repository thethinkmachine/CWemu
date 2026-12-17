# CWemu for Android

The Android app bundles a bare import page and runs offline. It uses the same ROM checks, keyboard matrix and LCD renderer as desktop. Bring your own simulator and ROM files. Use Android 8 or newer with a recent Android System WebView supporting CSS container units, WebAssembly and IndexedDB.

## Build

Install Node.js 20 or newer, Python 3.9+, stable Rust via rustup, JDK 21 and the [Tauri Android prerequisites](https://v2.tauri.app/start/prerequisites/#android). Set `JAVA_HOME`, `ANDROID_HOME` and `NDK_HOME` to the JDK, Android SDK and side-by-side NDK directories. Install SDK platforms 36 and 37, Build Tools 36.0.0 and 37.0.0, platform tools and the NDK. Run these commands from the repository root.

```sh
cd desktop
npm ci
npm run android:init
npm run android:build -- --debug --target aarch64
```

The debug APK is under `src-tauri/gen/android/app/build/outputs/apk/`. Choose `--target x86_64` for an Intel emulator. Omit the target to include all architectures. Use `npm run android:dev` with a connected device for development. For distribution, [configure release signing](https://v2.tauri.app/distribute/sign/android/) and run `npm run android:build` without `--debug`. Keep keys outside the repository.

To install the ARM64 debug package on a connected Android device with USB debugging enabled, run the following from `desktop/`.

```sh
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

The Android project is generated. Run initialization again after changing the pinned Tauri CLI. Keep edits to the activity, splash resources and build setup in `desktop/android/`. The Android page builds into its own `dist-android/` directory, separate from desktop and private firmware builds.

## Controls

- On first launch, tap **Choose files**. Select the simulator files and ROMs in the Android picker. You can select multiple files or return to add more. The last active cartridge and its user memory are restored on launch. Clearing Android app storage removes the library and saved memory.
- Tap the handle or swipe down from the housing to reveal the controls. Choose System, Light, Dark or AMOLED, turn key vibration on or off, or keep the display awake. Android's system haptic setting still applies.
- Swipe across the LCD to change cartridges. Tap the display or pinch outward to enlarge it. Pinch inward or use Back to return. Back also dismisses the tray and returns from the cartridge bay.
- Hold an arrow, page key or delete to repeat. Keys activate on touch, so start gestures away from the keypad.
- Rotate a phone for a split view. Tablets have an optional live display and cartridge list. Toggle the sidebar in the control tray.

## Memory and power

The app loads ROM bytes from IndexedDB when a cartridge is opened. It reuses a worker script and keeps up to two initialized calculators in memory, or one when WebView reports 2 GB of RAM or less. Switching away or hiding the app pauses simulation and saves user RAM. Reopening an evicted cartridge boots it from that RAM. In-progress calculations and transient UI state only survive while their worker remains alive.

## Verification

`python3 tests/android_test.py` runs against the bundled page using Chromium, Python Playwright and a simulated firmware mailbox. On a real device, check splash-to-LCD startup, Android file selection, haptics, gesture navigation, cutouts, sleep and resume, and restoration after closing the app. Check key-to-LCD latency with real firmware at the refresh rates the device supports. Rendering follows WebView's animation frames, which Android may limit for thermal or battery reasons.
