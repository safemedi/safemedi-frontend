import type { ConfigContext, ExpoConfig } from "expo/config";
import { withRunOnce } from "expo/config-plugins";

const KAKAO_LOGIN_PLUGIN_NAME = "@react-native-seoul/kakao-login";
const GOOGLE_LOGIN_PLUGIN_NAME = "@react-native-google-signin/google-signin";
const APPLE_LOGIN_PLUGIN_NAME = "expo-apple-authentication";
const APPLE_SIGNING_CHECK_PLUGIN = "./plugins/withIosAppleSignInSigningCheck.js";
const EXPO_BUILD_PROPERTIES_PLUGIN_NAME = "expo-build-properties";
const EXPO_LOCATION_PLUGIN_NAME = "expo-location";
const SENTRY_PLUGIN_NAME = "@sentry/react-native/expo";
const KAKAO_MAVEN_REPOSITORY = "https://devrepo.kakao.com/nexus/content/groups/public/";
const DEFAULT_APP_NAME = "SafeMedi";
const DEFAULT_APP_SLUG = "safeMedi";
const ANDROID_EXTRA_PROGUARD_RULES = `
-keep class com.kakao.sdk.**.model.* { <fields>; }

-keepattributes Signature,InnerClasses,EnclosingMethod
-keepattributes RuntimeVisibleAnnotations,RuntimeVisibleParameterAnnotations,AnnotationDefault
-keepclassmembers,allowshrinking,allowobfuscation interface * {
  @retrofit2.http.* <methods>;
}
-if interface * { @retrofit2.http.* <methods>; }
-keep,allowobfuscation interface <1>
-if interface * { @retrofit2.http.* <methods>; }
-keep,allowobfuscation interface * extends <1>
-keep,allowobfuscation,allowshrinking class kotlin.coroutines.Continuation
-if interface * { @retrofit2.http.* public *** *(...); }
-keep,allowoptimization,allowshrinking,allowobfuscation class <3>
-keep,allowobfuscation,allowshrinking interface retrofit2.Call
-keep,allowobfuscation,allowshrinking class retrofit2.Response

# Expo Record 옵션 변환에 필요한 어노테이션 이름과 멤버를 보존한다.
# https://github.com/expo/expo/pull/51206
-keep @interface expo.modules.kotlin.records.Field { *; }

# 현재 expo-notifications에서 연결이 누락된 공식 소비자 규칙을 보완한다.
# https://github.com/expo/expo/pull/45974
-keep class expo.modules.notifications.** { *; }
`;
const LOCATION_USAGE_DESCRIPTION =
  "현재 위치를 기반으로 지도를 표시하기 위해 위치 접근 권한이 필요합니다.";
const KAKAO_NATIVE_APP_KEY = process.env.EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY ?? "";
const GOOGLE_SERVICES_JSON = process.env.GOOGLE_SERVICES_JSON;
const GOOGLE_SERVICES_PLIST = process.env.GOOGLE_SERVICES_PLIST;
const SENTRY_ORG_SLUG = process.env.SENTRY_ORG_SLUG?.trim() || "safemedi";
const SENTRY_PROJECT_SLUG = process.env.SENTRY_PROJECT_SLUG?.trim() || "react-native";

type PluginEntry = NonNullable<ExpoConfig["plugins"]>[number];

function getPluginName(plugin: PluginEntry): string {
  return Array.isArray(plugin) ? String(plugin[0]) : String(plugin);
}

function stripManagedPlugins(plugins: readonly PluginEntry[]): PluginEntry[] {
  return plugins.filter((plugin) => {
    const pluginName = getPluginName(plugin);
    return (
      pluginName !== KAKAO_LOGIN_PLUGIN_NAME &&
      pluginName !== GOOGLE_LOGIN_PLUGIN_NAME &&
      pluginName !== APPLE_LOGIN_PLUGIN_NAME &&
      pluginName !== APPLE_SIGNING_CHECK_PLUGIN &&
      pluginName !== EXPO_BUILD_PROPERTIES_PLUGIN_NAME &&
      pluginName !== EXPO_LOCATION_PLUGIN_NAME
    );
  });
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const e2e = process.env.EXPO_PUBLIC_APP_ENV === "e2e";
  const appId = "com.safemedi.e2e";
  const existingPlugins = stripManagedPlugins((config.plugins ?? []) as PluginEntry[]);
  const existingInfoPlist = config.ios?.infoPlist ?? {};
  const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  const googleIosUrlScheme = googleIosClientId?.split(".").reverse().join(".");
  const googleLoginPlugins: PluginEntry[] =
    !e2e && googleIosUrlScheme
      ? [[GOOGLE_LOGIN_PLUGIN_NAME, { iosUrlScheme: googleIosUrlScheme }]]
      : [];

  const appConfig: ExpoConfig = {
    ...config,
    name: e2e ? "SafeMedi E2E" : (config.name ?? DEFAULT_APP_NAME),
    ...(e2e ? { scheme: "safemedi-e2e" } : {}),
    slug: config.slug ?? DEFAULT_APP_SLUG,
    ios: {
      ...config.ios,
      ...(e2e
        ? { bundleIdentifier: appId, associatedDomains: [] }
        : { googleServicesFile: GOOGLE_SERVICES_PLIST }),
      usesAppleSignIn: !e2e,
      entitlements: {
        ...config.ios?.entitlements,
        "aps-environment":
          process.env.EXPO_PUBLIC_APP_ENV === "preview" ||
          process.env.EXPO_PUBLIC_APP_ENV === "production"
            ? "production"
            : "development",
      },
      infoPlist: {
        ...existingInfoPlist,
      },
    },
    android: {
      ...config.android,
      ...(e2e
        ? { package: appId, intentFilters: [] }
        : GOOGLE_SERVICES_JSON
          ? { googleServicesFile: GOOGLE_SERVICES_JSON }
          : {}),
    },
    plugins: [
      "./plugins/withIosNetworkSessionFix.js",
      "./plugins/withIosKakaoAppDelegateFix.js",
      "./plugins/withAndroidR8Optimization.js",
      "./plugins/withSentryPrivacy.js",
      ...existingPlugins,
      ...googleLoginPlugins,
      ...(e2e
        ? []
        : [
            APPLE_LOGIN_PLUGIN_NAME,
            APPLE_SIGNING_CHECK_PLUGIN,
            "./plugins/withIosFirebase.js",
            "./plugins/withAndroidFcm.js",
          ]),
      "./plugins/withIosPodDeploymentTarget.js",
      [
        KAKAO_LOGIN_PLUGIN_NAME,
        {
          kakaoAppKey: KAKAO_NATIVE_APP_KEY,
          kotlinVersion: "2.1.20",
        },
      ],
      [
        EXPO_BUILD_PROPERTIES_PLUGIN_NAME,
        {
          ios: { useFrameworks: "static", forceStaticLinking: ["RNFBApp", "RNFBMessaging"] },
          android: {
            extraMavenRepos: [KAKAO_MAVEN_REPOSITORY],
            enableMinifyInReleaseBuilds: true,
            enableShrinkResourcesInReleaseBuilds: true,
            extraProguardRules: ANDROID_EXTRA_PROGUARD_RULES,
          },
        },
      ],
      [
        EXPO_LOCATION_PLUGIN_NAME,
        {
          locationAlwaysAndWhenInUsePermission: LOCATION_USAGE_DESCRIPTION,
          locationWhenInUsePermission: LOCATION_USAGE_DESCRIPTION,
        },
      ],
      [
        SENTRY_PLUGIN_NAME,
        {
          organization: SENTRY_ORG_SLUG || "safemedi",
          project: SENTRY_PROJECT_SLUG || "react-native",
          experimental_android: {
            enableAndroidGradlePlugin: true,
            includeProguardMapping: true,
            autoUploadProguardMapping: true,
            uploadNativeSymbols: false,
            autoUploadNativeSymbols: false,
            includeNativeSources: false,
          },
        },
      ],
    ],
  };

  // Expo가 설치된 Apple 플러그인을 자동 적용하므로 E2E 앱에서는 실행을 건너뛴다.
  return e2e
    ? withRunOnce(appConfig, { name: APPLE_LOGIN_PLUGIN_NAME, plugin: (config) => config })
    : appConfig;
};
