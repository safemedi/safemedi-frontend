import { render, waitFor } from "@testing-library/react-native";
import { queryKeys } from "@/api/query-keys";
import { PushNotificationSync } from "../PushNotificationSync";

const mockPostDeviceToken = jest.fn();
const mockRegisterDeviceToken = jest.fn(({ body }: { body?: unknown }) =>
  body ? mockPostDeviceToken(body) : Promise.resolve(),
);
const mockRegisterPushTokenWithBackend = jest.fn();
const mockAddNotificationReceivedListener = jest.fn();
const mockAddNotificationResponseListener = jest.fn();
const mockCancelQueries = jest.fn();
const mockInvalidateQueries = jest.fn();
const mockReceivedRemove = jest.fn();
const mockResponseRemove = jest.fn();

let mockHydrated = true;
let mockAccessToken: string | null = "token";
let tokenListener: ((token: string) => void) | undefined;
const mockTokenRemove = jest.fn();
let receivedListener: ((data?: Record<string, unknown>) => void) | undefined;
let responseListener: (() => void) | undefined;

jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({
    cancelQueries: mockCancelQueries,
    invalidateQueries: mockInvalidateQueries,
  }),
}));

jest.mock("@/api/queries/device-token", () => ({
  useRegisterDeviceTokenMutation: () => ({ mutateAsync: mockRegisterDeviceToken }),
}));

jest.mock("@/hooks/pushNotifications", () => ({
  addPushTokenRefreshListener: (listener: (token: string) => void) => {
    tokenListener = listener;
    return { remove: mockTokenRemove };
  },
  addNotificationReceivedListener: (listener: () => void) =>
    mockAddNotificationReceivedListener(listener),
  addNotificationResponseListener: (listener: () => void) =>
    mockAddNotificationResponseListener(listener),
  registerPushTokenWithBackend: (registerFn: unknown, refreshedToken?: string) =>
    mockRegisterPushTokenWithBackend(registerFn, refreshedToken),
}));

jest.mock("@/hooks/useSessionHydrated", () => ({
  useSessionHydrated: () => mockHydrated,
}));

jest.mock("@/stores/sessionStore", () => ({
  useSessionStore: (selector: (state: { accessToken: string | null }) => unknown) =>
    selector({ accessToken: mockAccessToken }),
}));

describe("PushNotificationSync", () => {
  const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

  beforeEach(() => {
    jest.clearAllMocks();
    mockHydrated = true;
    mockAccessToken = "token";
    tokenListener = undefined;
    receivedListener = undefined;
    responseListener = undefined;
    mockPostDeviceToken.mockResolvedValue({ message: "ok" });
    mockRegisterPushTokenWithBackend.mockImplementation(
      async (registerFn: (body: unknown) => void, refreshedToken?: string) => {
        await registerFn({ deviceToken: refreshedToken ?? "token", deviceType: "ANDROID" });
        return { status: "registered" };
      },
    );
    mockAddNotificationReceivedListener.mockImplementation((listener: () => void) => {
      receivedListener = listener;
      return { remove: mockReceivedRemove };
    });
    mockAddNotificationResponseListener.mockImplementation((listener: () => void) => {
      responseListener = listener;
      return { remove: mockResponseRemove };
    });
  });

  afterAll(() => {
    warnSpy.mockRestore();
  });

  it("세션 hydrate 전이거나 accessToken이 없으면 토큰 등록을 시작하지 않는다", () => {
    mockHydrated = false;
    render(<PushNotificationSync />);
    expect(mockRegisterPushTokenWithBackend).not.toHaveBeenCalled();

    mockHydrated = true;
    mockAccessToken = null;
    render(<PushNotificationSync />);
    expect(mockRegisterPushTokenWithBackend).not.toHaveBeenCalled();
  });

  it("로그인 상태면 디바이스 토큰을 등록하고 푸시 수신 시 알림/대시보드 쿼리를 무효화한다", async () => {
    const { unmount } = render(<PushNotificationSync />);

    await waitFor(() =>
      expect(mockPostDeviceToken).toHaveBeenCalledWith({
        deviceToken: "token",
        deviceType: "ANDROID",
      }),
    );

    receivedListener?.();
    responseListener?.();

    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: ["notification"] });
    expect(mockInvalidateQueries).toHaveBeenCalledWith({
      queryKey: queryKeys.dashboard.todayMedicationSchedules,
    });
    expect(mockInvalidateQueries).toHaveBeenCalledTimes(4);

    unmount();
    expect(mockTokenRemove).toHaveBeenCalledTimes(1);
    expect(mockReceivedRemove).toHaveBeenCalledTimes(1);
    expect(mockResponseRemove).toHaveBeenCalledTimes(1);
  });

  it("토큰 갱신 시 재등록하고 로그아웃 후 갱신은 무시한다", async () => {
    const { unmount } = render(<PushNotificationSync />);
    await waitFor(() => expect(mockPostDeviceToken).toHaveBeenCalledTimes(1));
    tokenListener?.("token");
    tokenListener?.("rotated");
    await waitFor(() => expect(mockPostDeviceToken).toHaveBeenCalledTimes(2));
    expect(mockPostDeviceToken).toHaveBeenLastCalledWith({
      deviceToken: "rotated",
      deviceType: "ANDROID",
    });
    unmount();
    tokenListener?.("after-logout");
    await Promise.resolve();
    expect(mockPostDeviceToken).toHaveBeenCalledTimes(2);
  });

  it("토큰 등록이 스킵되면 개발 로그를 남긴다", async () => {
    mockRegisterPushTokenWithBackend.mockResolvedValue({
      status: "skipped",
      reason: "device-token-unavailable",
    });

    render(<PushNotificationSync />);

    await waitFor(() =>
      expect(warnSpy).toHaveBeenCalledWith(
        "[PushNotificationSync] FCM 디바이스 토큰 등록 스킵 (device-token-unavailable)",
      ),
    );
  });

  it("토큰 등록 실패는 토큰이 포함될 수 있는 원본 오류를 로그에 남기지 않는다", async () => {
    mockRegisterPushTokenWithBackend.mockRejectedValue(new Error("network"));

    render(<PushNotificationSync />);

    await waitFor(() =>
      expect(warnSpy).toHaveBeenCalledWith("[PushNotificationSync] FCM 디바이스 토큰 등록 실패"),
    );
  });

  it("cleanup 이후 완료된 등록 callback은 서버 요청을 생략한다", async () => {
    const { unmount } = render(<PushNotificationSync />);
    mockRegisterPushTokenWithBackend.mockImplementationOnce(async (register) => {
      unmount();
      await register({ deviceToken: "late-token", deviceType: "ANDROID" });
      return { status: "registered" };
    });
    await waitFor(() => expect(mockReceivedRemove).toHaveBeenCalledTimes(1));
    expect(mockPostDeviceToken).not.toHaveBeenCalled();
  });

  it("가족 복약 메시지는 해당 가족의 활성 쿼리만 갱신한다", async () => {
    render(<PushNotificationSync />);
    await receivedListener?.({ type: "FAMILY_MEDICATION_CHANGED", familyId: "12" });
    const target = { queryKey: queryKeys.family.todayMedicationSchedules(12), exact: true };
    expect(mockCancelQueries).toHaveBeenCalledWith(target);
    expect(mockInvalidateQueries).toHaveBeenCalledTimes(1);
    expect(mockInvalidateQueries).toHaveBeenCalledWith({ ...target, refetchType: "active" });
  });
  it.each([
    "",
    "0",
    "-2",
    "1e2",
    "9007199254740992",
    undefined,
    12,
  ])("잘못된 가족 ID %s는 무시한다", async (familyId) => {
    render(<PushNotificationSync />);
    await receivedListener?.({ type: "FAMILY_MEDICATION_CHANGED", familyId });
    expect(mockInvalidateQueries).not.toHaveBeenCalled();
  });
});
