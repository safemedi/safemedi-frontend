import { act, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { apiPaths as paths } from "@/api/paths";
import { queryKeys } from "@/api/query-keys";
import { useDashboardViewModel } from "@/features/dashboard/home/useDashboardViewModel";
import { useIngredientAnalysisViewModel } from "@/features/scan/ingredient-analysis/useIngredientAnalysisViewModel";
import { usePrescriptionDraftStore } from "@/features/scan/prescription-scan/usePrescriptionDraftStore";
import { usePrescriptionScanResultViewModel } from "@/features/scan/prescription-scan-result/usePrescriptionScanResultViewModel";
import { useSessionStore } from "@/stores/sessionStore";
import { createFixtures } from "@/tests/test-utils/integration/fixtures";
import { requests, respond } from "@/tests/test-utils/integration/http";
import { renderViewModel } from "@/tests/test-utils/integration/render";

it("스캔 약물을 수정해 분석하고 등록 실패 후 같은 입력으로 재시도하면 목록과 일정이 갱신된다", async () => {
  useSessionStore.getState().setAccessToken("token");
  const alert = jest.spyOn(Alert, "alert");
  const { today, prescription } = createFixtures();
  const dates = { startDate: today.date, endDate: "2026-01-15" };
  const draft = {
    title: prescription.title,
    ...dates,
    isDateRangeConfident: true,
    medications: [{ drugName: "오인식", atcCode: "OLD" }],
  };
  usePrescriptionDraftStore.getState().setResult({ imageUri: "file:///test.jpg", draft });
  const scan = renderViewModel(usePrescriptionScanResultViewModel);
  const drug = { drugName: "가상정", drugCode: "NEW", atcCode: "TEST" };
  act(() => scan.result.current.handlePressEditMedication(0));
  act(() => scan.result.current.handleSelectMedicationDrug(0, drug));
  act(() => scan.result.current.handleToggleMedicationTakeSlot(0, "MORNING"));
  act(() => scan.result.current.handlePressCompleteMedicationEdit());
  await act(() => scan.result.current.handlePressAnalyze());
  scan.unmount();
  respond("POST", paths.prescriptionsAnalysis, {
    body: {
      analyzedMedications: [
        { ...drug, status: "SAFE", warnings: [], precautions: [], efficacy: [] },
      ],
      safetySummary: { safeCount: 1, cautionCount: 0, dangerCount: 0 },
    },
  });
  respond("GET", paths.prescriptions, { body: { prescriptions: [] } });
  respond("GET", paths.medicationRecordsToday, { body: { ...today, schedules: [] } });
  const { client, result } = renderViewModel(
    () => ({ analysis: useIngredientAnalysisViewModel(), dashboard: useDashboardViewModel() }),
    scan.client,
  );
  await waitFor(() =>
    expect(result.current.analysis.result?.medications[0].drugName).toBe(drug.drugName),
  );
  expect(await requests.find((r) => r.url.endsWith(paths.prescriptionsAnalysis))?.json()).toEqual({
    medications: [{ drugCode: "NEW" }],
  });
  const input = {
    title: draft.title,
    ...dates,
    takeTimes: ["08:00"],
    medications: [{ ...drug, takeTimes: ["08:00"] }],
  };
  respond("POST", paths.prescriptions, { status: 400, body: {} });
  await act(() => result.current.analysis.handlePressConfirm());
  expect(alert).toHaveBeenCalledWith("복약 등록 실패", expect.any(String));
  expect(result.current.analysis.request).toEqual(input);
  expect(usePrescriptionDraftStore.getState().result?.draft).toEqual(draft);
  expect(client.getQueryData(queryKeys.prescriptions.list)).toEqual({ prescriptions: [] });
  respond("POST", paths.prescriptions, { body: { prescriptionId: 12, message: "완료" } });
  respond("GET", paths.prescriptions, { body: { prescriptions: [prescription] } });
  respond("GET", paths.medicationRecordsToday, { body: today });
  await act(() => result.current.analysis.handlePressConfirm());
  const saves = requests.filter((r) => r.method === "POST" && r.url.endsWith(paths.prescriptions));
  expect(saves).toHaveLength(2);
  for (const save of saves) expect(await save.json()).toEqual({ ...input, isDoctorApproved: true });
  await waitFor(() =>
    expect(result.current.dashboard.recentPrescriptions[0]?.prescriptionId).toBe(12),
  );
  expect(client.getQueryData(queryKeys.dashboard.todayMedicationSchedules)).toEqual(today);
  expect(alert).toHaveBeenLastCalledWith("복약 등록 완료", "완료", expect.any(Array));
  act(() => {
    alert.mock.calls.at(-1)?.[2]?.[0].onPress?.();
  });
  expect(usePrescriptionDraftStore.getState().result).toBeNull();
  expect(result.current.analysis.request).toBeNull();
});
