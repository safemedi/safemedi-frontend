import { fireEvent, render, within } from "@testing-library/react-native";
import { measureScreenRender } from "@/tests/measureScreenRender";
import { LoginScreen } from "../LoginScreen";

const mockHandleKakaoLogin = jest.fn();
const mockHandleGoogleLogin = jest.fn();
const mockHandleAppleLogin = jest.fn();
const mockRetry = jest.fn();

let mockAuthState:
  | { kind: "loading" }
  | { kind: "error"; retry: () => void; logout: () => void }
  | { kind: "redirect"; href: "/(auth)/login" | "/(tabs)/dashboard" } = {
  kind: "redirect",
  href: "/(auth)/login",
};

jest.mock("expo-router", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    Redirect: ({ href }: { href: string }) => React.createElement(Text, null, `redirect:${href}`),
  };
});

jest.mock("expo-linear-gradient", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    LinearGradient: ({ children }: { children: React.ReactNode }) =>
      React.createElement(View, null, children),
  };
});

jest.mock("tamagui", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    YStack: ({ children }: { children: React.ReactNode }) =>
      React.createElement(View, null, children),
  };
});

jest.mock("@/components/AuthGateView", () => {
  const React = require("react");
  const { Pressable, Text } = require("react-native");
  return {
    AuthGateView: ({ kind, onRetry }: { kind: string; onRetry?: () => void }) =>
      React.createElement(
        Pressable,
        { accessibilityLabel: `auth-${kind}`, onPress: onRetry },
        React.createElement(Text, null, kind),
      ),
  };
});

jest.mock("@/hooks/useAuthRouteState", () => ({
  useAuthRouteState: () => mockAuthState,
}));

let mockIsLoggingIn = false;
let mockCanUseGoogleLogin = false;
let mockCanUseAppleLogin = false;

jest.mock("../useLoginViewModel", () => ({
  useLoginViewModel: () => ({
    canUseAppleLogin: mockCanUseAppleLogin,
    canUseGoogleLogin: mockCanUseGoogleLogin,
    isLoggingIn: mockIsLoggingIn,
    handleGoogleLogin: mockHandleGoogleLogin,
    handleKakaoLogin: mockHandleKakaoLogin,
    handleAppleLogin: mockHandleAppleLogin,
  }),
}));

describe("LoginScreen", () => {
  measureScreenRender("LoginScreen", LoginScreen);
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthState = { kind: "redirect", href: "/(auth)/login" };
    mockIsLoggingIn = false;
    mockCanUseGoogleLogin = false;
    mockCanUseAppleLogin = false;
  });

  it("loading 상태에서는 AuthGateView를 렌더링한다", () => {
    mockAuthState = { kind: "loading" };
    const { getByLabelText } = render(<LoginScreen />);
    expect(getByLabelText("auth-loading")).toBeTruthy();
  });

  it("error 상태에서는 retry를 전달한다", () => {
    mockAuthState = { kind: "error", retry: mockRetry, logout: jest.fn() };
    const { getByLabelText } = render(<LoginScreen />);
    fireEvent.press(getByLabelText("auth-error"));
    expect(mockRetry).toHaveBeenCalledTimes(1);
  });

  it("로그인 화면이 아닌 redirect 상태이면 Redirect를 렌더링한다", () => {
    mockAuthState = { kind: "redirect", href: "/(tabs)/dashboard" };
    const { getByText } = render(<LoginScreen />);
    expect(getByText("redirect:/(tabs)/dashboard")).toBeTruthy();
  });

  it("카카오 로그인 버튼 클릭 시 handleKakaoLogin을 호출한다", () => {
    const { getByLabelText } = render(<LoginScreen />);
    fireEvent.press(getByLabelText("카카오 소셜로그인"));
    expect(mockHandleKakaoLogin).toHaveBeenCalledTimes(1);
  });

  it("로그인 진행 중에는 버튼 대신 로딩 스피너를 표시한다", () => {
    mockCanUseAppleLogin = true;
    mockCanUseGoogleLogin = true;
    mockIsLoggingIn = true;
    const { getByLabelText, queryByLabelText } = render(<LoginScreen />);
    expect(getByLabelText("로그인 진행 중")).toBeTruthy();
    expect(queryByLabelText("카카오 소셜로그인")).toBeNull();
    expect(queryByLabelText("Google 소셜로그인")).toBeNull();
    expect(queryByLabelText("Apple 로그인")).toBeNull();
  });

  it("Apple 로그인을 지원하면 같은 줄에 동일한 크기의 Apple 버튼을 표시한다", () => {
    mockCanUseAppleLogin = true;
    mockCanUseGoogleLogin = true;
    const { getByTestId } = render(<LoginScreen />);
    const buttons = within(getByTestId("login-buttons"));
    const apple = buttons.getByRole("button", { name: "Apple 로그인" });

    expect(buttons.getAllByRole("button")).toHaveLength(3);
    expect(apple).toHaveStyle({ width: 64, height: 64 });
    fireEvent.press(apple);
    expect(mockHandleAppleLogin).toHaveBeenCalledTimes(1);
  });

  it("Apple 로그인을 지원하지 않으면 카카오와 Google 버튼만 가운데 정렬한다", () => {
    mockCanUseGoogleLogin = true;
    const { getByTestId, queryByLabelText, queryByText } = render(<LoginScreen />);
    const row = getByTestId("login-buttons");
    const buttons = within(row);
    const kakao = buttons.getByRole("button", { name: "카카오 소셜로그인" });
    const google = buttons.getByRole("button", { name: "Google 소셜로그인" });

    expect(row).toHaveStyle({ flexDirection: "row", justifyContent: "center" });
    expect(buttons.getAllByRole("button")).toHaveLength(2);
    expect(queryByLabelText("Apple 로그인")).toBeNull();
    expect(kakao).toHaveStyle({ width: 64, height: 64 });
    expect(google).toHaveStyle({ width: 64, height: 64 });
    expect(queryByText(/로그인/)).toBeNull();
    fireEvent.press(google);
    expect(mockHandleGoogleLogin).toHaveBeenCalledTimes(1);
  });
});
