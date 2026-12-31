import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { act, waitFor } from "@testing-library/react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from "expo-crypto";
import { Alert, Platform } from "react-native";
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
jest.mock("expo-apple-authentication", () => ({
  isAvailableAsync: jest.fn(async () => true),
  signInAsync: jest.fn(),
}));
const mockAppleNonce = "5da1b76b-a2a1-4a90-9d13-baa567cb42f5";
jest.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: jest.fn(async () => "hashed-nonce"),
  randomUUID: jest.fn(() => mockAppleNonce),
}));
jest.mock("expo/virtual/env", () => ({
  env: {
    ...process.env,
    EXPO_PUBLIC_APP_ENV: "development",
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: "web-client",
    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: "ios-client",
  },
}));

const tokens = { accessToken: "first", refreshToken: "refresh", isTutorialCompleted: true };
beforeEach(() => {
  jest.clearAllMocks();
  respond("POST", paths.authLogin("kakao"), { body: tokens });
});

it("iOS에서 Apple 승인 코드와 원본 nonce로 로그인하고 세션을 저장한다", async () => {
  const platform = jest.replaceProperty(Platform, "OS", "ios");
  try {
    jest.mocked(AppleAuthentication.signInAsync).mockResolvedValue({
      authorizationCode: "apple-code",
      identityToken: "apple-id-token",
      user: "apple-user",
      state: null,
      fullName: null,
      email: null,
      realUserStatus: 1,
    });
    respond("POST", paths.authLogin("apple"), { body: tokens });
    respond("GET", paths.usersMe, { body: { displayName: "Apple 사용자" } });

    const { result } = renderViewModel(useLoginViewModel);
    await waitFor(() => expect(result.current.canUseAppleLogin).toBe(true));
    await act(() => result.current.handleAppleLogin());

    expect(randomUUID).toHaveBeenCalledTimes(1);
    expect(digestStringAsync).toHaveBeenCalledWith(CryptoDigestAlgorithm.SHA256, mockAppleNonce);
    expect(AppleAuthentication.signInAsync).toHaveBeenCalledWith({ nonce: "hashed-nonce" });
    expect(new URL(requests[0].url).pathname).toBe(paths.authLogin("apple"));
    expect(await requests[0].json()).toEqual({
      authorizationCode: "apple-code",
      nonce: mockAppleNonce,
    });
    expect(useSessionStore.getState()).toMatchObject(tokens);
  } finally {
    platform.restore();
  }
});

it.each(["android", "web"] as const)("%s에서는 Apple 로그인 요청을 시작하지 않는다", async (os) => {
  const platform = jest.replaceProperty(Platform, "OS", os);
  try {
    const { result } = renderViewModel(useLoginViewModel);
    expect(result.current.canUseAppleLogin).toBe(false);
    await act(() => result.current.handleAppleLogin());
    expect(AppleAuthentication.isAvailableAsync).not.toHaveBeenCalled();
    expect(AppleAuthentication.signInAsync).not.toHaveBeenCalled();
    expect(requests).toHaveLength(0);
  } finally {
    platform.restore();
  }
});

it("Apple 로그인을 취소하면 요청과 오류 알림 없이 버튼을 다시 활성화한다", async () => {
  const platform = jest.replaceProperty(Platform, "OS", "ios");
  const alert = jest.spyOn(Alert, "alert");
  try {
    jest
      .mocked(AppleAuthentication.signInAsync)
      .mockRejectedValueOnce({ code: "ERR_REQUEST_CANCELED" });
    const { result } = renderViewModel(useLoginViewModel);
    await waitFor(() => expect(result.current.canUseAppleLogin).toBe(true));
    await act(() => result.current.handleAppleLogin());
    expect(requests).toHaveLength(0);
    expect(alert).not.toHaveBeenCalled();
    expect(result.current.isLoggingIn).toBe(false);
  } finally {
    platform.restore();
    alert.mockRestore();
  }
});

const googleSignInSuccess = {
  type: "success",
  data: {
    idToken: "google-id-token",
    serverAuthCode: null,
    scopes: [],
    user: {
      id: "google-user",
      name: null,
      email: "test@example.com",
      photo: null,
      givenName: null,
      familyName: null,
    },
  },
} satisfies Awaited<ReturnType<typeof GoogleSignin.signIn>>;

it("Google ID 토큰으로 로그인하고 신규 사용자의 세션과 프로필을 저장한다", async () => {
  jest.mocked(GoogleSignin.hasPlayServices).mockResolvedValue(true);
  jest.mocked(GoogleSignin.signIn).mockResolvedValue(googleSignInSuccess);
  respond("POST", paths.authLogin("google"), {
    body: { ...tokens, isTutorialCompleted: false },
  });
  respond("GET", paths.usersMe, { body: { displayName: "신규 사용자" } });

  const { client, result } = renderViewModel(useLoginViewModel);
  expect(result.current.canUseGoogleLogin).toBe(true);
  await act(() => result.current.handleGoogleLogin());

  expect(GoogleSignin.configure).toHaveBeenCalledWith({
    webClientId: "web-client",
    iosClientId: "ios-client",
  });
  expect(new URL(requests[0].url).pathname).toBe(paths.authLogin("google"));
  expect(await requests[0].json()).toEqual({ idToken: "google-id-token" });
  expect(requests[1].headers.get("authorization")).toBe("Bearer first");
  expect(useSessionStore.getState()).toMatchObject({ ...tokens, isTutorialCompleted: false });
  expect(client.getQueryData(queryKeys.user.me)).toMatchObject({ displayName: "신규 사용자" });
});

it.each([
  "apple",
  "google",
] as const)("iOS에서 %s 네이티브 인증이 실패하면 로그인 API를 호출하지 않는다", async (provider) => {
  const platform = jest.replaceProperty(Platform, "OS", "ios");
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const log = jest.spyOn(console, "log").mockImplementation(() => {});
  try {
    const error = new Error("native error with sensitive details");
    if (provider === "apple") {
      jest.mocked(AppleAuthentication.signInAsync).mockRejectedValueOnce(error);
    } else {
      jest.mocked(GoogleSignin.signIn).mockRejectedValueOnce(
        Object.assign(error, {
          code: "-10",
          domain: "org.openid.appauth.oauth_token",
          userInfo: { privateValue: "native error payload" },
        }),
      );
    }
    const { result } = renderViewModel(useLoginViewModel);
    await waitFor(() => expect(result.current.canUseAppleLogin).toBe(true));
    await act(() =>
      provider === "apple" ? result.current.handleAppleLogin() : result.current.handleGoogleLogin(),
    );

    const name = provider === "apple" ? "Apple" : "Google";
    expect(requests).toHaveLength(0);
    expect(alert).toHaveBeenCalledWith(
      "로그인 실패",
      `${name} 인증을 완료하지 못했습니다. 다시 시도해 주세요.`,
    );
    const detail =
      provider === "google" ? " (sdk-error code=-10 domain=org.openid.appauth.oauth_token)" : "";
    expect(log).toHaveBeenCalledWith(`[auth] ${provider} native sign-in failed${detail}`);
    expect(JSON.stringify(log.mock.calls)).not.toContain(error.message);
    expect(JSON.stringify(log.mock.calls)).not.toContain("native error payload");
    expect(result.current.isLoggingIn).toBe(false);
  } finally {
    log.mockRestore();
    alert.mockRestore();
    platform.restore();
  }
});

it("Google SDK 성공 응답에 ID 토큰이 없으면 누락을 기록하고 로그인 API를 호출하지 않는다", async () => {
  const platform = jest.replaceProperty(Platform, "OS", "ios");
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const log = jest.spyOn(console, "log").mockImplementation(() => {});
  try {
    jest.mocked(GoogleSignin.signIn).mockResolvedValueOnce({
      ...googleSignInSuccess,
      data: { ...googleSignInSuccess.data, idToken: null },
    });

    const { result } = renderViewModel(useLoginViewModel);
    await waitFor(() => expect(result.current.canUseAppleLogin).toBe(true));
    await act(() => result.current.handleGoogleLogin());

    expect(requests).toHaveLength(0);
    expect(log).toHaveBeenCalledWith("[auth] google native sign-in failed (missing-id-token)");
    expect(result.current.isLoggingIn).toBe(false);
  } finally {
    log.mockRestore();
    alert.mockRestore();
    platform.restore();
  }
});

it("iOS Google 키체인 저장 실패를 안내하고 로그인 API를 호출하지 않는다", async () => {
  const platform = jest.replaceProperty(Platform, "OS", "ios");
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  try {
    jest.mocked(GoogleSignin.signIn).mockRejectedValueOnce({
      code: "-2",
      domain: "com.google.GIDSignIn",
    });
    const { result } = renderViewModel(useLoginViewModel);
    await waitFor(() => expect(result.current.canUseAppleLogin).toBe(true));
    await act(() => result.current.handleGoogleLogin());

    expect(requests).toHaveLength(0);
    expect(alert).toHaveBeenCalledWith(
      "로그인 실패",
      "Google 로그인 정보를 기기의 키체인에 저장하지 못했습니다.",
    );
  } finally {
    alert.mockRestore();
    platform.restore();
  }
});

it("iOS Google 인증 후 로그인 API가 503을 반환하면 서버 오류를 표시한다", async () => {
  const platform = jest.replaceProperty(Platform, "OS", "ios");
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  try {
    jest.mocked(GoogleSignin.signIn).mockResolvedValue(googleSignInSuccess);
    const message = "현재 Google 로그인을 사용할 수 없습니다.";
    respond("POST", paths.authLogin("google"), {
      status: 503,
      body: { code: "AUTH_004", message },
    });

    const { result } = renderViewModel(useLoginViewModel);
    expect(result.current.canUseGoogleLogin).toBe(true);
    await act(() => result.current.handleGoogleLogin());

    expect(requests.map((request) => new URL(request.url).pathname)).toEqual([
      paths.authLogin("google"),
    ]);
    expect(alert).toHaveBeenCalledWith("로그인 실패", message);
    expect(useSessionStore.getState().accessToken).toBeNull();
    expect(result.current.isLoggingIn).toBe(false);
  } finally {
    alert.mockRestore();
    platform.restore();
  }
});

it("Google 계정 선택을 취소하면 세션 요청 없이 로그인 버튼을 다시 활성화한다", async () => {
  jest.mocked(GoogleSignin.hasPlayServices).mockResolvedValue(true);
  jest.mocked(GoogleSignin.signIn).mockResolvedValue({ type: "cancelled", data: null });

  const { result } = renderViewModel(useLoginViewModel);
  await act(() => result.current.handleGoogleLogin());

  expect(GoogleSignin.signIn).toHaveBeenCalled();
  expect(requests).toHaveLength(0);
  expect(result.current.isLoggingIn).toBe(false);
});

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
