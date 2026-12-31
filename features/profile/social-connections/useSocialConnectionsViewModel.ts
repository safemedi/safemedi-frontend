import { useRef, useState } from "react";
import { Alert, Platform } from "react-native";
import { getApiErrorMessage } from "@/api/error";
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
  isLoading: boolean;
  isError: boolean;
  connectingProvider: SocialConnectionProvider | null;
  handleConnect: (provider: SocialConnectionProvider) => Promise<void>;
  handleRetry: () => void;
}

export function useSocialConnectionsViewModel(): SocialConnectionsViewModel {
  const connections = useSocialConnections();
  const { mutateAsync, reset } = useConnectSocialAccount();
  const social = useSocialCredentials();
  const inProgress = useRef(false);
  const [connectingProvider, setConnectingProvider] = useState<SocialConnectionProvider | null>(
    null,
  );
  const providers = connections.data?.providers ?? [];
  const rows: SocialConnectionRow[] = [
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
    rows.push({
      provider: "apple",
      label: "Apple",
      isConnected: providers.includes("apple"),
      canConnect: social.canUseAppleLogin,
    });
  }

  async function handleConnect(provider: SocialConnectionProvider) {
    if (inProgress.current || connections.isError || !connections.data) return;
    if (!rows.some((row) => row.provider === provider && row.canConnect && !row.isConnected))
      return;
    const { accessToken, sessionVersion } = useSessionStore.getState();
    if (!accessToken) return;

    const getCredentials = {
      kakao: social.getKakaoCredentials,
      google: social.getGoogleCredentials,
      apple: social.getAppleCredentials,
    }[provider];

    inProgress.current = true;
    setConnectingProvider(provider);
    try {
      const credentials = await getCredentials();
      if (credentials && useSessionStore.getState().sessionVersion === sessionVersion) {
        await mutateAsync({ credentials, sessionVersion });
      }
    } catch (error) {
      const message = await getApiErrorMessage(error, "소셜 계정을 연결하지 못했습니다.");
      if (useSessionStore.getState().sessionVersion === sessionVersion) {
        Alert.alert("계정 연동 실패", message);
      }
    } finally {
      reset();
      inProgress.current = false;
      setConnectingProvider(null);
    }
  }

  return {
    rows,
    isLoading: connections.isPending && !connections.isError,
    isError: connections.isError,
    connectingProvider,
    handleConnect,
    handleRetry: () => void connections.refetch(),
  };
}
