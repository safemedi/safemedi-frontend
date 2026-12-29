import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonStyle,
  AppleAuthenticationButtonType,
} from "expo-apple-authentication";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect } from "expo-router";
import {
  Button,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { YStack } from "tamagui";
import GoogleLoginIcon from "@/assets/images/googleLoginIcon.png";
import IntroContentImage from "@/assets/images/introContent.png";
import KakaoLoginIcon from "@/assets/images/kakaoLoginIcon.png";
import { AuthGateView } from "@/components/AuthGateView";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { palette } from "@/constants/design-tokens";
import { testSession } from "@/constants/e2e";
import { useAuthRouteState } from "@/hooks/useAuthRouteState";

import { useLoginViewModel } from "./useLoginViewModel";

const introImageSource = Image.resolveAssetSource(IntroContentImage);
const LOGIN_BUTTON_HEIGHT = 48;
const LOGIN_BUTTON_GAP = 8;
const CONTENT_GAP = 24;
const CONTENT_PADDING = 16;

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: CONTENT_GAP,
  },
  loginButtons: {
    width: "100%",
    maxWidth: 234,
    alignItems: "center",
    justifyContent: "center",
    gap: LOGIN_BUTTON_GAP,
  },
  loginButton: {
    width: "100%",
    height: LOGIN_BUTTON_HEIGHT,
  },
  labeledButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  googleButton: { backgroundColor: palette.white },
  googleIcon: { width: 18, height: 18 },
  googleLabel: { color: "#1F1F1F", fontSize: 14, fontWeight: "500", flexShrink: 1 },
  kakaoButton: { backgroundColor: "#FEE500" },
  kakaoIcon: { width: 16, height: 16 },
  kakaoLabel: { color: "rgba(0, 0, 0, 0.85)", fontSize: 15, flexShrink: 1 },
  pressed: { opacity: 0.8 },
});

function getIntroImageLayout(
  availableWidth: number,
  availableHeight: number,
  buttonsHeight: number,
) {
  const scale =
    introImageSource.scale && introImageSource.scale > 1
      ? introImageSource.scale
      : introImageSource.width > 400
        ? 2
        : 1;
  const logicalWidth = introImageSource.width / scale;
  const aspectRatio = introImageSource.width / introImageSource.height;
  const imageHeightLimit = Math.max(
    72,
    Math.min(availableHeight * 0.55, availableHeight - buttonsHeight - CONTENT_GAP),
  );
  const displayWidth = Math.min(availableWidth, logicalWidth, imageHeightLimit * aspectRatio);
  const displayHeight = displayWidth / aspectRatio;

  // 이미지 상하단의 투명 여백을 제외한 영역을 버튼과 함께 배치한다.
  return {
    width: displayWidth,
    height: displayHeight,
    marginTop: -displayHeight * 0.07,
    marginBottom: -displayHeight * 0.13,
  };
}

export function LoginScreen() {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const authState = useAuthRouteState();
  const {
    canUseAppleLogin,
    canUseGoogleLogin,
    isLoggingIn,
    handleAppleLogin,
    handleKakaoLogin,
    handleGoogleLogin,
  } = useLoginViewModel();

  if (authState.kind === "loading") {
    return <AuthGateView kind="loading" />;
  }

  if (authState.kind === "error") {
    return <AuthGateView kind="error" onRetry={authState.retry} onLogout={authState.logout} />;
  }

  if (authState.kind === "redirect" && authState.href !== "/(auth)/login") {
    return <Redirect href={authState.href} />;
  }

  const buttonCount = 1 + Number(canUseGoogleLogin) + Number(canUseAppleLogin);
  const buttonsHeight = buttonCount * LOGIN_BUTTON_HEIGHT + (buttonCount - 1) * LOGIN_BUTTON_GAP;
  const paddingHorizontal = CONTENT_PADDING + Math.max(insets.left, insets.right);
  const paddingTop = CONTENT_PADDING + insets.top;
  const paddingBottom = CONTENT_PADDING + insets.bottom;
  const introLayout = getIntroImageLayout(
    windowWidth - 2 * paddingHorizontal,
    windowHeight - paddingTop - paddingBottom,
    buttonsHeight,
  );

  return (
    <YStack bg="$backgroundGreen" flex={1} style={{ position: "relative" }}>
      <LinearGradient colors={palette.bg_green_line} style={{ flex: 1 }}>
        <ScrollView
          testID="login-content"
          contentContainerStyle={[styles.content, { paddingHorizontal, paddingTop, paddingBottom }]}
        >
          <Image
            testID="login-intro"
            source={IntroContentImage}
            resizeMode="contain"
            style={introLayout}
          />
          <View style={[styles.loginButtons, { minHeight: buttonsHeight }]} testID="login-buttons">
            {isLoggingIn ? (
              <LoadingSpinner accessibilityLabel="로그인 진행 중" />
            ) : (
              <>
                {canUseGoogleLogin && (
                  <Pressable
                    testID="login-google"
                    accessibilityRole="button"
                    onPress={() => void handleGoogleLogin()}
                    style={({ pressed }) => [
                      styles.loginButton,
                      styles.labeledButton,
                      styles.googleButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Image
                      source={GoogleLoginIcon}
                      resizeMode="contain"
                      style={styles.googleIcon}
                    />
                    <Text style={styles.googleLabel}>Google 계정으로 로그인</Text>
                  </Pressable>
                )}
                <Pressable
                  testID="login-kakao"
                  onPress={() => void handleKakaoLogin()}
                  accessibilityLabel="카카오 로그인"
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.loginButton,
                    styles.labeledButton,
                    styles.kakaoButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Image source={KakaoLoginIcon} style={styles.kakaoIcon} />
                  <Text style={styles.kakaoLabel}>카카오 로그인</Text>
                </Pressable>
                {canUseAppleLogin && (
                  <AppleAuthenticationButton
                    testID="login-apple"
                    buttonType={AppleAuthenticationButtonType.SIGN_IN}
                    buttonStyle={AppleAuthenticationButtonStyle.BLACK}
                    cornerRadius={8}
                    onPress={() => void handleAppleLogin()}
                    style={styles.loginButton}
                  />
                )}
              </>
            )}
          </View>
        </ScrollView>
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
