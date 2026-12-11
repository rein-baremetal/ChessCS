# Chess CS

An offline chess trainer for Android. Learn traps, finish games with clean mates, and play Stockfish at any strength while every move is graded.

- **Engine:** the real Stockfish, compiled with the NDK and run inside the app. No internet permission.
- **Shell:** Kotlin (`MainActivity`, `EngineBridge`), a C++ bridge (`app/src/main/cpp`) and a WebView that hosts the interface.
- **Interface:** HTML, CSS and JS in `web/`, inlined into one page by `scripts/build-web.js`.
- **Practice:** 11 traps (guided, recall and surprise modes with mastery) and 9 mating patterns.
- **Play:** Elo 1320 to full strength, per-move grades (best, good, inaccuracy, mistake, blunder), live coach, trap tips, accuracy report, review with eval graph, PGN share.
- **Analyze:** free board with live Stockfish lines (3 lines), FEN/PGN loading.
- **Progress:** XP, levels, streaks, achievements, backup and restore. All stored on the device.

## Build with GitHub Actions

1. Create a repository and push everything in this folder.
2. Open the **Actions** tab and run **Build Chess CS** (it also runs on every push).
3. Download the `ChessCS-sf17` artifact. It holds the `.apk` and `.aab`.

The workflow downloads the Stockfish network for you (`scripts/fetch-nets.sh`), so the repository stays small.

### Engine choice

| Choice | Stockfish | Network | APK size | Status |
| --- | --- | --- | --- | --- |
| `sf17` (default) | 17.1 | 75 MB + 3.5 MB | about 85 MB | Tested on the host with a real search |
| `master` | the source in `engine_a/master` | 138 MB | about 140 MB | Compiles with the bridge; search not tested here |

Pick it in **Run workflow**, or build locally with `-PsfEngine=master`.

### Signing (optional)

Without secrets the release build is signed with the debug key, which is fine for installing on your own phone. For a Play Store build add these repository secrets: `CS_KEYSTORE_BASE64`, `CS_KEYSTORE_PASSWORD`, `CS_KEY_ALIAS`, `CS_KEY_PASSWORD`.

## Build locally

Needs JDK 17, the Android SDK and NDK, and Node.

```
bash scripts/fetch-nets.sh sf17
node scripts/build-web.js
./gradlew assembleRelease
```

## Tests

- `tests/native/host_test.cpp` runs the C++ bridge on a PC against a real Stockfish. Build with `-DCHESSCS_HOST_TEST=ON`.
- `tests/web` has a Playwright suite (`ui_smoke.js`, `stress.js`, `adapter_test.js`, `native_game.js`) for the interface and the engine adapter, plus checkers for the trap data (`verify.js` for legality, `sfcheck.js` for Stockfish evaluation of every line).

## Known limits

- The Kotlin code and the Gradle build were written and reviewed by hand but not compiled by the author. If the first run fails, the log will name the line.
- The built-in JavaScript engine is only a fallback for browsers. Its grades are rough. In the app, Stockfish does the grading.

## Licences

Chess CS is released under the **GPL v3**, because it contains Stockfish (GPL v3, see `engine_*/*/Copying.txt`).

- Piece artwork: cburnett set (GPL v2 or later).
- Fonts: Inter and JetBrains Mono (SIL OFL).
- Rules for the web preview: chess.js (BSD 2-clause).
