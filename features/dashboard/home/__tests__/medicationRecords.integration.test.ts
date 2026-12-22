import { act, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { apiPaths as paths } from "@/api/paths";
import { queryKeys } from "@/api/query-keys";
import { useDashboardViewModel } from "@/features/dashboard/home/useDashboardViewModel";
import { useSessionStore } from "@/stores/sessionStore";
import { createFixtures } from "@/tests/test-utils/integration/fixtures";
import { deferredReply, requests, respond } from "@/tests/test-utils/integration/http";
import { renderViewModel } from "@/tests/test-utils/integration/render";

it("중복 탭을 무시하고 두 처방 중 실패한 항목만 복구한다", async () => {
  useSessionStore.getState().setAccessToken("token");
  const alert = jest.spyOn(Alert, "alert");
  const { today, prescription } = createFixtures();
  const first = today.schedules[0];
  const second = { ...first, prescriptionId: 13, recordIds: [35], takeTime: "13:00" };
  const initial = {
    ...today,
    summary: { ...today.summary, totalCount: 2 },
    schedules: [first, second],
  };
  respond("GET", paths.prescriptions, { body: { prescriptions: [prescription] } });
  respond("GET", paths.medicationRecordsToday, { body: initial });
  const { result, client } = renderViewModel(useDashboardViewModel);
  await waitFor(() => expect(result.current.scheduleCards).toHaveLength(2));
  const [a, b] = result.current.scheduleCards.map((card) => card.prescriptions[0]);
  const final = {
    ...initial,
    summary: { completedCount: 1, totalCount: 2, completionRate: 50 },
    schedules: [{ ...first, status: "SUCCESS" }, second],
  };
  const refresh = deferredReply({ body: final });
  const failure = deferredReply({ status: 400, body: {} });
  respond("GET", paths.medicationRecordsToday, refresh.handler);
  let count = 0;
  respond("PATCH", paths.medicationRecords, () =>
    ++count === 1 ? { body: {} } : failure.handler(),
  );
  act(() => {
    result.current.markPrescriptionAsTaken(a);
    result.current.markPrescriptionAsTaken(a);
    result.current.markPrescriptionAsTaken(b);
  });
  await waitFor(() => expect(result.current.adherenceRate).toBe(100));
  failure.release();
  await waitFor(() => expect(alert).toHaveBeenCalledWith("복약 처리 실패", expect.any(String)));
  const key = queryKeys.dashboard.todayMedicationSchedules;
  expect(client.getQueryState(key)?.fetchStatus).toBe("fetching");
  expect(client.getQueryData(key)).toMatchObject(final);
  refresh.release();
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(result.current.adherenceRate).toBe(50);
  expect(result.current.scheduleCards.map((card) => card.prescriptions[0].canMarkAsTaken)).toEqual([
    false,
    true,
  ]);
  expect(result.current.takingPrescriptionIds).toEqual([]);
  expect(
    await Promise.all(requests.filter((r) => r.method === "PATCH").map((r) => r.json())),
  ).toEqual([
    { recordIds: [34], status: "SUCCESS" },
    { recordIds: [35], status: "SUCCESS" },
  ]);
});
