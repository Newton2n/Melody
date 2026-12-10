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

Background playback and the local MediaStore module require a native development build. Run `npx expo run:android` after installing the dependencies, or create a development build with EAS. Expo Go does not include Melody's local native module or configured background service.

## Current implementation status

- Expo Router stack navigation with a home route and player route.
- Dark-themed, responsive library and player UI foundations.
- Reusable artwork, song-row, empty-state, and playback-control components.
- Typed song metadata and duration formatting.
- Android audio permission flow, MediaStore-backed audio discovery, and manual refresh.
- Android MediaStore `TITLE`, `ARTIST`, `ALBUM`, `DATE_ADDED`, and available album artwork, with filename/nullable fallbacks for missing tags.
- Fixed Songs header, searchable/sortable FlatList, shuffle-all playback queue, and persistent mini-player.
- Expo Audio playback queue, play/pause, previous/next, seek, progress, and Android media controls.
- Android notification permission is requested when a queue is first started; denial leaves playback usable and is surfaced on the Player screen.
- Playback state is mirrored from the native audio playlist; the queue and player instance persist across route changes.

## Planned features

1. Validate audio discovery, metadata, artwork, and playback on Android devices across supported OS versions.
2. Verify lock-screen, notification, Bluetooth/headset, and interruption behavior on physical hardware.

## Physical Android media-controls checklist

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
