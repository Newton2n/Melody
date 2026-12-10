const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

function patchAudioControlsService(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes('ACTION_STOP_AND_DISMISS')) {
    return;
  }

  content = content.replace(
    '    context.mainQueue.launch {\n      when (intent?.action) {',
    `    if (intent?.action == ACTION_STOP_AND_DISMISS) {\n      context.mainQueue.launch {\n        stopAndDismiss()\n      }\n      return super.onStartCommand(intent, flags, startId)\n    }\n\n    context.mainQueue.launch {\n      when (intent?.action) {`,
  );

  content = content.replace(
    '      style.setShowActionsInCompactView(*compactViewIndices.toIntArray())\n    }',
    `      builder.addAction(\n        NotificationCompat.Action(\n          android.R.drawable.ic_menu_close_clear_cancel,\n          "Close",\n          buildActionPendingIntent(ACTION_STOP_AND_DISMISS)\n        )\n      )\n\n      style.setShowActionsInCompactView(*compactViewIndices.toIntArray())\n    }`,
  );

  content = content.replace(
    '    session.setCustomLayout(mediaButtons)',
    `    mediaButtons.add(\n      CommandButton.Builder(CommandButton.ICON_UNDEFINED)\n        .setCustomIconResId(android.R.drawable.ic_menu_close_clear_cancel)\n        .setDisplayName("Close")\n        .setEnabled(true)\n        .setSessionCommand(SessionCommand(ACTION_STOP_AND_DISMISS, Bundle.EMPTY))\n        .setSlots(CommandButton.SLOT_OVERFLOW)\n        .build()\n    )\n\n    session.setCustomLayout(mediaButtons)`,
  );

  content = content.replace(
    '  fun previousTrack() {',
    `  fun stopAndDismiss() {\n    currentPlayable?.player?.pause()\n    clearSessionInternal()\n    hideNotification()\n    stopSelf()\n  }\n\n  fun previousTrack() {`,
  );

  content = content.replace(
    '    const val ACTION_PREVIOUS_TRACK = "expo.modules.audio.action.PREVIOUS_TRACK"',
    `    const val ACTION_PREVIOUS_TRACK = "expo.modules.audio.action.PREVIOUS_TRACK"\n    const val ACTION_STOP_AND_DISMISS = "expo.modules.audio.action.STOP_AND_DISMISS"`,
  );

  fs.writeFileSync(filePath, content, 'utf8');
}

function patchAudioMediaSessionCallback(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes('ACTION_STOP_AND_DISMISS')) {
    return;
  }

  content = content.replace(
    '        .add(SessionCommand(AudioControlsService.ACTION_SEEK_FORWARD, Bundle.EMPTY))',
    `        .add(SessionCommand(AudioControlsService.ACTION_SEEK_FORWARD, Bundle.EMPTY))\n        .add(SessionCommand(AudioControlsService.ACTION_STOP_AND_DISMISS, Bundle.EMPTY))`,
  );

  content = content.replace(
    '      else -> super.onCustomCommand(session, controller, command, args)',
    `      AudioControlsService.ACTION_STOP_AND_DISMISS -> {\n        service.stopAndDismiss()\n        Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))\n      }\n      else -> super.onCustomCommand(session, controller, command, args)`,
  );

  fs.writeFileSync(filePath, content, 'utf8');
}

function applyPatch(projectRoot) {
  const serviceDir = path.join(
    projectRoot,
    'node_modules',
    'expo-audio',
    'android',
    'src',
    'main',
    'java',
    'expo',
    'modules',
    'audio',
    'service',
  );
  const serviceFile = path.join(serviceDir, 'AudioControlsService.kt');
  const callbackFile = path.join(serviceDir, 'AudioMediaSessionCallback.kt');

  if (fs.existsSync(serviceFile)) {
    patchAudioControlsService(serviceFile);
  }
  if (fs.existsSync(callbackFile)) {
    patchAudioMediaSessionCallback(callbackFile);
  }
}

module.exports = (config) =>
  withDangerousMod(config, [
    'android',
    (config) => {
      applyPatch(config.modRequest.projectRoot);
      return config;
    },
  ]);

module.exports.applyPatch = applyPatch;
