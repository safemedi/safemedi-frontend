// E2E 빌드에서만 Firebase 모듈을 제외한다.
const platforms = process.env.EXPO_PUBLIC_APP_ENV === "e2e" ? { android: null, ios: null } : {};

module.exports = {
  dependencies: {
    "@react-native-firebase/app": { platforms },
    "@react-native-firebase/messaging": { platforms },
  },
};
