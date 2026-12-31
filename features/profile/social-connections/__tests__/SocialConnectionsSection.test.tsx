import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { api } from "@/api/client";
import { getApiErrorMessage, getHttpStatus } from "@/api/error";
import { useSessionStore } from "@/stores/sessionStore";
import { SocialConnectionsSection } from "../SocialConnectionsSection";

const mockKakaoCredentials = jest.fn();
const mockGoogleCredentials = jest.fn();
const mockAppleCredentials = jest.fn();

jest.mock("@/api/client", () => ({
  api: { get: jest.fn(), post: jest.fn() },
}));

jest.mock("@/api/error", () => ({
  getApiErrorMessage: jest.fn(),
  getHttpStatus: jest.fn(),
}));

jest.mock("@/features/auth/useSocialCredentials", () => ({
  useSocialCredentials: () => ({
    canUseAppleLogin: false,
    canUseGoogleLogin: true,
    getKakaoCredentials: mockKakaoCredentials,
    getGoogleCredentials: mockGoogleCredentials,
    getAppleCredentials: mockAppleCredentials,
  }),
}));

const get = jest.mocked(api.get);
const post = jest.mocked(api.post);
const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
const client = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: 0 } },
});

function response(body: unknown): ReturnType<typeof api.get> {
  return { json: async () => body } as unknown as ReturnType<typeof api.get>;
}

function renderSection() {
  return render(
    <QueryClientProvider client={client}>
      <SocialConnectionsSection />
    </QueryClientProvider>,
  );
}

describe("소셜 계정 연동", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    alert.mockImplementation(() => {});
    useSessionStore.getState().setAccessToken("app-session");
    get.mockReturnValue(response({ providers: ["google"] }));
    mockGoogleCredentials.mockResolvedValue({ provider: "google", idToken: "existing-token" });
    mockKakaoCredentials.mockResolvedValue({ provider: "kakao", accessToken: "provider-token" });
    post.mockReturnValue(response({ provider: "kakao" }));
  });

  afterEach(() => {
    client.clear();
    useSessionStore.getState().clearSession();
  });

  afterAll(() => alert.mockRestore());

  it("현재 세션으로 연동 목록을 조회하고 카카오 연동 후 화면을 갱신한다", async () => {
    get
      .mockReturnValueOnce(response({ providers: ["google"] }))
      .mockReturnValue(response({ providers: ["google", "kakao"] }));
    mockKakaoCredentials.mockResolvedValue({ provider: "kakao", accessToken: "provider-token" });
    const { sessionVersion } = useSessionStore.getState();
    renderSection();

    const connect = await screen.findByRole("button", { name: "카카오 계정 연동" });
    expect(screen.queryByRole("button", { name: "Google 계정 연동" })).toBeNull();
    expect(get).toHaveBeenCalledWith("/api/v1/auth/connections", {
      signal: expect.anything(),
      context: { requiredSessionVersion: sessionVersion },
    });

    fireEvent.press(connect);
    fireEvent.press(screen.getByRole("button", { name: "Google로 기존 계정 인증" }));
    await waitFor(() => expect(screen.getAllByText("연동됨")).toHaveLength(2));
    expect(post).toHaveBeenCalledWith("/api/v1/auth/connections/kakao", {
      json: {
        existingProvider: "google",
        existingAccount: { idToken: "existing-token" },
        targetAccount: { accessToken: "provider-token" },
      },
      retry: 0,
      context: { requiredSessionVersion: sessionVersion, skipAuthRefresh: true },
    });
    expect(get).toHaveBeenCalledTimes(2);
    expect(useSessionStore.getState().accessToken).toBe("app-session");
  });

  it("인증을 취소하면 연동 요청과 오류 안내를 생략한다", async () => {
    mockKakaoCredentials.mockResolvedValue(null);
    renderSection();
    const connect = await screen.findByRole("button", { name: "카카오 계정 연동" });

    fireEvent.press(connect);
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Google로 기존 계정 인증" })),
    );

    expect(mockGoogleCredentials).toHaveBeenCalledTimes(1);
    expect(mockKakaoCredentials).toHaveBeenCalledTimes(1);
    expect(post).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });

  it("기존 계정 인증을 취소하면 신규 계정 인증을 시작하지 않는다", async () => {
    mockGoogleCredentials.mockResolvedValue(null);
    renderSection();
    fireEvent.press(await screen.findByRole("button", { name: "카카오 계정 연동" }));
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Google로 기존 계정 인증" })),
    );
    expect(mockKakaoCredentials).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it("인증 도중 세션을 종료하면 이전 연동 요청을 보내지 않는다", async () => {
    let finish: (credentials: unknown) => void = () => {};
    mockGoogleCredentials.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    renderSection();
    fireEvent.press(await screen.findByRole("button", { name: "카카오 계정 연동" }));
    fireEvent.press(screen.getByRole("button", { name: "Google로 기존 계정 인증" }));

    await act(async () => {
      useSessionStore.getState().clearSession();
      finish({ provider: "google", idToken: "existing-token" });
    });

    expect(mockKakaoCredentials).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it("이미 다른 계정에 연결된 경우 서버 메시지를 표시하고 재시도를 허용한다", async () => {
    const message = "이미 다른 SafeMedi 계정에 연결된 소셜 계정입니다.";
    mockKakaoCredentials.mockResolvedValue({ provider: "kakao", accessToken: "provider-token" });
    post.mockImplementationOnce(() => {
      throw new Error("HTTP 409");
    });
    jest.mocked(getApiErrorMessage).mockResolvedValue(message);
    renderSection();
    fireEvent.press(await screen.findByRole("button", { name: "카카오 계정 연동" }));
    fireEvent.press(screen.getByRole("button", { name: "Google로 기존 계정 인증" }));

    await waitFor(() => expect(alert).toHaveBeenCalledWith("계정 연동 실패", message));
    expect(screen.getByRole("button", { name: "카카오 계정 연동" })).toBeEnabled();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("연동 요청이 401이면 목록을 재조회하고 인증부터 재시도한다", async () => {
    post.mockImplementationOnce(() => {
      throw new Error("HTTP 401");
    });
    jest.mocked(getHttpStatus).mockReturnValue(401);
    jest.mocked(getApiErrorMessage).mockResolvedValue("인증 실패");
    renderSection();
    fireEvent.press(await screen.findByRole("button", { name: "카카오 계정 연동" }));
    fireEvent.press(screen.getByRole("button", { name: "Google로 기존 계정 인증" }));
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        "계정 연동 실패",
        expect.stringContaining("기존 계정 인증부터 다시 시도"),
      ),
    );
    expect(get).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByRole("button", { name: "카카오 계정 연동" }));
    fireEvent.press(screen.getByRole("button", { name: "Google로 기존 계정 인증" }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(mockGoogleCredentials).toHaveBeenCalledTimes(2);
    expect(mockKakaoCredentials).toHaveBeenCalledTimes(2);
  });

  it("현재 기기에서 기존 계정 인증이 불가능하면 연동을 제한한다", async () => {
    get.mockReturnValue(response({ providers: ["apple"] }));
    renderSection();
    expect(
      await screen.findByText("기존 연동 계정으로 인증할 수 있는 기기에서 다시 시도해 주세요."),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "카카오 계정 연동" })).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });
});
