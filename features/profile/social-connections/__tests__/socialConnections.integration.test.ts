import { act, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { apiPaths } from "@/api/paths";
import { useSocialConnectionsViewModel } from "@/features/profile/social-connections/useSocialConnectionsViewModel";
import { useSessionStore } from "@/stores/sessionStore";
import { requestsFor, respond } from "@/tests/test-utils/integration/http";
import { renderViewModel } from "@/tests/test-utils/integration/render";

const mockKakaoCredentials = jest.fn();
const mockGoogleCredentials = jest.fn();
jest.mock("@/features/auth/useSocialCredentials", () => ({
  useSocialCredentials: () => ({
    canUseAppleLogin: false,
    canUseGoogleLogin: true,
    getKakaoCredentials: mockKakaoCredentials,
    getGoogleCredentials: mockGoogleCredentials,
  }),
}));

it("연동 POST의 401 이후 GET으로 세션을 복구하고 새 인증 정보로만 재시도한다", async () => {
  useSessionStore.getState().setAccessToken("expired-access");
  useSessionStore.getState().setRefreshToken("refresh");
  mockKakaoCredentials
    .mockResolvedValueOnce({ provider: "kakao", accessToken: "existing-first" })
    .mockResolvedValueOnce({ provider: "kakao", accessToken: "existing-second" });
  mockGoogleCredentials
    .mockResolvedValueOnce({ provider: "google", idToken: "target-first" })
    .mockResolvedValueOnce({ provider: "google", idToken: "target-second" });
  const path = apiPaths.authConnection("google");
  let listCalls = 0;
  let connected = false;
  respond("GET", apiPaths.authConnections, () => {
    listCalls += 1;
    return listCalls === 2
      ? { status: 401, body: { code: "AUTH_003", message: "세션 만료" } }
      : { body: { providers: connected ? ["kakao", "google"] : ["kakao"] } };
  });
  respond("POST", apiPaths.authReissue, {
    body: { accessToken: "new-access", refreshToken: "new-refresh" },
  });
  respond("POST", path, { status: 401, body: { code: "AUTH_003", message: "세션 만료" } });
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  try {
    const { result } = renderViewModel(useSocialConnectionsViewModel);
    await waitFor(() => expect(result.current.existingProviders).toHaveLength(1));
    await act(() => result.current.handleConnect("google", "kakao"));
    expect(requestsFor("POST", path)).toHaveLength(1);
    expect(requestsFor("POST", apiPaths.authReissue)).toHaveLength(1);
    expect(useSessionStore.getState().accessToken).toBe("new-access");
    expect(alert).toHaveBeenCalledWith(
      "계정 연동 실패",
      expect.stringContaining("기존 계정 인증부터 다시 시도"),
    );
    respond("POST", path, () => {
      connected = true;
      return { body: { provider: "google" } };
    });
    await act(() => result.current.handleConnect("google", "kakao"));
    const posts = requestsFor("POST", path);
    expect(posts).toHaveLength(2);
    expect(posts[1].headers.get("Authorization")).toBe("Bearer new-access");
    expect(await posts[1].json()).toEqual({
      existingProvider: "kakao",
      existingAccount: { accessToken: "existing-second" },
      targetAccount: { idToken: "target-second" },
    });
    await waitFor(() =>
      expect(result.current.rows.find((row) => row.provider === "google")?.isConnected).toBe(true),
    );
  } finally {
    alert.mockRestore();
  }
});
