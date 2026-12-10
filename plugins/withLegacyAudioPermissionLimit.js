const { withAndroidManifest } = require('expo/config-plugins');

module.exports = (config) =>
  withAndroidManifest(config, (config) => {
    const permissions = config.modResults.manifest['uses-permission'] ?? [];
    const legacyAudioPermission = permissions.find(
      (permission) => permission.$['android:name'] === 'android.permission.READ_EXTERNAL_STORAGE',
    );

    if (legacyAudioPermission) {
      legacyAudioPermission.$['android:maxSdkVersion'] = '32';
    }

    return config;
  });
