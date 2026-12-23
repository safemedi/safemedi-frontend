const { getSentryExpoConfig } = require("@sentry/react-native/metro");

const config = getSentryExpoConfig(__dirname);
if (process.env.EAS_BUILD_PROFILE === "e2e") {
  if (
    process.env.EXPO_PUBLIC_APP_ENV !== "e2e" ||
    process.env.EXPO_PUBLIC_USE_MOCK_API !== "true"
  ) {
    throw new Error("[E2E] Expected EXPO_PUBLIC_APP_ENV=e2e and EXPO_PUBLIC_USE_MOCK_API=true");
  }

  const resolve = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, name, platform) => {
    if (name === "@/constants/e2e") {
      return { type: "sourceFile", filePath: require.resolve("./api/mock/e2e.ts") };
    }
    return (resolve ?? context.resolveRequest)(context, name, platform);
  };
}
module.exports = config;
