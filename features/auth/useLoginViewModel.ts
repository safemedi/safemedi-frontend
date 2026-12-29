import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { login } from "@react-native-seoul/kakao-login";
import * as AppleAuthentication from "expo-apple-authentication";
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from "expo-crypto";
import { requireOptionalNativeModule } from "expo-modules-core";
import { useEffect, useRef, useState } from "react";
import { Alert, Platform } from "react-native";
import { getApiErrorMessage } from "@/api/error";
import { useLoginMutation } from "@/api/queries/user";
import type { SocialLoginCredentials } from "@/api/types/auth";
import { type Scenario, testSession } from "@/constants/e2e";

export interface LoginViewModel {
  canUseAppleLogin: boolean;
  canUseGoogleLogin: boolean;
  isLoggingIn: boolean;
  handleAppleLogin: () => Promise<void>;
  handleGoogleLogin: () => Promise<void>;
  handleKakaoLogin: (scenario?: Scenario) => Promise<void>;
}

interface AppUrlSchemesModule {
  readonly schemes: readonly string[];
}

function hasIosUrlScheme(scheme: string): boolean {
  const appUrlSchemes = requireOptionalNativeModule<AppUrlSchemesModule>("SafeMediAppUrlSchemes");
  return appUrlSchemes?.schemes.includes(scheme) ?? false;
}

function isKakaoLoginCancelled(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  return message.includes("cancel") || message.includes("취소");
}

export function useLoginViewModel(): LoginViewModel {
  const loginMutation = useLoginMutation();
  const [isAppleLoginAvailable, setIsAppleLoginAvailable] = useState(false);
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const loginInProgress = useRef(false);
  const shouldCheckAppleLogin = Platform.OS === "ios" && process.env.EXPO_PUBLIC_APP_ENV !== "e2e";
  const canUseAppleLogin = shouldCheckAppleLogin && isAppleLoginAvailable;
  const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  const googleIosUrlScheme = googleIosClientId?.split(".").reverse().join(".");
  const canUseGoogleLogin =
    process.env.EXPO_PUBLIC_APP_ENV !== "e2e" &&
    Boolean(
      googleWebClientId &&
        (Platform.OS === "android" ||
          (Platform.OS === "ios" && googleIosUrlScheme && hasIosUrlScheme(googleIosUrlScheme))),
    );

  useEffect(() => {
    if (!shouldCheckAppleLogin) return;

    let active = true;
    AppleAuthentication.isAvailableAsync()
      .then((available) => {
        if (active) setIsAppleLoginAvailable(available);
      })
      .catch(() => {
        if (active) setIsAppleLoginAvailable(false);
      });
    return () => {
      active = false;
    };
  }, [shouldCheckAppleLogin]);

  async function signIn(getCredentials: () => Promise<SocialLoginCredentials | null>) {
    if (loginInProgress.current || loginMutation.isPending) return;

    loginInProgress.current = true;
    setIsAuthorizing(true);
    try {
      const credentials = await getCredentials();
      if (credentials) await loginMutation.mutateAsync(credentials);
    } catch (error) {
      const message = await getApiErrorMessage(error, "로그인 처리 중 오류가 발생했습니다.");
      Alert.alert("로그인 실패", message);
    } finally {
      loginInProgress.current = false;
      setIsAuthorizing(false);
    }
  }

  function handleKakaoLogin(scenario: Scenario = "member") {
    return signIn(async () => {
      try {
        const { accessToken } = testSession
          ? { accessToken: testSession.start(scenario) }
          : await login();
        return { provider: "kakao", accessToken };
      } catch (error) {
        if (isKakaoLoginCancelled(error)) return null;
        throw error;
      }
    });
  }

  async function handleGoogleLogin() {
    if (!canUseGoogleLogin || !googleWebClientId) return;

    await signIn(async () => {
      GoogleSignin.configure({ webClientId: googleWebClientId, iosClientId: googleIosClientId });
      if (Platform.OS === "android") {
        const isAvailable = await GoogleSignin.hasPlayServices({
          showPlayServicesUpdateDialog: true,
        });
        if (!isAvailable) throw new Error("Google Play 서비스를 사용할 수 없습니다.");
      }

      const result = await GoogleSignin.signIn();
      if (result.type === "cancelled") return null;
      if (!result.data.idToken) throw new Error("Google 로그인에서 ID 토큰을 받지 못했습니다.");
      return { provider: "google", idToken: result.data.idToken };
    });
  }

  async function handleAppleLogin() {
    if (!canUseAppleLogin) return;

    await signIn(async () => {
      const nonce = randomUUID();
      const nonceHash = await digestStringAsync(CryptoDigestAlgorithm.SHA256, nonce);

      try {
        const { authorizationCode } = await AppleAuthentication.signInAsync({ nonce: nonceHash });
        if (!authorizationCode) throw new Error("Apple 로그인에서 승인 코드를 받지 못했습니다.");
        return { provider: "apple", authorizationCode, nonce };
      } catch (error) {
        if (
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "ERR_REQUEST_CANCELED"
        ) {
          return null;
        }
        throw error;
      }
    });
  }

  return {
    canUseAppleLogin,
    canUseGoogleLogin,
    isLoggingIn: isAuthorizing || loginMutation.isPending,
    handleAppleLogin,
    handleGoogleLogin,
    handleKakaoLogin,
  };
}
