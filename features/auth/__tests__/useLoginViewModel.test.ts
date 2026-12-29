import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { type KakaoOAuthToken, login } from "@react-native-seoul/kakao-login";
import { act, renderHook } from "@testing-library/react-native";
import { Alert, Platform } from "react-native";

import { getApiErrorMessage } from "@/api/error";
import { useLoginMutation } from "@/api/queries/user";

import { useLoginViewModel } from "../useLoginViewModel";

jest.mock("@react-native-seoul/kakao-login", () => ({
  login: jest.fn(),
}));

jest.mock("@/api/error", () => ({
  getApiErrorMessage: jest.fn(),
}));

jest.mock("@/api/queries/user", () => ({
  useLoginMutation: jest.fn(),
}));

jest.mock("expo-apple-authentication", () => ({
  isAvailableAsync: jest.fn(async () => false),
}));

jest.mock("expo/virtual/env", () => ({
  env: {
    ...process.env,
    EXPO_PUBLIC_APP_ENV: "development",
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: "web-client.apps.googleusercontent.com",
    EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: "ios-client.apps.googleusercontent.com",
  },
}));

const mockLogin = login as unknown as jest.MockedFunction<() => Promise<KakaoOAuthToken>>;

const mockKakaoOAuthToken: KakaoOAuthToken = {
  accessToken: "kakao-access-token",
  refreshToken: "refresh",
  idToken: "id",
  accessTokenExpiresAt: new Date(),
  refreshTokenExpiresAt: new Date(),
  scopes: [],
};
const mockGetApiErrorMessage = getApiErrorMessage as jest.MockedFunction<typeof getApiErrorMessage>;
const mockUseLoginMutation = useLoginMutation as jest.MockedFunction<typeof useLoginMutation>;

describe("useLoginViewModel", () => {
  const mockMutateAsync = jest.fn();
  const mockAlert = jest.spyOn(Alert, "alert").mockImplementation(() => {});

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseLoginMutation.mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof useLoginMutation>);
  });

  afterAll(() => {
    mockAlert.mockRestore();
  });

  it.each([
    {
      scenario: "일치하는 URL scheme",
      schemes: ["com.googleusercontent.apps.ios-client"],
      enabled: true,
    },
    {
      scenario: "이전 URL scheme",
      schemes: ["com.googleusercontent.apps.previous-client"],
      enabled: false,
    },
    { scenario: "미등록 URL scheme", schemes: [], enabled: false },
    { scenario: "네이티브 모듈이 없는 빌드", schemes: null, enabled: false },
  ])("iOS에서 $scenario 기준으로 Google 로그인을 활성화한다", async ({ schemes, enabled }) => {
    const platform = jest.replaceProperty(Platform, "OS", "ios");
    const expoModulesCore =
      jest.requireMock<typeof import("expo-modules-core")>("expo-modules-core");
    const mockNativeModule = jest
      .spyOn(expoModulesCore, "requireOptionalNativeModule")
      .mockReturnValue(schemes ? { schemes } : null);
    try {
      jest.mocked(GoogleSignin.signIn).mockResolvedValue({ type: "cancelled", data: null });

      const { result } = renderHook(() => useLoginViewModel());
      expect(mockNativeModule).toHaveBeenCalledWith("SafeMediAppUrlSchemes");
      expect(result.current.canUseGoogleLogin).toBe(enabled);
      await act(() => result.current.handleGoogleLogin());

      expect(GoogleSignin.configure).toHaveBeenCalledTimes(Number(enabled));
      expect(GoogleSignin.signIn).toHaveBeenCalledTimes(Number(enabled));
      expect(GoogleSignin.hasPlayServices).not.toHaveBeenCalled();
      expect(mockMutateAsync).not.toHaveBeenCalled();
    } finally {
      mockNativeModule.mockRestore();
      platform.restore();
    }
  });

  it("카카오 SDK accessToken으로 백엔드 로그인을 호출한다", async () => {
    mockLogin.mockResolvedValue(mockKakaoOAuthToken);
    mockMutateAsync.mockResolvedValue({
      accessToken: "app-access-token",
      profile: { isTutorialCompleted: false },
    });

    const { result } = renderHook(() => useLoginViewModel());

    await act(async () => {
      await result.current.handleKakaoLogin();
    });

    expect(mockLogin).toHaveBeenCalledTimes(1);
    expect(mockMutateAsync).toHaveBeenCalledWith({
      provider: "kakao",
      accessToken: "kakao-access-token",
    });
    expect(mockAlert).not.toHaveBeenCalled();
  });

  it("사용자가 카카오 로그인을 취소하면 Alert를 표시하지 않는다", async () => {
    mockLogin.mockRejectedValue(new Error("User cancelled login"));

    const { result } = renderHook(() => useLoginViewModel());

    await act(async () => {
      await result.current.handleKakaoLogin();
    });

    expect(mockMutateAsync).not.toHaveBeenCalled();
    expect(mockAlert).not.toHaveBeenCalled();
  });

  it("백엔드 로그인 실패 시 Alert를 표시한다", async () => {
    mockLogin.mockResolvedValue(mockKakaoOAuthToken);
    mockMutateAsync.mockRejectedValue(new Error("network error"));
    mockGetApiErrorMessage.mockResolvedValue("서버 오류");

    const { result } = renderHook(() => useLoginViewModel());

    await act(async () => {
      await result.current.handleKakaoLogin();
    });

    expect(mockAlert).toHaveBeenCalledWith("로그인 실패", "서버 오류");
    expect(mockGetApiErrorMessage).toHaveBeenCalledWith(
      expect.any(Error),
      "로그인 처리 중 오류가 발생했습니다.",
    );
  });

  it("로그인 진행 중에는 isLoggingIn이 true이다", async () => {
    let resolveLogin: (value: KakaoOAuthToken) => void = () => {};
    mockLogin.mockImplementation(
      () =>
        new Promise<KakaoOAuthToken>((resolve) => {
          resolveLogin = resolve;
        }),
    );
    mockMutateAsync.mockResolvedValue({
      accessToken: "app-access-token",
      profile: { isTutorialCompleted: false },
    });

    const { result } = renderHook(() => useLoginViewModel());

    act(() => {
      void result.current.handleKakaoLogin();
    });

    expect(result.current.isLoggingIn).toBe(true);

    await act(async () => {
      resolveLogin(mockKakaoOAuthToken);
      await Promise.resolve();
    });

    expect(result.current.isLoggingIn).toBe(false);
  });
});
