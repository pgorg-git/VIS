# VIS – notes for Claude

## Launch reminder
When the user says they are launching the app (e.g. "ich launche", "launch", "veröffentlichen",
"App Store einreichen"), go through `LAUNCH.md` with them: list every open item (`[ ]`) and say
which ones you can do yourself. Tick items off in `LAUNCH.md` when they are done.
Add new launch-only to-dos to `LAUNCH.md` instead of only mentioning them in chat.

## Branches
- `ios`: the Capacitor iOS app. `main`: the live web app / PWA (GitHub Pages). Never break `main`.
- Every change goes to both: commit on `ios`, then cherry-pick onto `origin/main`
  (fetch and merge `origin/ios` first; the user commits too – never overwrite their work).
- iOS-only, never on `main`: `src/native.ts`, Swift plugins, alternate icon sets, the pbxproj,
  `src/widgets.ts` and its hook in `App.tsx`.
- Main-only: the MediaPipe push-up web counter (`src/pushupWeb.ts`, `public/mediapipe/`).
