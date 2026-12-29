import { fireEvent, render, within } from "@testing-library/react-native";
import type { AppleAuthenticationButtonProps } from "expo-apple-authentication";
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

jest.mock("expo-apple-authentication", () => {
  const React = require("react");
  const { Pressable } = require("react-native");
  return {
    AppleAuthenticationButton: ({ onPress, style, testID }: AppleAuthenticationButtonProps) =>
      React.createElement(Pressable, {
        accessibilityLabel: "Apple 로그인",
        accessibilityRole: "button",
        onPress,
        style,
        testID,
      }),
    AppleAuthenticationButtonStyle: { BLACK: 1 },
    AppleAuthenticationButtonType: { SIGN_IN: 0 },
  };
});

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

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
    const { getByRole, getByText } = render(<LoginScreen />);
    expect(getByText("카카오 로그인")).toBeTruthy();
    fireEvent.press(getByRole("button", { name: "카카오 로그인" }));
    expect(mockHandleKakaoLogin).toHaveBeenCalledTimes(1);
  });

  it("로그인 진행 중에는 버튼 대신 로딩 스피너를 표시한다", () => {
    mockCanUseAppleLogin = true;
    mockCanUseGoogleLogin = true;
    mockIsLoggingIn = true;
    const { getByLabelText, queryByLabelText, queryByRole } = render(<LoginScreen />);
    expect(getByLabelText("로그인 진행 중")).toBeTruthy();
    expect(queryByLabelText("카카오 로그인")).toBeNull();
    expect(queryByRole("button", { name: "Google 계정으로 로그인" })).toBeNull();
    expect(queryByLabelText("Apple 로그인")).toBeNull();
  });

  it("Apple 로그인을 지원하면 Google, 카카오, Apple 버튼을 위에서부터 순서대로 표시한다", () => {
    mockCanUseAppleLogin = true;
    mockCanUseGoogleLogin = true;
    const { getByTestId } = render(<LoginScreen />);
    const stack = getByTestId("login-buttons");
    const buttons = within(stack).getAllByRole("button");

    expect(stack).toHaveStyle({ maxWidth: 234 });
    expect(buttons.map((button) => button.props.testID)).toEqual([
      "login-google",
      "login-kakao",
      "login-apple",
    ]);
    for (const button of buttons) {
      expect(button).toHaveStyle({ width: "100%", height: 48 });
    }
    fireEvent.press(getByTestId("login-apple"));
    expect(mockHandleAppleLogin).toHaveBeenCalledTimes(1);
  });

  it("Apple 로그인을 지원하지 않으면 인트로 이미지와 두 버튼을 함께 중앙에 배치한다", () => {
    mockCanUseGoogleLogin = true;
    const { getByTestId, queryByLabelText } = render(<LoginScreen />);
    const content = getByTestId("login-content");
    const buttons = within(content).getAllByRole("button");

    expect(content).toHaveProp(
      "contentContainerStyle",
      expect.arrayContaining([expect.objectContaining({ justifyContent: "center" })]),
    );
    expect(within(content).getByTestId("login-intro")).toBeTruthy();
    expect(buttons.map((button) => button.props.testID)).toEqual(["login-google", "login-kakao"]);
    expect(queryByLabelText("Apple 로그인")).toBeNull();
    const google = within(content).getByRole("button", { name: "Google 계정으로 로그인" });
    expect(google).toHaveStyle({ flexDirection: "row", justifyContent: "center" });
    expect(google).not.toHaveStyle({ borderWidth: 1 });
    fireEvent.press(google);
    expect(mockHandleGoogleLogin).toHaveBeenCalledTimes(1);
  });
});
