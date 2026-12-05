import { router, useLocalSearchParams, useRootNavigationState } from "expo-router";
import { useEffect } from "react";

import { AuthGateView } from "@/components/AuthGateView";
import { InviteAcceptScreen } from "@/features/family/invite-accept/InviteAcceptScreen";
import { useAuthRouteState } from "@/hooks/useAuthRouteState";
import { useInvitationNavigationStore } from "@/stores/invitationNavigationStore";

export function InviteEntryScreen() {
  const rootNavigationState = useRootNavigationState();
  const isNavigationReady = !!rootNavigationState?.key;
  const params = useLocalSearchParams<{ token?: string | string[] }>();
  const rawToken = Array.isArray(params.token) ? params.token[0] : params.token;
  const token = rawToken || null;
  const authState = useAuthRouteState();
  const setPendingToken = useInvitationNavigationStore((state) => state.setPendingToken);
  const authHref = authState.kind === "redirect" ? authState.href : null;
  const needsAuthentication = authHref === "/(auth)/login" || authHref === "/(auth)/tutorial";
  const isReady = authState.kind === "redirect" && !needsAuthentication;

  useEffect(() => {
    if (needsAuthentication) {
      setPendingToken(token);
      if (isNavigationReady) router.replace(authHref);
    } else if (isReady) {
      setPendingToken(null);
    }
  }, [authHref, isNavigationReady, isReady, needsAuthentication, setPendingToken, token]);

  if (authState.kind === "error") {
    return <AuthGateView kind="error" onRetry={authState.retry} onLogout={authState.logout} />;
  }
  if (!isReady) return <AuthGateView kind="loading" />;
  return <InviteAcceptScreen token={token} />;
}
