# Building a private copy of CWemu

You need Python 3.9 or later. The build uses only the standard library. The repository doesn't include firmware, simulator files or the generated HTML: supply your own.

```text
build.py
cartridges.json         the cartridges to build in
inputs/
  EY005/core.dat
  FY523/core.dat
  FY523/simlib.wasm     extra model profiles (see below)
lib/
  simlib.js
  simlib.wasm           offline simulator
```

### Simulator files

CWemu drives the simulator through its own interface, [src/sim.js](../src/sim.js). It supports one simulator build, recognised by SHA-256:

| File | SHA-256 |
| --- | --- |
| `lib/simlib.js` | `2d7ec20118596a345675493a77dc0c5d15b73ac1ae26551a7c2e635b4a5a1cbe` |
| `lib/simlib.wasm` | `39a51ac94a523fee6dd0d7dbfd1a6f4f395b35f99ddb97f3b283a4c80dd8858e` |

The build stops if either file differs. ROMs are checked against the hashes in the manifest.

```sh
python3 build.py
python3 serve.py
```

Open [localhost:8765](http://127.0.0.1:8765/) and stop the server with Ctrl+C. On Windows, use `py` in place of `python3`. If your browser allows local workers, you can also open `CWemu.html` directly. Keep that file private: it contains every ROM you built in.

To build from a different cartridge list, run `python3 build.py --manifest other.json [output.html]`. Paths inside a manifest are relative to the project folder.

## Cartridges

[cartridges.json](../cartridges.json) lists the cartridges in bay order. The default list has EY005 and FY523. [cartridges.cw.json](../cartridges.cw.json) lists 36 CW-family ROMs, each tested to boot to its home menu. It expects each file at `inputs/<ID>/core.dat`, and the resulting HTML is about 55 MB.

### Add a cartridge

1. Put the ROM at `inputs/<ID>/core.dat`, where `<ID>` is the model ID, such as `EY029`.
2. Add an entry to the manifest with its `id`, `rom` path and `sha256` hash.
3. Set `firmware` to the version string the ROM reports. If you don't know it, use any placeholder and build. Swapping to that cartridge fails with *Unrecognized firmware* followed by the real string.
4. If the model needs one, add a `profile` (see below), then rebuild.

```json
{
  "id": "EY029",
  "rom": "inputs/EY029/core.dat",
  "sha256": "…",
  "firmware": "EY-029 A (0CB7)",
  "profile": "inputs/FY523/simlib.wasm"
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Model ID, such as `EY005` |
| `name` | no | Label on the cartridge, in the bay and in About. The default is `id` |
| `rom` | yes | Path to the model's `core.dat` |
| `sha256` | yes | SHA-256 hash of that file |
| `firmware` | yes | Version string the firmware must report, such as `EY-005 A (608C)` |
| `profile` | some models | Simulator build containing the model's profile |
| `storage` | no | Browser storage key for the model's memory. The default comes from the ID and hash |
| `title` | no | Text under the wordmark on the calculator face. The default is `id` |
| `theme` | no | CSS class that restyles the face, such as `plus` |
| `labels` | no | Extra shifted key legends, keyed by two-digit key ID |
| `colors` | no | Cartridge and bay colours: `accent`, `plastic`, `paint`, `ink`, `wave`, `led`, `edge` |
| `solar` | no | Keep the ☼ symbol lit in the LCD's status row |

### Models the simulator doesn't list

The offline simulator knows 16 EY models and EZ231. A newer `simlib.wasm` that lists more models can supply the rest: the 20 extra profiles in the extended manifest include the FY5xx series and EY029–EY032, EY047, EY090 and EY091. For any of those, set `profile` to that file. Only that model's profile is used. The newer simulator is never run. At startup, the cartridge's worker writes the profile into its own private copy of the simulator, so other cartridges are unaffected. The build stops with an error if the file has no profile for the model.

### Faceplates

CWemu selects the faceplate by model ID for built-in and imported cartridges, including cartridges already saved in this browser. The 36 entries in the extended manifest have model-specific colors, keycaps, Shift legends and shortcuts. Models can share a design. The renderers in [faces.js](../src/faces.js) and [faces.css](../src/faces.css) draw the controls locally. No external artwork is loaded.

The faceplates are CWemu’s own designs: case, lettering and icons are original. Key positions follow each model’s keypad so that every key does what its label says. The Back key uses the curved arrow alone. The Shortcuts panel changes with the current keypad. For example, on FY529–FY532, **X** follows the variable to its new position, **F** enters the shifted function, and **J** selects degrees, minutes and seconds.
