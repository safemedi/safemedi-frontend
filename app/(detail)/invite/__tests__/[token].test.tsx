import { render } from "@testing-library/react-native";
import { useInvitationNavigationStore } from "@/stores/invitationNavigationStore";
import InviteTokenRoute from "../[token]";

const mockReplace = jest.fn();
let mockNavigationReady = true;
let mockAuthHref = "/(tabs)/dashboard";

jest.mock("@/hooks/useAuthRouteState", () => ({
  useAuthRouteState: () => ({ kind: "redirect", href: mockAuthHref }),
}));
jest.mock("@/components/AuthGateView", () => ({ AuthGateView: () => null }));

const mockUseLocalSearchParams = jest.fn();
const mockInviteAcceptScreen = jest.fn<null, [{ token: string | null }]>(() => null);

jest.mock("expo-router", () => ({
  useRootNavigationState: () => (mockNavigationReady ? { key: "root" } : undefined),
  router: { replace: (href: string) => mockReplace(href) },
  useLocalSearchParams: () => mockUseLocalSearchParams(),
}));

jest.mock("@/features/family/invite-accept/InviteAcceptScreen", () => ({
  InviteAcceptScreen: (props: { token: string | null }) => mockInviteAcceptScreen(props),
}));

describe("app/(detail)/invite/[token]", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockNavigationReady = true;
    mockAuthHref = "/(tabs)/dashboard";
    useInvitationNavigationStore.setState({ pendingToken: null });
  });

  it("루트가 준비되기 전에는 초대만 보관하고 준비 후 로그인으로 이동한다", () => {
    mockNavigationReady = false;
    mockAuthHref = "/(auth)/login";
    mockUseLocalSearchParams.mockReturnValue({ token: "invite-token" });
    const { rerender } = render(<InviteTokenRoute />);
    expect(useInvitationNavigationStore.getState().pendingToken).toBe("invite-token");
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockInviteAcceptScreen).not.toHaveBeenCalled();
    mockNavigationReady = true;
    rerender(<InviteTokenRoute />);
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/(auth)/login");
  });

  it("로그인이 필요하면 초대를 보관하고 로그인 화면으로 이동한다", () => {
    mockAuthHref = "/(auth)/login";
    mockUseLocalSearchParams.mockReturnValue({ token: "invite-token" });
    render(<InviteTokenRoute />);
    expect(useInvitationNavigationStore.getState().pendingToken).toBe("invite-token");
    expect(mockReplace).toHaveBeenCalledWith("/(auth)/login");
    expect(mockInviteAcceptScreen).not.toHaveBeenCalled();
  });

  it("튜토리얼이 필요해도 초대를 보관한다", () => {
    mockAuthHref = "/(auth)/tutorial";
    mockUseLocalSearchParams.mockReturnValue({ token: "invite-token" });
    render(<InviteTokenRoute />);
    expect(useInvitationNavigationStore.getState().pendingToken).toBe("invite-token");
    expect(mockReplace).toHaveBeenCalledWith("/(auth)/tutorial");
  });

  it("초대 화면에 복귀하면 보관한 목적지를 비운다", () => {
    useInvitationNavigationStore.setState({ pendingToken: "invite-token" });
    mockUseLocalSearchParams.mockReturnValue({ token: "invite-token" });
    render(<InviteTokenRoute />);
    expect(useInvitationNavigationStore.getState().pendingToken).toBeNull();
    expect(mockInviteAcceptScreen).toHaveBeenCalledWith({ token: "invite-token" });
  });

  it("token 문자열을 그대로 전달한다", () => {
    mockUseLocalSearchParams.mockReturnValue({ token: "abc123" });
    render(<InviteTokenRoute />);

    expect(mockInviteAcceptScreen).toHaveBeenCalledWith({ token: "abc123" });
  });

  it("배열 파라미터는 첫 번째 값을 사용한다", () => {
    mockUseLocalSearchParams.mockReturnValue({ token: ["first", "second"] });
    render(<InviteTokenRoute />);

    expect(mockInviteAcceptScreen).toHaveBeenCalledWith({ token: "first" });
  });

  it("token이 없으면 null을 전달한다", () => {
    mockUseLocalSearchParams.mockReturnValue({ token: undefined });
    render(<InviteTokenRoute />);

    expect(mockInviteAcceptScreen).toHaveBeenCalledWith({ token: null });
  });
});
