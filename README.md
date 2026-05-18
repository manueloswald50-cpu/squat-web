# Squat Form Analyzer — Web

A browser-based squat form analyzer. Pose estimation runs entirely in the browser via MediaPipe Tasks Vision; no video ever leaves the user's device.

## Architecture

The codebase is split to make a future React Native port nearly mechanical:

```
src/
  core/         pure TypeScript — analysis logic, no DOM/React imports
                ports almost line-for-line to React Native
  lib/          browser adapters — DOM-specific implementations of
                interfaces defined in core/. Swap these on mobile.
  components/   React components — translate to React Native components
                (same props, state, hooks; different JSX tags)
  app/          Next.js App Router pages
```

### Rules

1. Anything in `core/` must be pure TypeScript with no `window`, `document`, `Image`, `<canvas>`, or React imports.
2. Browser APIs (camera, file I/O, canvas drawing) live in `lib/` behind small typed interfaces. The mobile port reimplements the same interfaces against React Native APIs.
3. `components/` use only React + Tailwind. No DOM-only libraries.

## Setup

Requires Node.js 18.18+.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## What's here

- The full TypeScript analyzer (geometry, rep detection, three-criterion checks, template-matching bar tracker), ported from the Python prototype.
- A working web UI: upload video → click bar end → run analysis → view annotated video and per-rep checklist.
- MediaPipe Tasks Vision wired up for pose estimation.

## React Native migration plan

When ready, run `npx create-expo-app squat-mobile` and copy `src/core/` over verbatim. Reimplement `src/lib/` against `react-native-vision-camera` + the MediaPipe React Native binding. The component tree maps 1:1 — `<div>` → `<View>`, `<button>` → `<Pressable>`, etc.
