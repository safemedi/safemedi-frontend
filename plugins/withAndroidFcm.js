const { AndroidConfig, withAndroidManifest } = require("@expo/config-plugins");

// 원격 메시지와 토큰 갱신은 RNFirebase만 처리하고 Expo의 로컬 알림은 유지한다.
module.exports = function withAndroidFcm(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults;
    manifest.manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
    const name = "expo.modules.notifications.service.ExpoFirebaseMessagingService";
    app.service = (app.service ?? []).filter((service) => service.$["android:name"] !== name);
    app.service.push({ $: { "android:name": name, "tools:node": "remove" } });
    return config;
  });
};
