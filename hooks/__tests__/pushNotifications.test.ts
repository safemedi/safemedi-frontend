const mockRequireOptionalNativeModule = jest.fn();
const mockSetRegisteredDeviceToken = jest.fn();
const mockSetNotificationHandler = jest.fn();
const mockGetPermissionsAsync = jest.fn();
const mockRequestPermissionsAsync = jest.fn();
const mockSetNotificationChannelAsync = jest.fn();
const mockGetDevicePushTokenAsync = jest.fn();
const mockAddNotificationReceivedListener = jest.fn();
const mockAddNotificationResponseReceivedListener = jest.fn();

const mockSchedule = jest.fn();
const mockIsFcmAvailable = jest.fn();
const mockSubscribeMessage = jest.fn();
const mockSubscribeResponse = jest.fn();
const mockGetFcmToken = jest.fn();
const mockTokenRefreshUnsubscribe = jest.fn();
const mockSubscribeFcmTokenRefresh = jest.fn(
  (_listener: (token: string) => void) => mockTokenRefreshUnsubscribe,
);
jest.mock("@/hooks/fcm", () => ({
  getFcmToken: () => mockGetFcmToken(),
  isFcmAvailable: () => mockIsFcmAvailable(),
  requestFcmPermission: () =>
    mockRequestPermissionsAsync().then((value: { status: string }) => value.status === "granted"),
  subscribeFcmTokenRefresh: (listener: (token: string) => void) =>
    mockSubscribeFcmTokenRefresh(listener),
  subscribeFcmMessage: mockSubscribeMessage,
  subscribeFcmResponse: mockSubscribeResponse,
}));

let mockPlatformOS: "android" | "ios" = "android";
let mockIsDevice = true;

jest.mock("expo-device", () => ({
  get isDevice() {
    return mockIsDevice;
  },
}));

jest.mock("expo-modules-core", () => ({
  requireOptionalNativeModule: (name: string) => mockRequireOptionalNativeModule(name),
}));

jest.mock("react-native", () => ({
  Platform: {
    get OS() {
      return mockPlatformOS;
    },
  },
}));

jest.mock("expo-notifications", () => ({
  scheduleNotificationAsync: mockSchedule,
  AndroidImportance: {
    MAX: "max",
  },
  addNotificationReceivedListener: (...args: unknown[]) =>
    mockAddNotificationReceivedListener(...args),
  addNotificationResponseReceivedListener: (...args: unknown[]) =>
    mockAddNotificationResponseReceivedListener(...args),
  getDevicePushTokenAsync: (...args: unknown[]) => mockGetDevicePushTokenAsync(...args),
  getPermissionsAsync: (...args: unknown[]) => mockGetPermissionsAsync(...args),
  requestPermissionsAsync: (...args: unknown[]) => mockRequestPermissionsAsync(...args),
  setNotificationChannelAsync: (...args: unknown[]) => mockSetNotificationChannelAsync(...args),
  setNotificationHandler: (...args: unknown[]) => mockSetNotificationHandler(...args),
}));

jest.mock("@/hooks/pushNotificationTokenStore", () => ({
  clearRegisteredDeviceToken: jest.fn(),
  getRegisteredDeviceToken: jest.fn(),
  setRegisteredDeviceToken: (token: string | null) => mockSetRegisteredDeviceToken(token),
}));

function loadPushNotifications() {
  jest.resetModules();
  return require("../pushNotifications") as typeof import("../pushNotifications");
}

describe("pushNotifications", () => {
  const originalIosRemotePush = process.env.EXPO_PUBLIC_IOS_ENABLE_REMOTE_PUSH;

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsFcmAvailable.mockReturnValue(true);
    mockGetFcmToken.mockResolvedValue("fcm-token");
    mockSchedule.mockResolvedValue("id");
    mockPlatformOS = "android";
    mockIsDevice = true;
    process.env.EXPO_PUBLIC_IOS_ENABLE_REMOTE_PUSH = undefined;
    mockRequireOptionalNativeModule.mockReturnValue({});
    mockGetPermissionsAsync.mockResolvedValue({ status: "granted" });
    mockRequestPermissionsAsync.mockResolvedValue({ status: "granted" });
    mockGetDevicePushTokenAsync.mockResolvedValue({ data: "fcm-token" });
    mockAddNotificationReceivedListener.mockReturnValue({ remove: jest.fn() });
    mockAddNotificationResponseReceivedListener.mockReturnValue({ remove: jest.fn() });
  });

  afterAll(() => {
    process.env.EXPO_PUBLIC_IOS_ENABLE_REMOTE_PUSH = originalIosRemotePush;
  });

  it("native module이 없으면 권한/토큰/등록을 모두 스킵한다", async () => {
    mockRequireOptionalNativeModule.mockReturnValue(null);
    const pushNotifications = loadPushNotifications();
    const registerFn = jest.fn();

    expect(pushNotifications.isPushNotificationsNativeModuleAvailable()).toBe(false);
    await expect(pushNotifications.requestPushNotificationPermissions()).resolves.toBe(false);
    await expect(pushNotifications.getDevicePushToken()).resolves.toBeNull();
    await expect(pushNotifications.registerPushTokenWithBackend(registerFn)).resolves.toEqual({
      status: "skipped",
      reason: "native-module-unavailable",
    });

    const subscription = pushNotifications.addNotificationReceivedListener(jest.fn());
    expect(() => subscription.remove()).not.toThrow();
    pushNotifications.addNotificationResponseListener(jest.fn()).remove();
    pushNotifications.addPushTokenRefreshListener(jest.fn()).remove();
    expect(mockAddNotificationResponseReceivedListener).not.toHaveBeenCalled();
    expect(mockSubscribeFcmTokenRefresh).not.toHaveBeenCalled();
    expect(registerFn).not.toHaveBeenCalled();
  });

  it("Android에서 권한이 있으면 채널을 설정하고 FCM 토큰을 서버 등록 payload로 전달한다", async () => {
    const pushNotifications = loadPushNotifications();
    const registerFn = jest.fn(async () => undefined);

    await expect(pushNotifications.registerPushTokenWithBackend(registerFn)).resolves.toEqual({
      status: "registered",
    });

    expect(mockSetNotificationHandler).toHaveBeenCalledTimes(1);
    expect(mockSetNotificationChannelAsync).toHaveBeenCalledWith(
      "default",
      expect.objectContaining({ name: "SafeMedi 알림" }),
    );
    expect(mockSetRegisteredDeviceToken).toHaveBeenCalledWith("fcm-token");
    expect(registerFn).toHaveBeenCalledWith({ deviceToken: "fcm-token", deviceType: "ANDROID" });
  });

  it("권한 요청 결과가 거부되면 토큰 등록을 device-token-unavailable로 스킵한다", async () => {
    mockGetPermissionsAsync.mockResolvedValue({ status: "undetermined" });
    mockRequestPermissionsAsync.mockResolvedValue({ status: "denied" });
    const pushNotifications = loadPushNotifications();
    const registerFn = jest.fn();

    await expect(pushNotifications.registerPushTokenWithBackend(registerFn)).resolves.toEqual({
      status: "skipped",
      reason: "device-token-unavailable",
    });

    expect(mockRequestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(registerFn).not.toHaveBeenCalled();
  });

  it("Android 갱신 이벤트의 토큰을 다시 조회하지 않고 등록한다", async () => {
    const push = loadPushNotifications();
    const register = jest.fn();
    const listener = jest.fn();
    push.addPushTokenRefreshListener(listener);
    mockSubscribeFcmTokenRefresh.mock.calls[0][0]("rotated");
    expect(listener).toHaveBeenCalledWith("rotated");
    await push.registerPushTokenWithBackend(register, "rotated");
    expect(mockGetFcmToken).not.toHaveBeenCalled();
    expect(register).toHaveBeenCalledWith({ deviceToken: "rotated", deviceType: "ANDROID" });
  });

  it("iOS 시뮬레이터에서도 FCM 토큰을 서버에 등록하고 토큰 갱신을 구독한다", async () => {
    mockPlatformOS = "ios";
    mockIsDevice = false;
    const pushNotifications = loadPushNotifications();
    const register = jest.fn();
    const listener = jest.fn();

    await expect(pushNotifications.registerPushTokenWithBackend(register)).resolves.toEqual({
      status: "registered",
    });
    expect(register).toHaveBeenCalledWith({ deviceToken: "fcm-token", deviceType: "IOS" });

    const subscription = pushNotifications.addPushTokenRefreshListener(listener);
    expect(mockSubscribeFcmTokenRefresh).toHaveBeenCalledWith(listener);
    subscription.remove();
    expect(mockTokenRefreshUnsubscribe).toHaveBeenCalledTimes(1);
  });

  it("iOS 원격 푸시가 활성화되면 IOS deviceType으로 등록한다", async () => {
    mockPlatformOS = "ios";
    process.env.EXPO_PUBLIC_IOS_ENABLE_REMOTE_PUSH = "true";
    const pushNotifications = loadPushNotifications();
    const registerFn = jest.fn(async () => undefined);

    await expect(pushNotifications.registerPushTokenWithBackend(registerFn)).resolves.toEqual({
      status: "registered",
    });

    expect(mockSetNotificationChannelAsync).not.toHaveBeenCalled();
    expect(mockGetDevicePushTokenAsync).not.toHaveBeenCalled();
    expect(mockSetRegisteredDeviceToken).toHaveBeenCalledWith("fcm-token");
    expect(registerFn).toHaveBeenCalledWith({ deviceToken: "fcm-token", deviceType: "IOS" });
  });

  it("Android 원격 수신은 FCM만 구독하고 일반 알림만 로컬로 표시한다", () => {
    const pushNotifications = loadPushNotifications();
    const receivedListener = jest.fn();
    const responseListener = jest.fn();

    pushNotifications.addNotificationReceivedListener(receivedListener);
    pushNotifications.addNotificationResponseListener(responseListener);

    expect(mockAddNotificationReceivedListener).not.toHaveBeenCalled();
    expect(mockSubscribeResponse).toHaveBeenCalledWith(responseListener);
    const receive = mockSubscribeMessage.mock.calls[0][0];
    const data = { type: "FAMILY_MEDICATION_CHANGED", familyId: "12" };
    receive({ data });
    expect(receivedListener).toHaveBeenCalledWith(data);
    expect(mockSchedule).not.toHaveBeenCalled();
    receive({ notification: { title: "알림" } });
    expect(mockSchedule).toHaveBeenCalledTimes(1);
    expect(mockAddNotificationResponseReceivedListener).toHaveBeenCalledWith(responseListener);
  });

  it("iOS FCM이 없으면 권한 요청과 모든 구독을 건너뛴다", async () => {
    mockPlatformOS = "ios";
    mockIsFcmAvailable.mockReturnValue(false);
    const push = loadPushNotifications();
    const listener = jest.fn();
    await expect(push.requestPushNotificationPermissions()).resolves.toBe(false);
    push.addNotificationReceivedListener(listener).remove();
    push.addNotificationResponseListener(listener).remove();
    push.addPushTokenRefreshListener(listener).remove();
    expect(mockRequestPermissionsAsync).not.toHaveBeenCalled();
    expect(mockSubscribeMessage).not.toHaveBeenCalled();
    expect(mockSubscribeResponse).not.toHaveBeenCalled();
    expect(mockSubscribeFcmTokenRefresh).not.toHaveBeenCalled();
  });

  it("iOS 알림 수신과 응답 구독을 각각 해제한다", () => {
    mockPlatformOS = "ios";
    const push = loadPushNotifications();
    const received = jest.fn();
    const response = jest.fn();
    const removeReceived = jest.fn();
    const removeResponse = jest.fn();
    mockSubscribeMessage.mockReturnValue(removeReceived);
    mockSubscribeResponse.mockReturnValue(removeResponse);
    push.addNotificationReceivedListener(received).remove();
    push.addNotificationResponseListener(response).remove();
    mockSubscribeMessage.mock.calls[0][0]({ data: { type: "test" } });
    expect(received).toHaveBeenCalledWith({ type: "test" });
    expect(mockSubscribeResponse).toHaveBeenCalledWith(response);
    expect(removeReceived).toHaveBeenCalledTimes(1);
    expect(removeResponse).toHaveBeenCalledTimes(1);
  });

  it("Android 토큰이 비어 있으면 저장과 서버 등록을 건너뛴다", async () => {
    mockGetFcmToken.mockResolvedValue("");
    const register = jest.fn();
    await expect(loadPushNotifications().registerPushTokenWithBackend(register)).resolves.toEqual({
      status: "skipped",
      reason: "device-token-unavailable",
    });
    expect(mockSetRegisteredDeviceToken).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
  });
});
