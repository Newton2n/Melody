const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const STOP_ACTION = 'ACTION_STOP_AND_DISMISS';
const STOP_ACTION_VALUE = 'expo.modules.audio.action.STOP_AND_DISMISS';
const LEGACY_COMPACT_MARKER = '// Keep Close in the three compact media actions';
const MODERN_SLOT_MARKER = '// Close must sit in the forward slot';

function replaceRequired(content, from, to, label) {
  if (!content.includes(from)) {
    throw new Error(`[withNotificationDismissAction] Could not patch ${label}.`);
  }
  return content.split(from).join(to);
}

function patchAudioControlsService(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  const original = content;

  // --- Base patch (runs once on a pristine expo-audio install). ---------------
  if (!content.includes(STOP_ACTION)) {
    // Handle the close action intent before the regular playback actions.
    content = replaceRequired(
      content,
      '    context.mainQueue.launch {\n      when (intent?.action) {',
      `    if (intent?.action == ${STOP_ACTION}) {\n      context.mainQueue.launch {\n        stopAndDismiss()\n      }\n      return super.onStartCommand(intent, flags, startId)\n    }\n\n    context.mainQueue.launch {\n      when (intent?.action) {`,
      'onStartCommand',
    );

    content = replaceRequired(
      content,
      '  fun previousTrack() {',
      `  fun stopAndDismiss() {\n    currentPlayable?.player?.pause()\n    clearSessionInternal()\n    hideNotification()\n    stopSelf()\n  }\n\n  fun previousTrack() {`,
      'stopAndDismiss',
    );

    content = replaceRequired(
      content,
      '    const val ACTION_PREVIOUS_TRACK = "expo.modules.audio.action.PREVIOUS_TRACK"',
      `    const val ACTION_PREVIOUS_TRACK = "expo.modules.audio.action.PREVIOUS_TRACK"\n    const val ${STOP_ACTION} = "${STOP_ACTION_VALUE}"`,
      'action constant',
    );
  }

  // --- Legacy notification (Android 12L and below). --------------------------
  // MediaStyle only renders three compact actions. Put Close in that row in
  // place of Next so it is reachable from the home shade and lock screen; Next
  // is still available when the notification is expanded.
  if (!content.includes(LEGACY_COMPACT_MARKER)) {
    const closeBlock = `      builder.addAction(\n        NotificationCompat.Action(\n          android.R.drawable.ic_menu_close_clear_cancel,\n          "Close",\n          buildActionPendingIntent(${STOP_ACTION})\n        )\n      )`;

    const compactOverride = `\n      ${LEGACY_COMPACT_MARKER} (the forward slot) so\n      // it is reachable from the lock screen. Next stays in the expanded view.\n      val closeIndex = compactViewIndices.size\n      if (compactViewIndices.size > 2) {\n        compactViewIndices.removeAt(compactViewIndices.size - 1)\n      }\n      compactViewIndices.add(closeIndex)`;

    const compactCall =
      '      style.setShowActionsInCompactView(*compactViewIndices.toIntArray())';

    if (content.includes(`buildActionPendingIntent(${STOP_ACTION})`)) {
      // Upgrade a build that already has the old, expanded-only close action.
      content = replaceRequired(
        content,
        `${closeBlock}\n\n${compactCall}`,
        `${closeBlock}${compactOverride}\n\n${compactCall}`,
        'legacy compact close action (upgrade)',
      );
    } else {
      content = replaceRequired(
        content,
        compactCall,
        `${closeBlock}${compactOverride}\n\n${compactCall}`,
        'legacy compact close action',
      );
    }
  }

  // --- Media session controls (Android 13 and above). ------------------------
  // System UI shows Close in the forward slot, replacing Next in the compact
  // row; Next moves to the overflow slot so it stays in the expanded view.
  if (!content.includes(MODERN_SLOT_MARKER)) {
    const oldCloseBlock = `    mediaButtons.add(\n      CommandButton.Builder(CommandButton.ICON_UNDEFINED)\n        .setCustomIconResId(android.R.drawable.ic_menu_close_clear_cancel)\n        .setDisplayName("Close")\n        .setEnabled(true)\n        .setSessionCommand(SessionCommand(${STOP_ACTION}, Bundle.EMPTY))\n        .setSlots(CommandButton.SLOT_OVERFLOW)\n        .build()\n    )\n\n`;

    // Older patch revisions appended Close after Next. Remove it there first.
    if (content.includes(oldCloseBlock)) {
      content = content.split(oldCloseBlock).join('');
    }

    const nextBlockStart =
      '    if (currentOptions?.showNextTrack == true && playable?.supportsNextTrack == true) {';
    const closeBeforeNext = `    ${MODERN_SLOT_MARKER} so the system media controls keep it\n    // visible, including on the lock screen; Next moves to the overflow slot.\n    mediaButtons.add(\n      CommandButton.Builder(CommandButton.ICON_UNDEFINED)\n        .setCustomIconResId(android.R.drawable.ic_menu_close_clear_cancel)\n        .setDisplayName("Close")\n        .setEnabled(true)\n        .setSessionCommand(SessionCommand(${STOP_ACTION}, Bundle.EMPTY))\n        .setSlots(CommandButton.SLOT_FORWARD)\n        .build()\n    )\n\n${nextBlockStart}`;

    content = replaceRequired(
      content,
      nextBlockStart,
      closeBeforeNext,
      'close button before Next',
    );

    content = replaceRequired(
      content,
      '        CommandButton.Builder(CommandButton.ICON_NEXT)\n          .setDisplayName("Next Track")\n          .setEnabled(true)\n          .setSessionCommand(SessionCommand(ACTION_NEXT_TRACK, Bundle.EMPTY))\n          .setSlots(CommandButton.SLOT_FORWARD)',
      '        CommandButton.Builder(CommandButton.ICON_NEXT)\n          .setDisplayName("Next Track")\n          .setEnabled(true)\n          .setSessionCommand(SessionCommand(ACTION_NEXT_TRACK, Bundle.EMPTY))\n          .setSlots(CommandButton.SLOT_OVERFLOW)',
      'Next button slot',
    );

    // Close occupies the forward slot, so keep seek-forward reachable in the
    // expanded view instead of silently dropping it.
    content = replaceRequired(
      content,
      '        CommandButton.Builder(skipForwardIcon(forwardSeconds))\n          .setDisplayName("Seek Forward")\n          .setEnabled(true)\n          .setSessionCommand(SessionCommand(ACTION_SEEK_FORWARD, Bundle.EMPTY))\n          .setSlots(CommandButton.SLOT_FORWARD)',
      '        CommandButton.Builder(skipForwardIcon(forwardSeconds))\n          .setDisplayName("Seek Forward")\n          .setEnabled(true)\n          .setSessionCommand(SessionCommand(ACTION_SEEK_FORWARD, Bundle.EMPTY))\n          .setSlots(CommandButton.SLOT_OVERFLOW)',
      'Seek Forward button slot',
    );
  }

  if (content !== original) {
    fs.writeFileSync(filePath, content, 'utf8');
  }
}

function patchAudioMediaSessionCallback(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes(STOP_ACTION)) {
    return;
  }

  content = content.replace(
    '        .add(SessionCommand(AudioControlsService.ACTION_SEEK_FORWARD, Bundle.EMPTY))',
    `        .add(SessionCommand(AudioControlsService.ACTION_SEEK_FORWARD, Bundle.EMPTY))\n        .add(SessionCommand(AudioControlsService.${STOP_ACTION}, Bundle.EMPTY))`,
  );

  content = content.replace(
    '      else -> super.onCustomCommand(session, controller, command, args)',
    `      AudioControlsService.${STOP_ACTION} -> {\n        service.stopAndDismiss()\n        Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))\n      }\n      else -> super.onCustomCommand(session, controller, command, args)`,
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
