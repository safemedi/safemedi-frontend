import { useRef, useState } from "react";
import { Alert, Platform } from "react-native";
import { getApiErrorMessage, getHttpStatus } from "@/api/error";
import { useConnectSocialAccount, useSocialConnections } from "@/api/queries/auth";
import type { SocialConnectionProvider } from "@/api/types/auth";
import { useSocialCredentials } from "@/features/auth/useSocialCredentials";
import { useSessionStore } from "@/stores/sessionStore";

interface SocialConnectionRow {
  provider: SocialConnectionProvider;
  label: string;
  isConnected: boolean;
  canConnect: boolean;
}

export interface SocialConnectionsViewModel {
  rows: SocialConnectionRow[];
  existingProviders: SocialConnectionRow[];
  isLoading: boolean;
  isError: boolean;
  connectingProvider: SocialConnectionProvider | null;
  handleConnect: (
    target: SocialConnectionProvider,
    existing: SocialConnectionProvider,
  ) => Promise<void>;
  handleRetry: () => void;
}

export function useSocialConnectionsViewModel(): SocialConnectionsViewModel {
  const connections = useSocialConnections();
  const { mutateAsync, reset } = useConnectSocialAccount();
  const social = useSocialCredentials();
  const sessionVersion = useSessionStore((state) => state.sessionVersion);
  const inProgress = useRef(false);
  const [connectingProvider, setConnectingProvider] = useState<SocialConnectionProvider | null>(
    null,
  );
  const providers = connections.data?.providers ?? [];
  const availableProviders: SocialConnectionRow[] = [
    {
      provider: "kakao",
      label: "카카오",
      isConnected: providers.includes("kakao"),
      canConnect: true,
    },
    {
      provider: "google",
      label: "Google",
      isConnected: providers.includes("google"),
      canConnect: social.canUseGoogleLogin,
    },
  ];
  if (Platform.OS === "ios" || providers.includes("apple")) {
    availableProviders.push({
      provider: "apple",
      label: "Apple",
      isConnected: providers.includes("apple"),
      canConnect: social.canUseAppleLogin,
    });
  }
  const existingProviders = availableProviders.filter((row) => row.isConnected && row.canConnect);
  const rows = availableProviders.map((row) => ({
    ...row,
    canConnect: row.canConnect && existingProviders.length > 0,
  }));

  function isCurrentSession() {
    const current = useSessionStore.getState();
    return !!current.accessToken && current.sessionVersion === sessionVersion;
  }

  async function handleConnect(
    target: SocialConnectionProvider,
    existing: SocialConnectionProvider,
  ) {
    if (inProgress.current || connections.isError || !connections.data || !isCurrentSession())
      return;
    if (!rows.some((row) => row.provider === target && row.canConnect && !row.isConnected)) return;
    if (!existingProviders.some((row) => row.provider === existing)) return;

    const getCredentials = {
      kakao: social.getKakaoCredentials,
      google: social.getGoogleCredentials,
      apple: social.getAppleCredentials,
    };

    inProgress.current = true;
    setConnectingProvider(target);
    let isSubmitting = false;
    try {
      const existingAccount = await getCredentials[existing]();
      if (!existingAccount || !isCurrentSession()) return;
      const targetAccount = await getCredentials[target]();
      if (!targetAccount || !isCurrentSession()) return;
      isSubmitting = true;
      await mutateAsync({ credentials: { existingAccount, targetAccount }, sessionVersion });
    } catch (error) {
      if (!isCurrentSession()) return;
      let message = await getApiErrorMessage(error, "소셜 계정을 연결하지 못했습니다.");
      if (isSubmitting && getHttpStatus(error) === 401 && isCurrentSession()) {
        // GET의 기존 토큰 갱신 흐름만 사용하고 일회용 인증 정보를 담은 POST는 반복하지 않는다.
        const result = await connections.refetch();
        message = result.isError
          ? "로그인 상태를 확인하지 못했습니다. 연동 목록을 다시 조회해 주세요."
          : `${message}\n기존 계정 인증부터 다시 시도해 주세요.`;
      }
      if (isCurrentSession()) Alert.alert("계정 연동 실패", message);
    } finally {
      reset();
      inProgress.current = false;
      setConnectingProvider(null);
    }
  }

  return {
    rows,
    existingProviders,
    isLoading: connections.isPending && !connections.isError,
    isError: connections.isError,
    connectingProvider,
    handleConnect,
    handleRetry: () => void connections.refetch(),
  };
}
