import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonStyle,
  AppleAuthenticationButtonType,
} from "expo-apple-authentication";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect } from "expo-router";
import { Button, Image, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { YStack } from "tamagui";
import GoogleLoginIcon from "@/assets/images/googleLoginIcon.png";
import IntroContentImage from "@/assets/images/introContent.png";
import KakaoButtonImage from "@/assets/images/kakaoLoginButton.png";
import { AuthGateView } from "@/components/AuthGateView";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { palette } from "@/constants/design-tokens";
import { testSession } from "@/constants/e2e";
import { useAuthRouteState } from "@/hooks/useAuthRouteState";

import { useLoginViewModel } from "./useLoginViewModel";

const introImageSource = Image.resolveAssetSource(IntroContentImage);
const LOGIN_BUTTON_SIZE = 64;

const styles = StyleSheet.create({
  loginButtons: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    marginTop: -20,
    minHeight: LOGIN_BUTTON_SIZE,
  },
  loginButton: {
    width: LOGIN_BUTTON_SIZE,
    height: LOGIN_BUTTON_SIZE,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 7,
    overflow: "hidden",
  },
  pressed: { opacity: 0.8 },
  kakaoButton: { backgroundColor: "#FEE500" },
  kakaoIcon: { width: 32, height: 32, overflow: "hidden" },
  // 기존 카카오 로그인 이미지에서 말풍선 영역을 표시한다.
  kakaoImage: { position: "absolute", width: 292.8, height: 72, left: -21.6, top: -20 },
  googleImage: { width: "100%", height: "100%" },
  appleButton: { width: 200, height: 48, marginTop: 12 },
});

function getIntroImageLayout(windowWidth: number) {
  const scale =
    introImageSource.scale && introImageSource.scale > 1
      ? introImageSource.scale
      : introImageSource.width > 400
        ? 2
        : 1;
  const logicalWidth = introImageSource.width / scale;
  const aspectRatio = introImageSource.width / introImageSource.height;
  const displayWidth = Math.min(windowWidth - 32, logicalWidth);
  const displayHeight = displayWidth / aspectRatio;

  return { displayWidth, displayHeight };
}

export function LoginScreen() {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const authState = useAuthRouteState();
  const {
    canUseAppleLogin,
    canUseGoogleLogin,
    isLoggingIn,
    handleAppleLogin,
    handleKakaoLogin,
    handleGoogleLogin,
  } = useLoginViewModel();

  const { displayWidth: introDisplayWidth, displayHeight: introDisplayHeight } =
    getIntroImageLayout(windowWidth);
  const introImageMarginTop = Math.max(16, windowHeight * 0.44 - introDisplayHeight / 2);

  if (authState.kind === "loading") {
    return <AuthGateView kind="loading" />;
  }

  if (authState.kind === "error") {
    return <AuthGateView kind="error" onRetry={authState.retry} onLogout={authState.logout} />;
  }

  if (authState.kind === "redirect" && authState.href !== "/(auth)/login") {
    return <Redirect href={authState.href} />;
  }

  return (
    <YStack bg="$backgroundGreen" flex={1} style={{ position: "relative" }}>
      <LinearGradient colors={palette.bg_green_line} style={{ flex: 1 }}>
        <View style={{ flex: 1, alignItems: "center", width: "100%" }}>
          <Image
            source={IntroContentImage}
            resizeMode="contain"
            style={{
              width: introDisplayWidth,
              height: introDisplayHeight,
              marginTop: introImageMarginTop,
            }}
          />
          <View style={styles.loginButtons} testID="login-buttons">
            {isLoggingIn ? (
              <LoadingSpinner accessibilityLabel="로그인 진행 중" />
            ) : (
              <>
                <Pressable
                  testID="login-kakao"
                  onPress={() => void handleKakaoLogin()}
                  accessibilityLabel="카카오 소셜로그인"
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.loginButton,
                    styles.kakaoButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.kakaoIcon}>
                    <Image source={KakaoButtonImage} style={styles.kakaoImage} />
                  </View>
                </Pressable>
                {canUseGoogleLogin && (
                  <Pressable
                    testID="login-google"
                    accessibilityLabel="Google 소셜로그인"
                    accessibilityRole="button"
                    onPress={() => void handleGoogleLogin()}
                    style={({ pressed }) => [styles.loginButton, pressed && styles.pressed]}
                  >
                    <Image source={GoogleLoginIcon} style={styles.googleImage} />
                  </Pressable>
                )}
              </>
            )}
          </View>
          {canUseAppleLogin && !isLoggingIn && (
            <AppleAuthenticationButton
              buttonType={AppleAuthenticationButtonType.SIGN_IN}
              buttonStyle={AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={7}
              style={styles.appleButton}
              onPress={() => void handleAppleLogin()}
            />
          )}
        </View>
        {testSession && !isLoggingIn && (
          <View
            style={{ position: "absolute", top: 60, alignSelf: "center", backgroundColor: "white" }}
          >
            {(["signup", "failure", "analysis", "expired"] as const).map((scenario) => (
              <Button
                key={scenario}
                title={scenario}
                testID={`login-${scenario}`}
                onPress={() => void handleKakaoLogin(scenario)}
              />
            ))}
          </View>
        )}
      </LinearGradient>
    </YStack>
  );
}
