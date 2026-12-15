import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { useLogoutMutation } from "@/api/queries/auth";
import { cleanupDeviceToken, clearAuthenticatedState, expireSession } from "@/api/session-cleanup";
import { useSessionStore } from "@/stores/sessionStore";

export interface LogoutOptions {
  readonly reason?: "user-request" | "session-expired";
}

// 여러 인증 게이트에서 동시에 호출되어도 서버 로그아웃은 한 번만 수행한다.
let isLoggingOut = false;

export function useLogout() {
  const queryClient = useQueryClient();
  const { mutateAsync: logoutAsync } = useLogoutMutation();

  return useCallback(
    async (options?: LogoutOptions) => {
      const { accessToken, sessionVersion } = useSessionStore.getState();
      if (options?.reason === "session-expired") {
        if (accessToken) await expireSession(queryClient);
        return;
      }
      if (isLoggingOut) return;

      isLoggingOut = true;
      try {
        await cleanupDeviceToken((deviceToken) => logoutAsync({ deviceToken }));
      } finally {
        isLoggingOut = false;
        if (useSessionStore.getState().sessionVersion === sessionVersion) {
          clearAuthenticatedState(queryClient);
        }
      }
    },
    [logoutAsync, queryClient],
  );
}
