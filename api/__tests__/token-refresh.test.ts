const mockPostReissueToken = jest.fn<Promise<unknown>, [string]>();
const mockSetAccessToken = jest.fn();
const mockSetRefreshToken = jest.fn();
const mockRemoveQueries = jest.fn();
const mockClearUser = jest.fn();
const mockRestoreDeviceTokenState = jest.fn();
const mockMarkDeviceTokenCleanupPending = jest.fn();
const mockClearRegisteredDeviceToken = jest.fn();
const mockClearSession = jest.fn(() => {
  mockRefreshToken = null;
});

let mockRefreshToken: string | null = "old-refresh-token";
let mockSessionVersion = 1;

jest.mock("ky", () => ({
  __esModule: true,
  isHTTPError: (error: unknown): boolean =>
    typeof error === "object" && error !== null && "response" in error,
}));

jest.mock("@/api/endpoints/auth", () => ({
  postReissueToken: (refreshToken: string) => mockPostReissueToken(refreshToken),
}));

jest.mock("@/api/query-client", () => ({
  queryClient: { removeQueries: mockRemoveQueries },
}));

jest.mock("@/hooks/pushNotificationTokenStore", () => ({
  restoreDeviceTokenState: () => mockRestoreDeviceTokenState(),
  getRegisteredDeviceToken: () => "registered-device-token",
  markDeviceTokenCleanupPending: (token: string) => mockMarkDeviceTokenCleanupPending(token),
  clearRegisteredDeviceToken: () => mockClearRegisteredDeviceToken(),
}));

jest.mock("@/stores/userStore", () => ({
  useUserStore: { getState: () => ({ clearUser: mockClearUser }) },
}));

function httpError(status: number): { response: { status: number } } {
  return { response: { status } };
}

jest.mock("@/stores/sessionStore", () => ({
  useSessionStore: {
    getState: () => ({
      refreshToken: mockRefreshToken,
      sessionVersion: mockSessionVersion,
      clearSession: mockClearSession,
      setAccessToken: mockSetAccessToken,
      setRefreshToken: mockSetRefreshToken,
    }),
  },
}));

function loadTokenRefresh() {
  let refreshModule: typeof import("../token-refresh") | undefined;
  let deviceLifecycle: typeof import("@/hooks/deviceTokenLifecycle") | undefined;
  jest.isolateModules(() => {
    refreshModule = require("../token-refresh");
    deviceLifecycle = require("@/hooks/deviceTokenLifecycle");
  });
  if (!refreshModule || !deviceLifecycle) {
    throw new Error("세션 갱신 모듈을 불러오지 못했습니다.");
  }
  const { runDeviceTokenOperation } = deviceLifecycle;
  return {
    ...refreshModule,
    waitForDeviceCleanup: () => runDeviceTokenOperation(async () => {}),
  };
}

describe("api/token-refresh", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRefreshToken = "old-refresh-token";
    mockSessionVersion = 1;
  });

  it("refreshToken으로 재발급에 성공하면 세션을 갱신하고 새 accessToken을 반환한다", async () => {
    mockPostReissueToken.mockResolvedValue({
      accessToken: "new-access-token",
      refreshToken: "new-refresh-token",
    });
    const { refreshAccessToken } = loadTokenRefresh();

    const result = await refreshAccessToken();

    expect(mockPostReissueToken).toHaveBeenCalledWith("old-refresh-token");
    expect(mockSetAccessToken).toHaveBeenCalledWith("new-access-token");
    expect(mockSetRefreshToken).toHaveBeenCalledWith("new-refresh-token");
    expect(result).toBe("new-access-token");
  });

  it("refreshToken이 없으면 재발급 API를 호출하지 않고 null을 반환한다", async () => {
    mockRefreshToken = null;
    const { refreshAccessToken } = loadTokenRefresh();

    const result = await refreshAccessToken();

    expect(mockPostReissueToken).not.toHaveBeenCalled();
    expect(result).toBeNull();
  });

  it("재발급 API가 401이면 세션과 인증 캐시를 즉시 정리하고 기기 토큰 정리를 예약한다", async () => {
    mockPostReissueToken.mockRejectedValue(httpError(401));
    let finishRestore: () => void = () => {};
    mockRestoreDeviceTokenState.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finishRestore = resolve;
      }),
    );
    const { refreshAccessToken, waitForDeviceCleanup } = loadTokenRefresh();

    await expect(refreshAccessToken()).resolves.toBeNull();

    expect(mockClearSession).toHaveBeenCalledTimes(1);
    expect(mockClearUser).toHaveBeenCalledTimes(1);
    expect(mockRemoveQueries).toHaveBeenCalledWith({ queryKey: ["dashboard"] });
    const removedQueries = mockRemoveQueries.mock.calls.length;
    expect(mockMarkDeviceTokenCleanupPending).not.toHaveBeenCalled();
    await expect(refreshAccessToken()).resolves.toBeNull();
    expect(mockPostReissueToken).toHaveBeenCalledTimes(1);

    mockRefreshToken = "new-login-refresh-token";
    mockSessionVersion += 1;
    finishRestore();
    await waitForDeviceCleanup();

    expect(mockMarkDeviceTokenCleanupPending).toHaveBeenCalledWith("registered-device-token");
    expect(mockClearRegisteredDeviceToken).toHaveBeenCalledTimes(1);
    expect(mockClearSession).toHaveBeenCalledTimes(1);
    expect(mockRemoveQueries).toHaveBeenCalledTimes(removedQueries);
    expect(mockRefreshToken).toBe("new-login-refresh-token");
    expect(mockSetAccessToken).not.toHaveBeenCalled();
    expect(mockSetRefreshToken).not.toHaveBeenCalled();
  });

  it("재발급 API가 네트워크 오류로 실패하면 세션을 정리하지 않고 오류를 그대로 던진다", async () => {
    const networkError = new Error("network down");
    mockPostReissueToken.mockRejectedValue(networkError);
    const { refreshAccessToken } = loadTokenRefresh();

    await expect(refreshAccessToken()).rejects.toBe(networkError);
    expect(mockSetAccessToken).not.toHaveBeenCalled();
    expect(mockSetRefreshToken).not.toHaveBeenCalled();
    expect(mockClearSession).not.toHaveBeenCalled();
  });

  it("재발급 API가 5xx로 실패하면 세션을 정리하지 않고 오류를 그대로 던진다", async () => {
    mockPostReissueToken.mockRejectedValue(httpError(500));
    const { refreshAccessToken } = loadTokenRefresh();

    await expect(refreshAccessToken()).rejects.toEqual(httpError(500));
    expect(mockSetAccessToken).not.toHaveBeenCalled();
    expect(mockSetRefreshToken).not.toHaveBeenCalled();
  });

  it("응답을 기다리는 동안 세션의 refreshToken이 바뀌면 응답을 버리고 세션을 갱신하지 않는다", async () => {
    let resolvePromise: (value: { accessToken: string; refreshToken: string }) => void = () => {};
    mockPostReissueToken.mockReturnValue(
      new Promise((resolve) => {
        resolvePromise = resolve;
      }),
    );
    const { refreshAccessToken } = loadTokenRefresh();

    const resultPromise = refreshAccessToken();
    mockRefreshToken = "changed-during-request";
    resolvePromise({ accessToken: "new-access-token", refreshToken: "new-refresh-token" });
    const result = await resultPromise;

    expect(result).toBeNull();
    expect(mockSetAccessToken).not.toHaveBeenCalled();
    expect(mockSetRefreshToken).not.toHaveBeenCalled();
  });

  it.each([
    ["갱신 토큰", "new-login-refresh-token", 1],
    ["세션 버전", "old-refresh-token", 2],
  ])("%s이 변경되면 이전 갱신의 401로 새 세션을 정리하지 않는다", async (_, refreshToken, version) => {
    let rejectRefresh: (error: unknown) => void = () => {};
    mockPostReissueToken.mockReturnValue(
      new Promise((_, reject) => {
        rejectRefresh = reject;
      }),
    );
    const { refreshAccessToken } = loadTokenRefresh();
    const pending = refreshAccessToken();
    mockRefreshToken = refreshToken;
    mockSessionVersion = version;
    rejectRefresh(httpError(401));

    await expect(pending).resolves.toBeNull();
    expect(mockClearSession).not.toHaveBeenCalled();
    expect(mockRefreshToken).toBe(refreshToken);
    expect(mockRemoveQueries).not.toHaveBeenCalled();
    expect(mockRestoreDeviceTokenState).not.toHaveBeenCalled();
  });

  it("동시에 여러 번 호출되어도 재발급 API는 한 번만 호출된다(single-flight)", async () => {
    let resolvePromise: (value: { accessToken: string; refreshToken: string }) => void = () => {};
    mockPostReissueToken.mockReturnValue(
      new Promise((resolve) => {
        resolvePromise = resolve;
      }),
    );
    const { refreshAccessToken } = loadTokenRefresh();

    const first = refreshAccessToken();
    const second = refreshAccessToken();

    resolvePromise({ accessToken: "new-access-token", refreshToken: "new-refresh-token" });
    const [firstResult, secondResult] = await Promise.all([first, second]);

    expect(mockPostReissueToken).toHaveBeenCalledTimes(1);
    expect(firstResult).toBe("new-access-token");
    expect(secondResult).toBe("new-access-token");
  });
});
