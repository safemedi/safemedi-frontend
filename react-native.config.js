const isE2E = process.env.EXPO_PUBLIC_APP_ENV === "e2e";
const e2eExcludedPlatforms = { android: null, ios: null };

module.exports = {
  // 일반 빌드에서는 Firebase 패키지가 제공하는 자동 연결 설정을 사용한다.
  dependencies: isE2E
    ? {
        "@react-native-firebase/app": { platforms: e2eExcludedPlatforms },
        "@react-native-firebase/messaging": { platforms: e2eExcludedPlatforms },
      }
    : {},
};
