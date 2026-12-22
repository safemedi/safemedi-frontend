// Android는 expo-notifications를 사용하고, E2E는 두 플랫폼 모두 푸시를 사용하지 않는다.
const platforms =
  process.env.EXPO_PUBLIC_APP_ENV === "e2e" ? { android: null, ios: null } : { android: null };

module.exports = {
  dependencies: {
    "@react-native-firebase/app": { platforms },
    "@react-native-firebase/messaging": { platforms },
  },
};
