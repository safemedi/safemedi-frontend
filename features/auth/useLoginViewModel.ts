import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { login } from "@react-native-seoul/kakao-login";
import { useRef, useState } from "react";
import { Alert, Platform } from "react-native";
import { getApiErrorMessage } from "@/api/error";
import { useLoginMutation } from "@/api/queries/user";
import type { SocialLoginCredentials } from "@/api/types/auth";
import { type Scenario, testSession } from "@/constants/e2e";

export interface LoginViewModel {
  canUseGoogleLogin: boolean;
  isLoggingIn: boolean;
  handleGoogleLogin: () => Promise<void>;
  handleKakaoLogin: (scenario?: Scenario) => Promise<void>;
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
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const loginInProgress = useRef(false);
  const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  const canUseGoogleLogin =
    process.env.EXPO_PUBLIC_APP_ENV !== "e2e" &&
    Boolean(
      googleWebClientId &&
        (Platform.OS === "android" || (Platform.OS === "ios" && googleIosClientId)),
    );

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

  return {
    canUseGoogleLogin,
    isLoggingIn: isAuthorizing || loginMutation.isPending,
    handleGoogleLogin,
    handleKakaoLogin,
  };
}
