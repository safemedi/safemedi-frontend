import * as Sentry from "@sentry/react-native";
import { render } from "@testing-library/react-native";

jest.mock("expo-application", () => ({
  applicationId: "com.safemedi",
  nativeApplicationVersion: "1.6.0",
  nativeBuildVersion: "9",
}));

jest.mock("@sentry/react-native", () => ({
  init: jest.fn(),
  wrap: (Component: unknown) => Component,
  expoRouterIntegration: () => ({}),
}));

import RootLayout, { unstable_settings } from "../_layout";

type SentryInitConfig = typeof import("@/utils/sentry-privacy").sentryPrivacy;
// clearAllMocks가 실행되기 전, 모듈 로드 시 한 번 호출된 Sentry.init 인자를 미리 캡처해둔다.
const sentryInitConfig = (Sentry.init as jest.Mock).mock.calls[0]?.[0] as SentryInitConfig;

const mockStackScreen = jest.fn<null, [unknown]>(() => null);
const mockProfileSync = jest.fn(() => null);

jest.mock("expo-router", () => {
  const React = require("react");
  const { View } = require("react-native");
  const Stack = ({ children }: { children: React.ReactNode }) =>
    React.createElement(View, {}, children);
  Stack.Screen = (props: unknown) => {
    mockStackScreen(props);
    return null;
  };
  return { Stack };
});

jest.mock("@/components/ProfileSync", () => ({
  ProfileSync: () => mockProfileSync(),
}));

jest.mock("tamagui", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    TamaguiProvider: ({ children }: { children: React.ReactNode }) =>
      React.createElement(View, {}, children),
  };
});

jest.mock("../../tamagui.config", () => ({
  tamaguiConfig: {},
}));

describe("app/_layout", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("앱 루트 설정(anchor)을 유지한다", () => {
    expect(unstable_settings.anchor).toBe("index");
  });

  it("ProfileSync와 주요 Stack.Screen 구성을 렌더링한다", () => {
    render(<RootLayout />);

    expect(mockProfileSync).toHaveBeenCalledTimes(1);

    const names = mockStackScreen.mock.calls
      .map((call) => (call[0] as unknown as { name?: string })?.name)
      .filter(Boolean);
    expect(names).toEqual(["index", "(auth)", "(tabs)", "(detail)"]);
  });

  it.each([
    "touch",
    "console",
    "navigation",
    "ui.click",
    "unknown",
  ])("%s 문구를 수집하지 않는다", (category) => {
    expect(sentryInitConfig.beforeBreadcrumb({ category, data: { label: "가상약" } })).toBeNull();
  });

  it("요청에서 등록된 경로와 상태 코드만 남긴다", () => {
    const result = sentryInitConfig.beforeBreadcrumb({
      category: "xhr",
      message: "가상약",
      data: {
        url: "https://fake.test/api/v1/family-invitations/secret-token/accept?q=private",
        status_code: 500,
        body: "가상약",
      },
    });
    expect(result?.data).toEqual({
      url: "/api/v1/family-invitations/[redacted]/accept",
      status_code: 500,
    });
    expect(JSON.stringify(result)).not.toMatch(/가상약|secret-token|private|fake.test/);
  });
});

it("JS 이벤트에 실제 빌드 버전을 설정하고 네이티브 필터를 덮어쓰지 않는다", () => {
  expect(sentryInitConfig).toMatchObject({
    autoInitializeNativeSdk: false,
    release: "com.safemedi@1.6.0+9",
    dist: "9",
    beforeSend: expect.any(Function),
    beforeSendTransaction: expect.any(Function),
  });
});

it.each([
  ["preview", "https://public@example.invalid/1", true],
  ["production", "https://public@example.invalid/1", true],
  ["development", "https://public@example.invalid/1", false],
  ["production", "", false],
])("%s 환경과 DSN에 따라 모바일 추적을 설정한다", (environment, dsn, enableNative) => {
  const previous = process.env;
  try {
    process.env = { ...previous, EXPO_PUBLIC_APP_ENV: environment, EXPO_PUBLIC_SENTRY_DSN: dsn };
    jest.isolateModules(() => {
      require("../_layout");
      const sdk = require("@sentry/react-native") as typeof Sentry;
      expect(sdk.init).toHaveBeenCalledWith(
        expect.objectContaining({
          enableNative,
          autoInitializeNativeSdk: false,
          enableAutoSessionTracking: true,
        }),
      );
    });
  } finally {
    process.env = previous;
  }
});
