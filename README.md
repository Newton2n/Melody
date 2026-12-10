# Melody

Melody is a lightweight, Android-first music player for audio stored locally on the device. It is designed to work offline, without accounts, ads, or a backend.

## Technology stack

- React Native and Expo SDK 58
- TypeScript and Expo Router
- React Native `StyleSheet`
- Lucide React Native icons
- Expo Media Library for granular Android audio-permission handling
- A small local Expo module for MediaStore audio discovery, song tags, added timestamps, and album-art paths
- Expo Audio for native playback, queues, background playback, and Android media controls

## Installation

```sh
npm install
```

## Development commands

```sh
npm run start
npm run android
npm run web
npm run lint
npx tsc --noEmit
```

Background playback and the local MediaStore module require a custom Android build. Expo Go does not include Melody's local native module or configured background service. For local Android development, sync the native project after adding native dependencies or changing native configuration, then compile and install:

```sh
npx expo prebuild --platform android
npm run android
```

EAS Build runs prebuild from the project configuration automatically.

`MediaStoreAudio` is a local Expo module under `modules/`, registered through Expo autolinking. It is not an npm dependency and does not need a separate config plugin. If the app reports `Cannot find native module 'MediaStoreAudio'`, the installed binary is Expo Go or predates the module. Build and install a fresh EAS APK, or run local prebuild followed by `npm run android`; a Metro reload or TypeScript check cannot add native code to an existing app binary.

## EAS Android builds

The Android application ID remains `com.newtonbepari.Melody`. EAS uses remote Android build-number management: the first remote build initializes `versionCode` from the project (currently `1` when unset), and production builds increment it. The user-facing app version remains `1.0.0` until changed in `app.json`.

Install the EAS CLI and authenticate:

```sh
npm install --global eas-cli
eas login
eas whoami
```

This project does not yet have an Expo EAS project ID. After logging in, configure/link the project through the official EAS flow:

```sh
eas build:configure
```

Choose Android when prompted. EAS may update `app.json` with the account-specific project ID; do not invent or copy one from another project.

### Development APK

The development profile builds an installable APK with `expo-dev-client` and native debugging tools. Install this build when iterating against the development server or debugging native modules:

```sh
eas build --platform android --profile development
npx expo start --dev-client
```

### Preview APK

The preview profile builds a release-style APK for direct installation. It contains no Expo development client and is the recommended build for testing Melody as a normal Android app:

```sh
eas build --platform android --profile preview
```

When EAS finishes, open the build details page from the CLI link or the EAS dashboard, download the APK artifact to the phone, and install it. If Android blocks the installation, allow the browser or file manager to install unknown apps, then open the downloaded APK.

### Production AAB

The production profile creates a signed Android App Bundle for a future Play Store release. EAS manages the Android signing credentials; the profile does not include development tools. This command only creates a build and does not submit it to Google Play:

```sh
eas build --platform android --profile production
```

The profiles are defined in `eas.json`: development and preview output APKs; production outputs an AAB. EAS Build will run Expo prebuild and autolink the local `modules/media-store-audio` module. Rebuild after changing native dependencies or app configuration; a JavaScript reload cannot add native code to an installed APK. Development and preview builds use the existing same Android package ID, so installing one replaces the other on a device.

## Current implementation status

- Expo Router stack navigation with a home route and player route, plus a persistent Library / Now Playing bottom navigation.
- Black and deep-red design system with shared color, spacing, typography, and radius tokens across library, player, sheets, and navigation.
- Reusable artwork, song-row, empty-state, bottom-sheet, and playback-control components.
- Typed song metadata and duration formatting.
- Android audio permission flow, MediaStore-backed discovery of every audio file Android classifies as music (MP3, M4A/AAC, FLAC, OGG, WAV, and others), and manual refresh.
- Android MediaStore `TITLE`, `ARTIST`, `ALBUM`, `ALBUM_ID`, `DATE_ADDED`, and actual album thumbnails. The metadata scan stays fast by reporting only artwork that is already cached; the UI extracts missing covers lazily in small batches and keeps real artwork for screen and native media-session use.
- Fixed Songs header, searchable/sortable FlatList, shuffle-all playback queue, and an elevated persistent mini-player with progress, repeat, and play/pause controls.
- Expo Audio playback queue, play/pause, previous/next, seek, progress, queue shuffle/repeat, and Android media controls.
- Android notification permission is requested once per app session when a queue is first started; denial leaves playback usable and is surfaced on the Player screen.
- Media library results are cached in memory until explicit refresh; sort/search and route changes do not rescan MediaStore.
- Playback state is mirrored from the native audio playlist. Actions, library/current-song state, queue state, and 500 ms progress updates use separate contexts, so progress ticks only rerender the progress indicators while the queue/player persist across route changes.

## Planned features

1. Validate audio discovery, metadata, artwork, and playback on Android devices across supported OS versions.
2. Verify lock-screen, notification, Bluetooth/headset, and interruption behavior on physical hardware.

## Validation checklist

### Code and build checks

- [x] `npm run lint`
- [x] `npx tsc --noEmit`
- [x] Expo Android autolinking resolves `@melody/media-store-audio`.
- [x] Android Kotlin compilation includes the local MediaStore module.
- [x] Android JS export succeeds.

### Android development-build checks

These require installing the custom build on an Android device or emulator. They have not been run in this environment.

- [ ] No `MediaStoreAudio` native module error at runtime.
- [ ] Android media permission can be granted and denial is handled.
- [ ] Real local songs, metadata, and available artwork appear; no hardcoded songs.
- [ ] Empty, inaccessible, or deleted files are handled.
- [ ] Song list remains responsive with thousands of tracks.
- [ ] A-Z, Z-A, newest, oldest, and shuffle use discovered library data.
- [ ] Shuffle and repeat change the actual native playback queue/mode.
- [ ] Mini-player and full-player artwork, metadata, controls, seek, and progress match playback.
- [ ] App controls remain synchronized with the native queue across route changes.

### Physical Android media-controls checklist

These checks require a native Android build and a physical device. They have not yet been run on a physical Android device.

- [ ] Notification shows the current song title.
- [ ] Notification shows the current artist.
- [ ] Notification shows actual album artwork when MediaStore provides it.
- [ ] Notification Play/Pause works.
- [ ] Notification Previous works.
- [ ] Notification Next works.
- [ ] Lock screen shows current song information.
- [ ] Lock screen shows actual album artwork when available.
- [ ] Lock-screen Play/Pause works.
- [ ] Lock-screen Previous works.
- [ ] Lock-screen Next works.
- [ ] Playback continues while the app is in the background.
- [ ] Playback continues while the phone is locked.
- [ ] Track changes update notification and lock-screen metadata.
- [ ] Playback state stays synchronized across the app, notification, and lock screen.
- [ ] No duplicate media notifications or playback sessions appear.
