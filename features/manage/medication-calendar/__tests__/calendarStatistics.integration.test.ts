import { act, waitFor } from "@testing-library/react-native";
import { apiPaths as paths } from "@/api/paths";
import { queryKeys } from "@/api/query-keys";
import { useMedicationCalendarViewModel } from "@/features/manage/medication-calendar/useMedicationCalendarViewModel";
import { useSessionStore } from "@/stores/sessionStore";
import { respond } from "@/tests/test-utils/integration/http";
import { renderViewModel } from "@/tests/test-utils/integration/render";

beforeEach(() => useSessionStore.getState().setAccessToken("token"));
it("복약 달력에서 이전 달과 이번 달의 통계를 전환한다", async () => {
  function serveMonth(startDate: string, endDate: string, takenCount: number) {
    respond("GET", `${paths.medicationsStatistics}?startDate=${startDate}&endDate=${endDate}`, {
      body: { startDate, endDate, totalCount: 4, takenCount, dailyCompliance: [] },
    });
    respond("GET", `${paths.medicationRecords}?type=DAILY&date=${endDate}`, {
      body: { date: endDate, records: [] },
    });
  }
  serveMonth("2026-01-01", "2026-01-12", 3);
  serveMonth("2025-12-01", "2025-12-31", 2);
  const { result, client } = renderViewModel(() =>
    useMedicationCalendarViewModel(new Date(2026, 0, 12)),
  );
  await waitFor(() => expect(result.current.periodSummary.complianceRate).toBe(75));
  act(() => result.current.goToPreviousMonth());
  await waitFor(() => expect(result.current.periodSummary.complianceRate).toBe(50));
  act(() => result.current.goToNextMonth());
  await waitFor(() => expect(result.current.periodSummary.complianceRate).toBe(75));
  expect(
    client.getQueryData(queryKeys.medications.statistics("2025-12-01", "2025-12-31")),
  ).toMatchObject({ totalTaken: 2 });
});
