// Big Tappa is offline-only. Release builds are made with BIG_TAPPA_RELEASE=1, which removes
// Android's INTERNET permission so the system itself guarantees the app cannot go online.
// Development builds keep it, because live reload needs to reach the dev server on this PC.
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
      ],
    };
  }
  return config;
};
