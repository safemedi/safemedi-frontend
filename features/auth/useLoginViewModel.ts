import { useRef, useState } from "react";
import { Alert } from "react-native";
import { getApiErrorMessage } from "@/api/error";
import { useLoginMutation } from "@/api/queries/user";
import type { SocialLoginCredentials } from "@/api/types/auth";
import { type Scenario, testSession } from "@/constants/e2e";
import {
  MissingGoogleIdTokenError,
  useSocialCredentials,
} from "@/features/auth/useSocialCredentials";

const googleNativeErrorCodes = new Set(["configure", "signIn", "SIGN_IN_ERROR", "NULL_PRESENTER"]);
const googleNativeErrorDomains = new Set([
  "com.google.GIDSignIn",
  "NSURLErrorDomain",
  "org.openid.appauth.general",
  "org.openid.appauth.oauth_authorization",
  "org.openid.appauth.oauth_token",
  "org.openid.appauth.remote-http",
]);

function isGoogleKeychainError(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === "object" &&
    "domain" in error &&
    error.domain === "com.google.GIDSignIn" &&
    "code" in error &&
    error.code === "-2"
  );
}

function getGoogleNativeErrorLabel(error: unknown): string {
  if (error instanceof MissingGoogleIdTokenError) return "missing-id-token";
  if (!error || typeof error !== "object") return "sdk-error";

  const code = "code" in error ? error.code : undefined;
  const domain = "domain" in error ? error.domain : undefined;
  const safeCode =
    typeof code === "string" && (googleNativeErrorCodes.has(code) || /^-?\d{1,5}$/.test(code))
      ? code
      : "unknown";
  const safeDomain =
    typeof domain === "string" && googleNativeErrorDomains.has(domain) ? ` domain=${domain}` : "";
  return `sdk-error code=${safeCode}${safeDomain}`;
}

export interface LoginViewModel {
  canUseAppleLogin: boolean;
  canUseGoogleLogin: boolean;
  isLoggingIn: boolean;
  handleAppleLogin: () => Promise<void>;
  handleGoogleLogin: () => Promise<void>;
  handleKakaoLogin: (scenario?: Scenario) => Promise<void>;
}

export function useLoginViewModel(): LoginViewModel {
  const loginMutation = useLoginMutation();
  const social = useSocialCredentials();
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const loginInProgress = useRef(false);

  async function signIn(
    provider: SocialLoginCredentials["provider"],
    getCredentials: () => Promise<SocialLoginCredentials | null>,
  ) {
    if (loginInProgress.current || loginMutation.isPending) return;

    loginInProgress.current = true;
    setIsAuthorizing(true);
    let stage: "native" | "session" = "native";
    try {
      const credentials = await getCredentials();
      if (!credentials) return;
      stage = "session";
      await loginMutation.mutateAsync(credentials);
    } catch (error) {
      if (stage === "native" && provider !== "kakao") {
        if (__DEV__) {
          const detail = provider === "google" ? ` (${getGoogleNativeErrorLabel(error)})` : "";
          console.log(`[auth] ${provider} native sign-in failed${detail}`);
        }
        const name = provider === "apple" ? "Apple" : "Google";
        const message =
          provider === "google" && isGoogleKeychainError(error)
            ? "Google 로그인 정보를 기기의 키체인에 저장하지 못했습니다."
            : `${name} 인증을 완료하지 못했습니다. 다시 시도해 주세요.`;
        Alert.alert("로그인 실패", message);
        return;
      }
      const message = await getApiErrorMessage(error, "로그인 처리 중 오류가 발생했습니다.");
      Alert.alert("로그인 실패", message);
    } finally {
      loginInProgress.current = false;
      setIsAuthorizing(false);
    }
  }

  function handleKakaoLogin(scenario: Scenario = "member") {
    return signIn("kakao", async () =>
      testSession
        ? { provider: "kakao", accessToken: testSession.start(scenario) }
        : social.getKakaoCredentials(),
    );
  }

  return {
    canUseAppleLogin: social.canUseAppleLogin,
    canUseGoogleLogin: social.canUseGoogleLogin,
    isLoggingIn: isAuthorizing || loginMutation.isPending,
    handleAppleLogin: () => signIn("apple", social.getAppleCredentials),
    handleGoogleLogin: () => signIn("google", social.getGoogleCredentials),
    handleKakaoLogin,
  };
}
