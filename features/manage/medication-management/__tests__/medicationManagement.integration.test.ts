import { act, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { apiPaths as paths } from "@/api/paths";
import { usePrescriptionQuery } from "@/api/queries/prescriptions";
import { queryKeys } from "@/api/query-keys";
import { useMedicationManagementViewModel } from "@/features/manage/medication-management/useMedicationManagementViewModel";
import { useSessionStore } from "@/stores/sessionStore";
import { createFixtures } from "@/tests/test-utils/integration/fixtures";
import { deferredReply, requestsFor, respond } from "@/tests/test-utils/integration/http";
import { renderViewModel } from "@/tests/test-utils/integration/render";

const { prescription } = createFixtures();
const detailPath = paths.prescription(12);
const detailKey = queryKeys.prescriptions.detail(12);
const listKey = queryKeys.prescriptions.list;

function prescriptionItem(title = prescription.title, takeTimes = ["08:00"]) {
  return {
    ...prescription,
    title,
    medications: [{ ...prescription.medications[0], prescriptionDrugId: 23, takeTimes }],
  };
}

function serve(title = prescription.title, takeTimes = ["08:00"]) {
  const item = prescriptionItem(title, takeTimes);
  respond("GET", paths.prescriptions, { body: { prescriptions: [item] } });
  respond("GET", detailPath, { body: item });
}

function expectUpdateRequests() {
  expect(requestsFor("PATCH", detailPath)).toHaveLength(1);
  expect(requestsFor("GET", paths.prescriptions)).toHaveLength(2);
  expect(requestsFor("GET", detailPath)).toHaveLength(2);
}

async function openManagement() {
  useSessionStore.getState().setAccessToken("token");
  serve();
  const view = renderViewModel(useMedicationManagementViewModel);
  const detail = renderViewModel(() => usePrescriptionQuery(12), view.client);
  await waitFor(() => {
    expect(view.result.current.prescriptionGroups[0]?.title).toBe(prescription.title);
    expect(detail.result.current.data?.title).toBe(prescription.title);
  });
  return { ...view, detail };
}

it.each([200, 400])("시간 수정 응답 %i 이후 편집 상태와 목록·상세를 동기화한다", async (status) => {
  const { result, client, detail } = await openManagement();
  const takeTimes = ["08:00", "13:00"];
  act(() => result.current.startEditMedication(12, 23));
  act(() => result.current.toggleEditTakeSlot("LUNCH"));
  respond("PATCH", detailPath, { status, body: {} });
  if (status === 200) serve(prescription.title, takeTimes);
  act(() => result.current.saveEditMedication());
  await waitFor(() => {
    expectUpdateRequests();
    expect(client.isFetching()).toBe(0);
    expect(result.current.editingMedicationKey === null).toBe(status === 200);
  });
  expect(await requestsFor("PATCH", detailPath)[0].json()).toEqual({
    medications: [{ prescriptionDrugId: 23, takeTimes }],
  });
  const expected = status === 200 ? takeTimes : ["08:00"];
  expect(result.current.prescriptionGroups[0].medications[0].takeTimesLabel).toBe(
    `${expected.join(", ")} 복용`,
  );
  expect(detail.result.current.data?.medications[0].takeTimes).toEqual(expected);
  expect(client.getQueryData(listKey)).toMatchObject({
    prescriptions: [{ medications: [{ takeTimes: expected }] }],
  });
  if (status === 400) expect(result.current.isSaveEditEnabled).toBe(true);
});

it.each([200, 400])("이름 수정 응답 %i 이후 목록과 상세에 같은 제목을 표시한다", async (status) => {
  const alert = jest.spyOn(Alert, "alert");
  const { result, client, detail } = await openManagement();
  const title = "바꾼 이름";
  act(() => result.current.startEditPrescriptionTitle(12));
  act(() => result.current.changePrescriptionTitleDraft(title));
  const patch = deferredReply({ status, body: {} });
  respond("PATCH", detailPath, patch.handler);
  const expected = status === 200 ? title : prescription.title;
  const item = prescriptionItem(expected);
  const listRefresh = deferredReply({ body: { prescriptions: [item] } });
  const detailRefresh = deferredReply({ body: item });
  respond("GET", paths.prescriptions, listRefresh.handler);
  respond("GET", detailPath, detailRefresh.handler);
  act(() => result.current.savePrescriptionTitle());
  await waitFor(() => expect(client.getQueryData(detailKey)).toMatchObject({ title }));
  expect(client.getQueryData(listKey)).toMatchObject({ prescriptions: [{ title }] });
  patch.release();
  // 서버 응답이 롤백 누락을 가리지 않도록 재조회 중에 두 캐시를 확인한다.
  await waitFor(expectUpdateRequests);
  expect(client.getQueryData(listKey)).toMatchObject({ prescriptions: [{ title: expected }] });
  expect(client.getQueryData(detailKey)).toMatchObject({ title: expected });
  listRefresh.release();
  detailRefresh.release();
  await waitFor(() => {
    expectUpdateRequests();
    expect(client.isFetching()).toBe(0);
    expect(result.current.prescriptionGroups[0].title).toBe(expected);
    expect(detail.result.current.data?.title).toBe(expected);
  });
  expect(await requestsFor("PATCH", detailPath)[0].json()).toEqual({ title });
  expect(client.getQueryData(listKey)).toMatchObject({ prescriptions: [{ title: expected }] });
  if (status === 400) {
    act(() => {
      alert.mock.calls
        .at(-1)?.[2]
        ?.find((button) => button.text === "다시 편집")
        ?.onPress?.();
    });
    expect(result.current.prescriptionTitleDraft).toBe(title);
  }
});

it("삭제 확인 시 목록에서 제거하고 닫힌 상세 캐시를 무효화한다", async () => {
  const alert = jest.spyOn(Alert, "alert");
  const { client, result, detail } = await openManagement();
  detail.unmount();
  respond("DELETE", detailPath, { body: {} });
  respond("GET", paths.prescriptions, { body: { prescriptions: [] } });
  act(() => result.current.handleDeletePrescription(12, prescription.title));
  expect(requestsFor("DELETE", detailPath)).toHaveLength(0);
  act(() => {
    alert.mock.calls
      .at(-1)?.[2]
      ?.find((button) => button.text === "삭제")
      ?.onPress?.();
  });
  await waitFor(() => expect(result.current.prescriptionGroups).toEqual([]));
  expect(requestsFor("DELETE", detailPath)).toHaveLength(1);
  expect(client.getQueryData(listKey)).toEqual({ prescriptions: [] });
  expect(client.getQueryState(detailKey)?.isInvalidated).toBe(true);
});
