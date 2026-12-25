import { act, fireEvent, render } from "@testing-library/react-native";
import { router } from "expo-router";
import { AppState, StyleSheet } from "react-native";
import { useFamilyTodayMedicationSchedules } from "@/api/queries/dashboard";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { palette } from "@/constants/design-tokens";
import { FamilyTodayScheduleCard } from "@/features/family/today-medications/components/FamilyTodayScheduleCard";
import { FamilyTodayMedicationsScreen } from "@/features/family/today-medications/FamilyTodayMedicationsScreen";
import { measureScreenRender } from "@/tests/measureScreenRender";

let mockFocused = true;
jest.mock("@react-navigation/native", () => ({ useIsFocused: () => mockFocused }));
const mockRefetch = jest.fn().mockResolvedValue(undefined);
let mockFamilyId: string | string[] | undefined = "12";
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ familyId: mockFamilyId, name: "김영희" }),
  router: { back: jest.fn(), push: jest.fn() },
}));
jest.mock("@/api/queries/dashboard", () => ({ useFamilyTodayMedicationSchedules: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
jest.mock("tamagui", () => {
  const { View, Text } = require("react-native");
  return { XStack: View, YStack: View, Text };
});
const mockQuery = jest.mocked(useFamilyTodayMedicationSchedules);
const schedules = ["SUCCESS", "NEED_TAKE", "WAITING", "MISSED", "SKIP"].map((status, index) => ({
  takeTime: `${8 + index}:00`,
  status,
  prescriptionId: index + 1,
  prescriptionTitle: `처방전 ${index + 1}`,
  drugCount: 2,
  recordIds: [index + 1],
}));
function setQuery(overrides: Record<string, unknown> = {}) {
  mockQuery.mockReturnValue({
    data: {
      date: "2026-10-01",
      summary: { completedCount: 1, totalCount: 5, completionRate: 20 },
      schedules,
    },
    isEnabled: true,
    isLoading: false,
    isError: false,
    isRefetching: false,
    refetch: mockRefetch,
    ...overrides,
  } as unknown as ReturnType<typeof useFamilyTodayMedicationSchedules>);
}
describe("가족 오늘 복약 화면", () => {
  measureScreenRender("FamilyTodayMedicationsScreen", FamilyTodayMedicationsScreen);
  beforeEach(() => {
    jest.clearAllMocks();
    mockFocused = true;
    mockFamilyId = "12";
    setQuery();
  });
  it("선택한 가족의 요약과 모든 복약 상태를 표시한다", () => {
    const screen = render(<FamilyTodayMedicationsScreen />);
    expect(mockQuery).toHaveBeenCalledWith(12, true);
    expect(screen.getByText("김영희님의 오늘 복약")).toBeTruthy();
    expect(screen.getByText("오늘 복약 이행률 20%")).toBeTruthy();
    for (const label of ["복용 완료", "복용 필요", "대기", "미복용", "건너뜀"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
  });
  it("상태가 달라진 카드의 테두리만 잠시 강조한다", () => {
    jest.useFakeTimers();
    try {
      const screen = render(<FamilyTodayMedicationsScreen />);
      const getHighlightedCards = () =>
        screen
          .UNSAFE_getAllByType(FamilyTodayScheduleCard)
          .filter((card) => {
            const { style } = card.findByType(SurfaceCard).props;
            return StyleSheet.flatten(style).borderColor === palette.green_deep;
          })
          .map((card) => card.props.schedule.prescriptionId);

      expect(getHighlightedCards()).toEqual([]);

      setQuery({
        data: {
          date: "2026-10-01",
          summary: { completedCount: 2, totalCount: 5, completionRate: 40 },
          schedules: schedules.map((schedule) =>
            schedule.prescriptionId === 2 ? { ...schedule, displayStatus: "SUCCESS" } : schedule,
          ),
        },
      });
      screen.rerender(<FamilyTodayMedicationsScreen />);
      expect(getHighlightedCards()).toEqual([2]);

      act(() => jest.advanceTimersByTime(2_000));
      expect(getHighlightedCards()).toEqual([]);

      mockFamilyId = "13";
      setQuery();
      screen.rerender(<FamilyTodayMedicationsScreen />);
      expect(getHighlightedCards()).toEqual([]);
    } finally {
      jest.useRealTimers();
    }
  });
  it("하단 버튼으로 선택한 가족의 건강정보 화면에 이동한다", () => {
    const screen = render(<FamilyTodayMedicationsScreen />);
    fireEvent.press(screen.getByLabelText("가족의 의료진 제공용 건강정보 보기"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/family/health-info",
      params: { familyId: "12" },
    });
  });
  it("조회 실패 시 다시 시도할 수 있다", async () => {
    setQuery({ isError: true });
    const screen = render(<FamilyTodayMedicationsScreen />);
    await act(async () => {
      fireEvent.press(screen.getByText("다시 시도"));
    });
    expect(mockRefetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("처방전 1")).toBeNull();
    expect(screen.getByLabelText("가족의 의료진 제공용 건강정보 보기")).toBeTruthy();
  });
  it("로딩 중에는 버튼을 숨기고 완료 후 복약 정보와 함께 표시한다", () => {
    setQuery({ isLoading: true, data: undefined });
    const screen = render(<FamilyTodayMedicationsScreen />);
    expect(screen.getByLabelText("복약 정보 불러오는 중")).toBeTruthy();
    expect(screen.queryByLabelText("가족의 의료진 제공용 건강정보 보기")).toBeNull();

    setQuery();
    screen.rerender(<FamilyTodayMedicationsScreen />);
    expect(screen.queryByLabelText("복약 정보 불러오는 중")).toBeNull();
    expect(screen.getByText("오늘 복약 이행률 20%")).toBeTruthy();
    expect(screen.getByLabelText("가족의 의료진 제공용 건강정보 보기")).toBeTruthy();
  });
  it("일정이 없으면 빈 목록 안내를 표시한다", () => {
    setQuery({
      data: {
        date: "2026-10-01",
        summary: { completedCount: 0, totalCount: 0, completionRate: 0 },
        schedules: [],
      },
    });
    expect(
      render(<FamilyTodayMedicationsScreen />).getByText("오늘 예정된 복약 스케줄이 없습니다."),
    ).toBeTruthy();
  });
  it.each([
    undefined,
    "0",
    "-1",
    "abc",
    ["12", "13"],
  ])("잘못된 가족 ID %s는 본인 조회로 대체하지 않는다", (familyId) => {
    mockFamilyId = familyId;
    expect(
      render(<FamilyTodayMedicationsScreen />).getByText("가족 정보를 확인할 수 없습니다."),
    ).toBeTruthy();
    expect(mockQuery).toHaveBeenCalledWith(undefined, true);
  });

  it("화면이 가려지면 자동 조회를 중지하고 복귀하면 재개한다", () => {
    mockFocused = false;
    const screen = render(<FamilyTodayMedicationsScreen />);
    expect(mockQuery).toHaveBeenLastCalledWith(12, false);
    mockFocused = true;
    screen.rerender(<FamilyTodayMedicationsScreen />);
    expect(mockQuery).toHaveBeenLastCalledWith(12, true);
  });

  it("백그라운드에서는 조회를 중단하고 활성화 시 재개한다", () => {
    const spy = jest.mocked(AppState.addEventListener);
    const screen = render(<FamilyTodayMedicationsScreen />);
    const change = spy.mock.calls.find(([event]) => event === "change")?.[1];
    act(() => change?.("background"));
    expect(mockQuery).toHaveBeenLastCalledWith(12, false);
    act(() => change?.("active"));
    expect(mockQuery).toHaveBeenLastCalledWith(12, true);
    screen.unmount();
  });
  it("네트워크 오류에는 기존 데이터를 유지하고 권한 오류에는 숨긴다", () => {
    setQuery({ isError: true, error: new TypeError("Network request failed") });
    const screen = render(<FamilyTodayMedicationsScreen />);
    expect(screen.getByText("오늘 복약 이행률 20%")).toBeTruthy();
    setQuery({ isError: true, error: { response: { status: 403 } } });
    screen.rerender(<FamilyTodayMedicationsScreen />);
    expect(screen.queryByText("오늘 복약 이행률 20%")).toBeNull();
  });
});
