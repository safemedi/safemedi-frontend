import { spawnSync } from "node:child_process";

interface ShellPhaseOptions {
  shellPath: string;
  shellScript: string;
}

function makeConfig() {
  const buildPhases: { comment: string }[] = [];
  const buildPhase = {};
  const addBuildPhase = jest.fn(
    (
      _files: string[],
      _type: string,
      comment: string,
      _target: string,
      _options: ShellPhaseOptions,
    ) => {
      buildPhases.push({ comment });
      return { buildPhase };
    },
  );
  return {
    buildPhase,
    modResults: {
      addBuildPhase,
      getTarget: jest.fn(() => ({ uuid: "app-target", target: { buildPhases } })),
    },
  };
}

type Config = ReturnType<typeof makeConfig>;

jest.mock("@expo/config-plugins", () => ({
  withXcodeProject: (config: Config, action: (value: Config) => Config) => action(config),
}));

const withSigningCheck = require("../withIosAppleSignInSigningCheck") as (config: Config) => Config;

it("앱 타깃의 서명 확인 단계를 중복 추가하거나 환경 변수 값을 출력하지 않는다", () => {
  const config = makeConfig();
  withSigningCheck(config);
  withSigningCheck(config);
  expect(config.modResults.addBuildPhase).toHaveBeenCalledTimes(1);
  expect(config.modResults.addBuildPhase.mock.calls[0][3]).toBe("app-target");
  expect(config.buildPhase).toEqual({ alwaysOutOfDate: 1, showEnvVarsInLog: 0 });
});

it.each([
  ["iphonesimulator", "NO", "com.safemedi", true],
  ["iphonesimulator", "YES", "com.safemedi", false],
  ["iphonesimulator", "NO", "com.safemedi.e2e", false],
  ["iphoneos", "NO", "com.safemedi", false],
])("%s, 서명 %s, 앱 %s 빌드를 중단하지 않는다", (platform, signing, bundleId, warns) => {
  const config = withSigningCheck(makeConfig());
  const { shellPath, shellScript } = config.modResults.addBuildPhase.mock.calls[0][4];
  const result = spawnSync(shellPath, ["-c", shellScript], {
    encoding: "utf8",
    env: {
      NODE_ENV: "test",
      PLATFORM_NAME: platform,
      CODE_SIGNING_ALLOWED: signing,
      PRODUCT_BUNDLE_IDENTIFIER: bundleId,
    },
  });
  expect(result.status).toBe(0);
  expect(result.stdout.includes("warning:")).toBe(warns);
});
