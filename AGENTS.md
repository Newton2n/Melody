# Melody project guide

## Project overview

Melody is a lightweight, Android-first music player for audio stored on the user's device. It is intended to be offline-only, with no advertising, authentication, backend, or database.

## Technology stack

- React Native with Expo SDK 58.1.2 and React Native 0.88.2
- TypeScript and Expo Router
- React Native `StyleSheet` for styling
- Lucide React Native for icons
- Expo Media Library for granular Android audio-permission handling
- Local Expo Modules API module for Android MediaStore audio discovery, metadata, and artwork
- Expo Audio for native playback, queue management, and background media controls

## Architecture rules

- Keep route components focused on presentation and user interaction.
- Keep media discovery separate from audio playback.
- Keep playback state separate from navigation state.
- Reuse focused components; avoid global state until a concrete need exists.
- Do not add a backend, database, authentication, ads, or unrelated features.
- Keep one active native audio playlist independent of route mounts; mutate its queue in place.
- Keep the native player authoritative and mirror its events in the root playback provider.
- Cache MediaStore results in memory until an explicit refresh; sorting, searching, and navigation must not rescan the library.
- Treat Android media permissions and native build requirements explicitly.
- Rebuild and reinstall the Android app after changing the local MediaStore module; Expo Go cannot load it.
- Use MediaStore `DATE_ADDED` for added-time sorting; never substitute file creation or modification times.
- Pass only actual, available song tags and artwork to the Android media session; missing metadata stays nullable.

## Folder structure

Routes live in `src/app/`, following the existing Expo Router setup.

```text
src/
  app/                 # Expo Router routes and layouts
  components/
    common/            # Shared empty states and section headers
    music/             # Artwork and song-list UI
    player/            # Playback presentation controls
  constants/           # Theme colors and app-wide layout values
  hooks/               # Music-library and playback state hooks
  services/            # Music discovery and native audio-player code
  types/               # Shared domain types
  utils/               # Small, reusable pure helpers
assets/
  fonts/
  icons/
  images/
modules/
  media-store-audio/    # Android MediaStore query exposed through the Expo Modules API
```

Avoid duplicate component directories and empty placeholder files.

## Coding conventions

- Use strict TypeScript and define reusable domain types in `src/types/`.
- Use `StyleSheet.create()` and shared values from `src/constants/`.
- Keep components small and give them a clear responsibility.
- Use Expo Router for navigation.
- Use nullable types for device metadata that may be missing.
- Keep native MediaStore calls inside the local module and normalize results in the music-library service.
- Surface permission and native integration errors when those features are added; do not silently substitute success-shaped results.

## Dependency rules

- Prefer Expo-compatible packages and install Expo modules with `npx expo install`.
- Check the installed Expo SDK compatibility before adding native modules.
- Keep dependencies minimal; do not add Redux, React Query, Axios, Firebase, Supabase, or backend libraries.
- Background playback requires an Android development or production build with the Expo Audio config plugin.
- Set Expo Audio's `recordAudioAndroid` option to `false`; local music playback must not request microphone permission.
- Use only audio library access. Android 13+ requests `READ_MEDIA_AUDIO` and notification permission; legacy Android versions use the platform's audio-library permission.
- Do not add Zustand unless playback/library state demonstrates a real need.

## Future development roadmap

1. Validate audio library access, MediaStore metadata/artwork, and playback across supported Android versions and physical devices.
2. Verify notification, lock-screen, headset/Bluetooth controls, and audio interruptions on hardware.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
