import { DefaultTheme, ThemeProvider } from "@react-navigation/native";
import * as Sentry from "@sentry/react-native";
import { QueryClientProvider } from "@tanstack/react-query";
import { applicationId, nativeApplicationVersion, nativeBuildVersion } from "expo-application";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Platform } from "react-native";
import { testSession } from "@/constants/e2e";
import "react-native-reanimated";
import { TamaguiProvider } from "tamagui";
import { queryClient } from "@/api/query-client";
import { ProfileSync } from "@/components/ProfileSync";
import { PushNotificationSync } from "@/components/PushNotificationSync";
import { palette } from "@/constants/design-tokens";
import { sentryPrivacy } from "@/utils/sentry-privacy";
import { tamaguiConfig } from "../tamagui.config";

const sentryEnvironment =
  process.env.EXPO_PUBLIC_APP_ENV ?? (__DEV__ ? "development" : "production");

const isSentryEnabled = sentryEnvironment === "preview" || sentryEnvironment === "production";
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

Sentry.init({
  release:
    applicationId && nativeApplicationVersion && nativeBuildVersion
      ? `${applicationId}@${nativeApplicationVersion}+${nativeBuildVersion}`
      : undefined,
  dist: nativeBuildVersion ?? undefined,
  dsn,
  environment: sentryEnvironment,
  enabled: isSentryEnabled,
  enableNative:
    Platform.OS !== "web" && isSentryEnabled && !!process.env.EXPO_PUBLIC_APP_ENV && !!dsn,
  // production은 트랜잭션 수집량을 낮춰 Sentry 쿼터를 아끼고, 그 외 환경은 테스트가 쉽도록 전량 수집한다.
  tracesSampleRate: sentryEnvironment === "production" ? 0.2 : 1.0,
  integrations: [Sentry.expoRouterIntegration()],
  enableAutoSessionTracking: true,
  ...sentryPrivacy,
});

const navigationLight = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: palette.tint,
    background: palette.background,
    card: palette.background,
    text: palette.text,
    border: palette.icon,
    notification: palette.tint,
  },
};

export const unstable_settings = {
  anchor: "index",
};

function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <ProfileSync />
      {!testSession && <PushNotificationSync />}
      <TamaguiProvider config={tamaguiConfig} defaultTheme="light">
        <ThemeProvider value={navigationLight}>
          <Stack>
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="(auth)" options={{ headerShown: false }} />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="(detail)" options={{ headerShown: false }} />
          </Stack>
          <StatusBar style="dark" />
        </ThemeProvider>
      </TamaguiProvider>
    </QueryClientProvider>
  );
}

export default Sentry.wrap(RootLayout);
