import { act } from "@testing-library/react-native";
import { Alert } from "react-native";
import { apiPaths as paths } from "@/api/paths";
import { useUserProfile } from "@/api/queries/user";
import { queryKeys } from "@/api/query-keys";
import { useLoginViewModel } from "@/features/auth/useLoginViewModel";
import { setRegisteredDeviceToken } from "@/hooks/pushNotificationTokenStore";
import { useLogout } from "@/hooks/useLogout";
import { useSessionStore } from "@/stores/sessionStore";
import { useUserStore } from "@/stores/userStore";
import { requests, respond } from "@/tests/test-utils/integration/http";
import { renderViewModel } from "@/tests/test-utils/integration/render";

jest.mock("@react-native-seoul/kakao-login", () => ({
  login: async () => ({ accessToken: "social" }),
}));
const tokens = { accessToken: "first", refreshToken: "refresh", isTutorialCompleted: true };
beforeEach(() => respond("POST", paths.authLogin("kakao"), { body: tokens }));

it("카카오 로그인, 만료 후 프로필 재조회, 로그아웃까지 세션과 캐시를 동기화한다", async () => {
  respond("GET", paths.usersMe, { body: { displayName: "처음" } });
  const { client, result } = renderViewModel(() => ({
    login: useLoginViewModel(),
    logout: useLogout(),
  }));
  await act(() => result.current.login.handleKakaoLogin());
  expect(await requests[0].json()).toEqual({ accessToken: "social" });
  expect(useSessionStore.getState()).toMatchObject({
    accessToken: "first",
    refreshToken: "refresh",
  });
  expect(useUserStore.getState().user?.displayName).toBe("처음");
  expect(client.getQueryData(queryKeys.user.me)).toMatchObject({ displayName: "처음" });
  const renewed = { accessToken: "renewed", refreshToken: "next" };
  respond("GET", paths.usersMe, { status: 401, body: {} });
  respond("POST", paths.authReissue, () => {
    respond("GET", paths.usersMe, { body: { displayName: "갱신" } });
    return { body: renewed };
  });
  const profile = renderViewModel(useUserProfile, client);
  await act(async () => {
    await profile.result.current.refetch();
  });
  profile.unmount();
  expect(requests.slice(2).map((r) => new URL(r.url).pathname)).toEqual([
    paths.usersMe,
    paths.authReissue,
    paths.usersMe,
  ]);
  expect(await requests[3].json()).toEqual({ refreshToken: "refresh" });
  expect(requests[2].headers.get("authorization")).toBe("Bearer first");
  expect(requests[4].headers.get("authorization")).toBe("Bearer renewed");
  expect(useSessionStore.getState()).toMatchObject(renewed);
  expect(client.getQueryData(queryKeys.user.me)).toMatchObject({ displayName: "갱신" });
  await setRegisteredDeviceToken("device");
  respond("POST", paths.authLogout, { body: {} });
  client.setQueryData(queryKeys.prescriptions.list, { prescriptions: [] });
  await act(() => result.current.logout());
  expect(await requests[5].json()).toEqual({ deviceToken: "device" });
  expect(useSessionStore.getState()).toMatchObject({ accessToken: null, refreshToken: null });
  expect(useUserStore.getState().user).toBeNull();
  expect(client.getQueryData(queryKeys.user.me)).toBeUndefined();
  expect(client.getQueryData(queryKeys.prescriptions.list)).toBeUndefined();
});

it("프로필 조회 실패 시 로그인 토큰을 저장하지 않는다", async () => {
  const alert = jest.spyOn(Alert, "alert");
  respond("GET", paths.usersMe, { status: 400, body: {} });
  const { client, result } = renderViewModel(useLoginViewModel);
  await act(() => result.current.handleKakaoLogin());
  expect(alert).toHaveBeenCalledWith("로그인 실패", expect.any(String));
  expect(useSessionStore.getState()).toMatchObject({ accessToken: null, refreshToken: null });
  expect(client.getQueryData(queryKeys.user.me)).toBeUndefined();
  expect(result.current.isLoggingIn).toBe(false);
});
