import type { QueryClient } from "@tanstack/react-query";

import { queryKeys } from "@/api/query-keys";
import { runDeviceTokenOperation } from "@/hooks/deviceTokenLifecycle";
import {
  clearPendingDeviceTokenCleanup,
  clearRegisteredDeviceToken,
  getRegisteredDeviceToken,
  markDeviceTokenCleanupPending,
  restoreDeviceTokenState,
} from "@/hooks/pushNotificationTokenStore";
import { useSessionStore } from "@/stores/sessionStore";
import { useUserStore } from "@/stores/userStore";

const AUTH_SCOPED_QUERY_KEY_PREFIXES = [
  queryKeys.auth.connections,
  queryKeys.user.me,
  ["dashboard"],
  ["medications"],
  ["family"],
  ["profile"],
  ["prescriptions"],
  ["scan"],
  ["map"],
  ["notification"],
] as const;

export function clearAuthenticatedState(queryClient: QueryClient): void {
  useSessionStore.getState().clearSession();
  useUserStore.getState().clearUser();
  for (const queryKey of AUTH_SCOPED_QUERY_KEY_PREFIXES) {
    queryClient.removeQueries({ queryKey });
  }
}

export function cleanupDeviceToken(
  logout?: (deviceToken: string) => Promise<unknown>,
): Promise<void> {
  return runDeviceTokenOperation(async () => {
    try {
      await restoreDeviceTokenState();
    } catch {
      if (__DEV__) console.warn("[session-cleanup] 저장소 복원 실패로 메모리 토큰을 사용합니다.");
    }

    const deviceToken = getRegisteredDeviceToken();
    if (!deviceToken) return;

    try {
      await markDeviceTokenCleanupPending(deviceToken);
    } catch {
      if (__DEV__) console.warn("[session-cleanup] 정리 기록 저장에 실패했습니다.");
    }

    if (logout) {
      await logout(deviceToken);
      await clearPendingDeviceTokenCleanup(deviceToken);
    }
    await clearRegisteredDeviceToken();
  }).catch(() => {
    if (__DEV__) console.warn("[session-cleanup] 기기 토큰 정리를 보류합니다.");
  });
}

export function expireSession(queryClient: QueryClient): Promise<void> {
  // 새 세션의 기기 등록보다 먼저 정리 작업을 예약한다.
  const deviceCleanup = cleanupDeviceToken();
  clearAuthenticatedState(queryClient);
  return deviceCleanup;
}
