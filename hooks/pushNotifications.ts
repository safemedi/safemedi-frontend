import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";
import type { DeviceType } from "@/api/types";
import {
  getFcmToken,
  isFcmAvailable,
  requestFcmPermission,
  subscribeFcmMessage,
  subscribeFcmResponse,
  subscribeFcmTokenRefresh,
} from "@/hooks/fcm";
import { setRegisteredDeviceToken } from "@/hooks/pushNotificationTokenStore";

export {
  clearRegisteredDeviceToken,
  getRegisteredDeviceToken,
} from "@/hooks/pushNotificationTokenStore";

type ExpoNotificationsModule = typeof import("expo-notifications");

type NotificationListener = (data?: Record<string, string | object>) => void;
type NotificationResponseListener = () => void;

type EventSubscription = {
  remove: () => void;
};

export type PushTokenRegistrationResult =
  | { readonly status: "registered" }
  | {
      readonly status: "skipped";
      readonly reason: "native-module-unavailable" | "device-token-unavailable";
    };

const NOOP_SUBSCRIPTION: EventSubscription = { remove: () => {} };
const EXPO_PUSH_TOKEN_NATIVE_MODULE = "ExpoPushTokenManager";

let notificationsModule: ExpoNotificationsModule | null | undefined;
let notificationHandlerConfigured = false;
let pushNativeModuleChecked = false;
let pushNativeModuleAvailable = false;

function isPushTokenNativeModuleAvailable(): boolean {
  if (pushNativeModuleChecked) {
    return pushNativeModuleAvailable;
  }

  pushNativeModuleChecked = true;
  pushNativeModuleAvailable = requireOptionalNativeModule(EXPO_PUSH_TOKEN_NATIVE_MODULE) !== null;
  return pushNativeModuleAvailable;
}

function configureNotificationHandler(module: ExpoNotificationsModule): void {
  if (notificationHandlerConfigured) {
    return;
  }

  module.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
  notificationHandlerConfigured = true;
}

function loadNotificationsModule(): ExpoNotificationsModule | null {
  if (notificationsModule !== undefined) {
    return notificationsModule;
  }

  if (!isPushTokenNativeModuleAvailable()) {
    notificationsModule = null;
    return null;
  }

  try {
    notificationsModule = require("expo-notifications") as ExpoNotificationsModule;
    configureNotificationHandler(notificationsModule);
  } catch {
    notificationsModule = null;
  }

  return notificationsModule;
}

export function isPushNotificationsNativeModuleAvailable(): boolean {
  return isFcmAvailable() && (Platform.OS === "ios" || isPushTokenNativeModuleAvailable());
}

export async function requestPushNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === "ios") {
    return isFcmAvailable() ? requestFcmPermission() : false;
  }
  const notifications = loadNotificationsModule();
  if (!notifications) {
    return false;
  }

  const { status: existingStatus } = await notifications.getPermissionsAsync();
  if (existingStatus === "granted") {
    return true;
  }

  const { status } = await notifications.requestPermissionsAsync();
  return status === "granted";
}

export async function getDevicePushToken(refreshedToken?: string): Promise<string | null> {
  if (!isPushNotificationsNativeModuleAvailable()) return null;
  const hasPermission = await requestPushNotificationPermissions();
  if (!hasPermission) {
    return null;
  }

  if (Platform.OS === "android") {
    const notifications = loadNotificationsModule();
    if (!notifications) return null;
    await notifications.setNotificationChannelAsync("default", {
      name: "SafeMedi 알림",
      importance: notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#00C950",
    });
  }

  const token = refreshedToken ?? (await getFcmToken());
  if (!token) return null;

  await setRegisteredDeviceToken(token);
  return token;
}

export async function registerPushTokenWithBackend(
  registerFn: (body: { deviceToken: string; deviceType: DeviceType }) => Promise<unknown>,
  refreshedToken?: string,
): Promise<PushTokenRegistrationResult> {
  if (!isPushNotificationsNativeModuleAvailable()) {
    return { status: "skipped", reason: "native-module-unavailable" };
  }

  const deviceToken = await getDevicePushToken(refreshedToken);
  if (!deviceToken) {
    return { status: "skipped", reason: "device-token-unavailable" };
  }

  await registerFn({
    deviceToken,
    deviceType: Platform.OS === "ios" ? "IOS" : "ANDROID",
  });
  return { status: "registered" };
}

export function addNotificationReceivedListener(listener: NotificationListener): EventSubscription {
  if (!isPushNotificationsNativeModuleAvailable()) return NOOP_SUBSCRIPTION;
  const remove = subscribeFcmMessage(({ data, notification }) => {
    listener(data);
    if (Platform.OS !== "android" || !notification || data?.type === "FAMILY_MEDICATION_CHANGED")
      return;
    const { title, body } = notification;
    if (!title && !body) return;
    void loadNotificationsModule()
      ?.scheduleNotificationAsync({
        content: { title, body, data, sound: "default" },
        trigger: { channelId: notification.android?.channelId ?? "default" },
      })
      .catch(() => {
        if (__DEV__) console.warn("포그라운드 알림 표시 실패");
      });
  });
  return { remove };
}

export function addNotificationResponseListener(
  listener: NotificationResponseListener,
): EventSubscription {
  if (!isPushNotificationsNativeModuleAvailable()) return NOOP_SUBSCRIPTION;
  const unsubscribe = subscribeFcmResponse(listener);
  const local =
    Platform.OS === "android"
      ? loadNotificationsModule()?.addNotificationResponseReceivedListener(listener)
      : undefined;
  return {
    remove: () => {
      unsubscribe();
      local?.remove();
    },
  };
}

export function addPushTokenRefreshListener(listener: (token: string) => void): EventSubscription {
  if (!isPushNotificationsNativeModuleAvailable()) return NOOP_SUBSCRIPTION;
  return { remove: subscribeFcmTokenRefresh(listener) };
}
