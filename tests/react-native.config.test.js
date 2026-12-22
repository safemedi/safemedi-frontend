const { dependencies } = require("../react-native.config");

it.each([
  "@react-native-firebase/app",
  "@react-native-firebase/messaging",
])("%s의 자동 연결을 Android에서만 비활성화한다", (name) => {
  expect(dependencies[name].platforms.android).toBeNull();
  expect(dependencies[name].platforms.ios).toBeUndefined();
});

it("E2E는 iOS에서도 Firebase 자동 연결을 비활성화한다", () => {
  const original = process.env.EXPO_PUBLIC_APP_ENV;
  try {
    process.env.EXPO_PUBLIC_APP_ENV = "e2e";
    jest.isolateModules(() => {
      const config = require("../react-native.config");
      for (const name of ["@react-native-firebase/app", "@react-native-firebase/messaging"]) {
        expect(config.dependencies[name].platforms.ios).toBeNull();
      }
    });
  } finally {
    if (original === undefined) delete process.env.EXPO_PUBLIC_APP_ENV;
    else process.env.EXPO_PUBLIC_APP_ENV = original;
  }
});
