# The Consent Loop

A pure static, single-page psychological horror game built with Three.js (`0.160.0`) and the Web Audio API. Every 3D prop, canvas texture, ambient pad, and positional sound effect is generated procedurally in code.

## File Structure

- `index.html` — Single-page shell, import map for Three.js `0.160.0`, Google Fonts (`Inter`, `JetBrains Mono`), and clinical HUD/handoff overlays.
- `style.css` — Layout and styling for the sterile initialization modal, bottom-left terminal (`380px × 40%`), top-right audit log (`260px × 30%`), centered consent button, progress bar (`300px × 8px`), and `.docx`-styled final handoff screen.
- `main.js` — Game loop, `PointerLockControls`, AABB collision, `PACING` configuration, scripted set-piece state machine, and terminal command routing.
- `scenes.js` — Hand-authored scene builders for the Entry/Starting Office and all five scripted set pieces (`corridorLoop`, `rearrangingRoom`, `delayedMirror`, `serverRoom`, `copyRoom`).
- `geometry.js` — Procedural `THREE.Group` prop builders using Three.js primitives and `InstancedMesh` (mug, chair, desk, monitor, door with hinge pivot, fluorescent light, server rack with 23 instanced drives, lathe bathroom sink, exit sign, filing cabinet, sticky note, vending machine, concrete+scanline walls).
- `textures.js` — Procedural `THREE.CanvasTexture` generators (`NearestFilter`, no mipmaps) for noise, scanlines, concrete, carpet, tiles, live monitor screens, exit signs, nameplates, sticky notes, and signage.
- `audio.js` — Procedural `AudioEngine` using Web Audio API (`AudioContext`, `ConvolverNode` impulse responses, `PannerNode`, `rumble`, `whisper`, `creak`, `footstep`, `chimeCorrect`, `chimeWrong`, `dissonantHum`, `silenceCut`, `uiClick`, `uiType`, and the looping ambient pad with final handoff dissonance).
- `ui.js` — Terminal parser, audit log recorder, consent button degradation mechanics, progress bar inversion, `silenceCut(1500)` critical message delivery, and final `.docx` handoff renderer.
- `DESIGNER_NOTES.md` — Builder reference covering the three design pillars across all five set pieces.

## Serving Locally

Because the application uses ES modules and `importmap`, serve the directory over HTTP rather than opening `index.html` via `file://`:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in Chrome, Edge, Firefox, or Safari.

## Deploying to GitHub Pages

1. Push the repository to GitHub with `index.html` at the repository root.
2. In **Settings → Pages**, set the source to **GitHub Actions** (using `.github/workflows/deploy.yml`) or **Deploy from a branch** (`main`, `/ (root)`).
3. No build step, bundler, or backend environment variables are required.

## Adjusting Pacing Timings

All timing thresholds are centralized in the exported `PACING` object at the top of `main.js`:

- `phantomLogStartSec` — Seconds elapsed before unregistered phantom entries begin appearing in the audit log (default `210`).
- `phantomLogMinIntervalSec` / `phantomLogMaxIntervalSec` — Random cadence (`60–120s`) for unregistered audit entries.
- `whisperMinIntervalSec` / `whisperMaxIntervalSec` — Cadence (`8–20s`) for positional ambient whispers after Set Piece 1 Loop 3.
- `rearrangingSwapFrames` — Hidden frames required before hidden chairs swap in Set Piece 2 (`120` = 2s at 60fps).
- `rearrangingClickMinSec` / `rearrangingClickMaxSec` & `rearrangingFootstepMinSec` / `rearrangingFootstepMaxSec` — Audio cue intervals in Set Piece 2.
- `mirrorDelayFrames` — Ring buffer length for Set Piece 3 (`120` = 2s delay).
- `mirrorSilenceCutSec` / `mirrorSilenceDurationMs` — When and how long audio drops in Set Piece 3 (`6.0s`, `2000ms`).
- `flashlightDimMs` / `flashlightRestoreMs` — Tween durations in Set Piece 4 (`800ms` dim, `1200ms` restore).

## Adding New Set Pieces

1. Add a scene builder function `createYourSetPieceScene()` in `scenes.js` returning `{ id, sectorLabel, reverbEnv, root, colliders, bounds, spawn, spawnYaw, exitDoor, ... }`.
2. Build room walls using `createConcreteWallPanel` or `createWallWithDoorway` so the 20% scanline overlay and concrete textures stay consistent.
3. Register the new `sceneId` in `ConsentLoopGame.loadScene(sceneId)` and add a per-frame `updateYourSetPiece(dt)` branch in `ConsentLoopGame._loop()` in `main.js`.
4. Wire the previous scene's exit threshold to `this.loadScene('yourSetPiece')` and point your scene's exit threshold to the next scene.
