import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { fetchSocialConnections, postLogout, postSocialConnection } from "@/api/endpoints/auth";
import { getHttpStatus } from "@/api/error";
import { queryKeys } from "@/api/query-keys";
import type { SocialConnectionCredentialsPair, SocialConnectionsResponse } from "@/api/types/auth";
import { useSessionStore } from "@/stores/sessionStore";

export function useLogoutMutation() {
  return useMutation({
    mutationKey: queryKeys.auth.logout,
    mutationFn: postLogout,
    retry: (failureCount, error) => {
      const status = getHttpStatus(error);
      return failureCount < 1 && (status === undefined || status === 429 || status >= 500);
    },
  });
}

export function useSocialConnections() {
  const accessToken = useSessionStore((state) => state.accessToken);
  const sessionVersion = useSessionStore((state) => state.sessionVersion);
  return useQuery({
    queryKey: [...queryKeys.auth.connections, sessionVersion],
    queryFn: ({ signal }) => fetchSocialConnections(sessionVersion, signal),
    enabled: !!accessToken,
  });
}

export function useConnectSocialAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: queryKeys.auth.connect,
    mutationFn: ({
      credentials,
      sessionVersion,
    }: {
      credentials: SocialConnectionCredentialsPair;
      sessionVersion: number;
    }) => postSocialConnection(credentials, sessionVersion),
    retry: false,
    gcTime: 0,
    onSuccess: ({ provider }, { sessionVersion }) => {
      if (useSessionStore.getState().sessionVersion !== sessionVersion) return;
      const queryKey = [...queryKeys.auth.connections, sessionVersion];
      queryClient.setQueryData<SocialConnectionsResponse>(queryKey, (current) => {
        if (!current || current.providers.includes(provider)) return current;
        return { providers: [...current.providers, provider] };
      });
      return queryClient.invalidateQueries({ queryKey, exact: true });
    },
  });
}
