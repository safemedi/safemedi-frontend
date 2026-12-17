jest.mock("@expo/config-plugins", () => ({}));

const { injectSentry } = require("../withSentryPrivacy") as {
  injectSentry: (source: string, language: string, environment: string, dsn?: string) => string;
};

const dsn = "https://public@example.invalid/1";

describe.each([
  ["kt", "    super.onCreate()\n", "io.sentry.react.RNSentrySDK.init"],
  ["swift", "    let delegate = ReactNativeDelegate()\n", "RNSentrySDK.start"],
])("%s 네이티브 Sentry 설정", (language, source, start) => {
  it("재생성해도 필터와 초기화가 한 번만 들어간다", () => {
    const result = injectSentry(source, language, "preview", dsn);
    expect(result).toContain(start);
    expect(result).toContain("sanitizeNativeEvent");
    expect(result).toContain("startSafeMediSentry(");
    expect(injectSentry(result, language, "preview", dsn)).toBe(result);
  });

  it("기존 캐시와 분리된 경로를 SDK 초기화 시 설정한다", () => {
    const result = injectSentry(source, language, "production", dsn);
    const cacheOption =
      language === "kt" ? "options.setCacheDirPath" : "options.cacheDirectoryPath =";
    expect(result).toContain(cacheOption);
    expect(result.indexOf(cacheOption)).toBeGreaterThan(result.indexOf(start));
    expect(result.indexOf('"safemedi-sentry-v1"')).toBeGreaterThan(result.indexOf(cacheOption));
  });

  it("환경 전환 시 이전 DSN과 초기화를 제거한다", () => {
    const result = injectSentry(source, language, "production", dsn);
    expect(injectSentry(result, language, "development", dsn)).toBe(source);
    expect(injectSentry(result, language, "preview")).toBe(source);
    const next = injectSentry(result, language, "preview", dsn.replace("/1", "/2"));
    expect(next).not.toContain(dsn);
    expect(next).not.toContain("production");
  });

  it("진입점이나 DSN이 올바르지 않으면 빌드 설정을 중단한다", () => {
    expect(() => injectSentry("", language, "preview", dsn)).toThrow();
    expect(() => injectSentry(source, language, "preview", `${dsn}"`)).toThrow();
  });
});
