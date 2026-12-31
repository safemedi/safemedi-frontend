import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { login } from "@react-native-seoul/kakao-login";
import * as AppleAuthentication from "expo-apple-authentication";
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from "expo-crypto";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import type { SocialConnectionCredentials } from "@/api/types/auth";

export class MissingGoogleIdTokenError extends Error {}

function isKakaoLoginCancelled(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  return message.includes("cancel") || message.includes("취소");
}

export function useSocialCredentials() {
  const [isAppleLoginAvailable, setIsAppleLoginAvailable] = useState(false);
  const shouldCheckAppleLogin = Platform.OS === "ios" && process.env.EXPO_PUBLIC_APP_ENV !== "e2e";
  const canUseAppleLogin = shouldCheckAppleLogin && isAppleLoginAvailable;
  const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  const canUseGoogleLogin =
    process.env.EXPO_PUBLIC_APP_ENV !== "e2e" &&
    Boolean(
      googleWebClientId &&
        (Platform.OS === "android" || (Platform.OS === "ios" && googleIosClientId)),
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

  async function getKakaoCredentials(): Promise<SocialConnectionCredentials | null> {
    try {
      const { accessToken } = await login();
      return { provider: "kakao", accessToken };
    } catch (error) {
      if (isKakaoLoginCancelled(error)) return null;
      throw error;
    }
  }

  async function getGoogleCredentials(): Promise<SocialConnectionCredentials | null> {
    if (!canUseGoogleLogin || !googleWebClientId) return null;

    GoogleSignin.configure({ webClientId: googleWebClientId, iosClientId: googleIosClientId });
    if (Platform.OS === "android") {
      const isAvailable = await GoogleSignin.hasPlayServices({
        showPlayServicesUpdateDialog: true,
      });
      if (!isAvailable) throw new Error("Google Play 서비스를 사용할 수 없습니다.");
    }

    const result = await GoogleSignin.signIn();
    if (result.type === "cancelled") return null;
    if (!result.data.idToken) {
      throw new MissingGoogleIdTokenError("Google 로그인에서 ID 토큰을 받지 못했습니다.");
    }
    return { provider: "google", idToken: result.data.idToken };
  }

  async function getAppleCredentials(): Promise<SocialConnectionCredentials | null> {
    if (!canUseAppleLogin) return null;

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
  }

  return {
    canUseAppleLogin,
    canUseGoogleLogin,
    getAppleCredentials,
    getGoogleCredentials,
    getKakaoCredentials,
  };
}
