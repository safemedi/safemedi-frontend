const { dependencies } = require("../react-native.config");

it.each([
  "@react-native-firebase/app",
  "@react-native-firebase/messaging",
])("일반 빌드는 %s 패키지의 자동 연결 설정을 사용한다", (name) => {
  expect(dependencies[name]).toBeUndefined();
});

it("E2E는 양쪽 모두 Firebase 자동 연결을 비활성화한다", () => {
  const original = process.env.EXPO_PUBLIC_APP_ENV;
  try {
    process.env.EXPO_PUBLIC_APP_ENV = "e2e";
    jest.isolateModules(() => {
      const config = require("../react-native.config");
      for (const name of ["@react-native-firebase/app", "@react-native-firebase/messaging"]) {
        expect(config.dependencies[name].platforms.ios).toBeNull();
        expect(config.dependencies[name].platforms.android).toBeNull();
      }
    });
  } finally {
    if (original === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
    else process.env.EXPO_PUBLIC_APP_ENV = original;
  }
});
