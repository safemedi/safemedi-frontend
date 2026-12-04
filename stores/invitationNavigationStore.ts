import { create } from "zustand";

interface InvitationNavigationState {
  pendingToken: string | null;
  setPendingToken: (token: string | null) => void;
}

// 인증 화면을 거치는 동안만 보관하며 디스크에는 초대 토큰을 저장하지 않는다.
export const useInvitationNavigationStore = create<InvitationNavigationState>((set) => ({
  pendingToken: null,
  setPendingToken: (pendingToken) => set({ pendingToken }),
}));

export function getPostAuthHref() {
  const token = useInvitationNavigationStore.getState().pendingToken;
  return token
    ? { pathname: "/(detail)/invite/[token]" as const, params: { token } }
    : ("/(tabs)/dashboard" as const);
}
