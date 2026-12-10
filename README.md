# Melody

Melody is a lightweight, Android-first music player for audio stored locally on the device. It is designed to work offline, without accounts, ads, or a backend.

## Technology stack

- React Native and Expo SDK 58
- TypeScript and Expo Router
- React Native `StyleSheet`
- Lucide React Native icons
- Expo Media Library for Android audio discovery
- React Native Track Player 4.1.2 for native audio playback and media controls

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

Audio playback requires a native development build; Expo Go does not include React Native Track Player. Run `npx expo run:android` after installing the dependencies, or create a development build with EAS.

## Current implementation status

- Expo Router stack navigation with a home route and player route.
- Dark-themed, responsive library and player UI foundations.
- Reusable artwork, song-row, empty-state, and playback-control components.
- Typed song metadata and duration formatting.
- Android audio permission flow, MediaStore-backed audio discovery, and manual refresh.
- Native playback queue, play/pause, previous/next, seek, progress, and Android media controls.
- The Media Library API provides filenames, durations, and creation times; it does not expose embedded artist, album, or cover-art tags, so those remain empty when unavailable.

## Planned features

1. Validate audio discovery and playback on Android devices across supported OS versions.
2. Verify lock-screen, notification, Bluetooth/headset, and interruption behavior on physical hardware.
3. If full embedded tags and artwork are required, add a compatible Android MediaStore metadata reader without broad file-system scanning.
