const { withAppBuildGradle } = require('expo/config-plugins');

// Big Tappa is offline-only. Release builds are made with BIG_TAPPA_RELEASE=1, which removes
// Android's INTERNET permission so the system itself guarantees the app cannot go online.
// Development builds keep it, because live reload needs to reach the dev server on this PC.

/**
 * Signs release builds with the upload key. Where the key is and its passwords are read from the
 * builder's own Gradle settings (~/.gradle/gradle.properties), never from this repository:
 *   BIG_TAPPA_UPLOAD_STORE_FILE, BIG_TAPPA_UPLOAD_KEY_ALIAS,
 *   BIG_TAPPA_UPLOAD_STORE_PASSWORD, BIG_TAPPA_UPLOAD_KEY_PASSWORD
 * Without them a release build is signed with the debug key, which is fine for trying it out
 * and useless for the store.
 */
const withUploadKey = (config) =>
  withAppBuildGradle(config, (gradle) => {
    let text = gradle.modResults.contents;
    if (text.includes('BIG_TAPPA_UPLOAD_STORE_FILE')) return gradle;
    const key = `        release {
            if (project.hasProperty('BIG_TAPPA_UPLOAD_STORE_FILE')) {
                storeFile file(BIG_TAPPA_UPLOAD_STORE_FILE)
                storePassword BIG_TAPPA_UPLOAD_STORE_PASSWORD
                keyAlias BIG_TAPPA_UPLOAD_KEY_ALIAS
                keyPassword BIG_TAPPA_UPLOAD_KEY_PASSWORD
            }
        }
`;
    const opened = text.replace(/signingConfigs \{\n/, (found) => found + key);
    // The release build type is the second place the debug key is named; the first is the debug build type.
    let seen = 0;
    const chosen = opened.replace(/signingConfig signingConfigs\.debug/g, (found) =>
      ++seen === 2 ? "signingConfig project.hasProperty('BIG_TAPPA_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug" : found,
    );
    if (opened === text || seen < 2) throw new Error('app.config.js: the Android build file is not laid out as the upload-key step expects.');
    gradle.modResults.contents = chosen;
    return gradle;
  });

module.exports = ({ config }) => {
  if (process.env.BIG_TAPPA_RELEASE === '1') {
    config.android = {
      ...config.android,
      blockedPermissions: [
        ...(config.android?.blockedPermissions ?? []),
        'android.permission.INTERNET',
        'android.permission.ACCESS_NETWORK_STATE',
        // Lets an app draw over other apps. Only the development tools use it, for their error overlay.
        'android.permission.SYSTEM_ALERT_WINDOW',
        // Asked for by libraries for things this app never does: push messages from a server, and
        // asking the store which advert led to the install.
        'com.google.android.c2dm.permission.RECEIVE',
        'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
      ],
    };
  }
  return withUploadKey(config);
};
