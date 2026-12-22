import { useSessionStore } from "@/stores/sessionStore";
import { useUserStore } from "@/stores/userStore";
import { createFixtures } from "@/tests/test-utils/integration/fixtures";
import { requests, respond } from "@/tests/test-utils/integration/http";
import { renderWithProviders } from "@/tests/test-utils/integration/render";
import { DashboardScreen } from "../DashboardScreen";

const schedulePath = "/api/v1/medication-records/today";
beforeEach(() => {
  const { user, prescription } = createFixtures();
  useSessionStore.getState().setAccessToken("test-token");
  useUserStore.getState().setUser(user);
  respond("GET", "/api/v1/prescriptions", { body: { prescriptions: [prescription] } });
  respond("GET", "/api/v1/notifications/unread-count", { body: { unreadCount: 0 } });
});

it("로그인한 사용자의 오늘 일정과 최근 처방전을 표시한다", async () => {
  respond("GET", schedulePath, { body: createFixtures().today, delayMs: 30 });
  const view = renderWithProviders(<DashboardScreen />);
  expect(view.getByText("대시보드 정보를 불러오는 중입니다.")).toBeTruthy();
  expect(await view.findByText(/📋 가상 내과 처방/)).toBeTruthy();
  expect(view.getByText("1개 약물 분석")).toBeTruthy();
  expect(requests.find((r) => r.url.endsWith(schedulePath))?.headers.get("Authorization")).toBe(
    "Bearer test-token",
  );
});

it("일정 조회가 실패하면 오류와 재시도 버튼을 표시한다", async () => {
  respond("GET", schedulePath, { status: 400, body: { message: "조회 실패" } });
  const view = renderWithProviders(<DashboardScreen />);
  expect(await view.findByText("대시보드 정보를 불러오지 못했습니다.")).toBeTruthy();
  expect(view.getByText("다시 시도")).toBeTruthy();
  expect(requests.filter((r) => r.url.endsWith(schedulePath))).toHaveLength(1);
});
