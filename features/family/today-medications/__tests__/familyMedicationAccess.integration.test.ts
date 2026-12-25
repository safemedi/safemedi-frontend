import { act, waitFor } from "@testing-library/react-native";
import { NetworkError } from "ky";
import { apiPaths } from "@/api/paths";
import { queryKeys } from "@/api/query-keys";
import { useFamilyTodayMedicationsViewModel } from "@/features/family/today-medications/useFamilyTodayMedicationsViewModel";
import { useSessionStore } from "@/stores/sessionStore";
import { createFixtures } from "@/tests/test-utils/integration/fixtures";
import { deferredReply, requestsFor, respond } from "@/tests/test-utils/integration/http";
import { renderViewModel } from "@/tests/test-utils/integration/render";

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ familyId: "12" }),
}));

const familyId = 12;
const path = `${apiPaths.medicationRecordsToday}?familyId=${familyId}`;
const key = queryKeys.family.todayMedicationSchedules(familyId);

function failNetwork(): never {
  throw new TypeError("Network request failed");
}

it("가족 복약 권한 오류 후에는 재조회에 성공할 때까지 이전 기록을 표시하지 않는다", async () => {
  useSessionStore.getState().setAccessToken("token");
  const { today } = createFixtures();
  respond("GET", path, { body: today });
  const { client, result } = renderViewModel(useFamilyTodayMedicationsViewModel);
  await waitFor(() => expect(result.current.data).toEqual(today));

  respond("GET", path, failNetwork);
  await act(() => client.invalidateQueries({ queryKey: key }));
  expect(client.getQueryState(key)?.error).toBeInstanceOf(NetworkError);
  expect(result.current.data).toEqual(today);
  expect(result.current.isError).toBe(false);

  respond("GET", path, { status: 403, body: { code: "FAM_003" } });
  await act(() => client.invalidateQueries({ queryKey: key }));
  expect(client.getQueryData(key)).toBeNull();
  await waitFor(() => expect(result.current.data).toBeUndefined());
  expect(result.current.isError).toBe(true);

  respond("GET", path, failNetwork);
  await act(() => client.invalidateQueries({ queryKey: key }));
  expect(client.getQueryState(key)?.error).toBeInstanceOf(NetworkError);
  expect(client.getQueryData(key)).toBeNull();
  expect(result.current.data).toBeUndefined();
  expect(result.current.isError).toBe(true);

  respond("GET", path, { body: today });
  await act(() => client.invalidateQueries({ queryKey: key }));
  await waitFor(() => expect(result.current.data).toEqual(today));
  expect(result.current.isError).toBe(false);
});

it("가족 복약 조회가 401이고 토큰 갱신에 실패하면 이전 기록을 숨긴다", async () => {
  useSessionStore.getState().setAccessToken("token");
  useSessionStore.getState().setRefreshToken("refresh-token");
  const { today } = createFixtures();
  respond("GET", path, { body: today });
  const { client, result } = renderViewModel(useFamilyTodayMedicationsViewModel);
  await waitFor(() => expect(result.current.data).toEqual(today));

  respond("GET", path, { status: 401, body: {} });
  respond("POST", apiPaths.authReissue, failNetwork);
  await act(() => client.invalidateQueries({ queryKey: key }));

  expect(requestsFor("POST", apiPaths.authReissue)).toHaveLength(1);
  expect(client.getQueryData(key)).toBeNull();
  await waitFor(() => expect(result.current.data).toBeUndefined());
  expect(result.current.isError).toBe(true);
  expect(useSessionStore.getState().accessToken).toBe("token");
});

it("401 이후 토큰 갱신 중 푸시가 조회를 교체해도 이전 기록을 다시 표시하지 않는다", async () => {
  useSessionStore.getState().setAccessToken("token");
  useSessionStore.getState().setRefreshToken("refresh-token");
  const { today } = createFixtures();
  respond("GET", path, { body: today });
  const { client, result } = renderViewModel(useFamilyTodayMedicationsViewModel);
  await waitFor(() => expect(result.current.data).toEqual(today));

  const reissue = deferredReply({
    body: { accessToken: "renewed-token", refreshToken: "renewed-refresh-token" },
  });
  respond("GET", path, { status: 401, body: {} });
  respond("POST", apiPaths.authReissue, reissue.handler);
  const target = { queryKey: key, exact: true };
  act(() => {
    void client.invalidateQueries(target);
  });
  await waitFor(() => expect(requestsFor("POST", apiPaths.authReissue)).toHaveLength(1));

  respond("GET", path, failNetwork);
  await act(async () => {
    await client.cancelQueries(target);
    expect(client.getQueryData(key)).toBeNull();
    await client.invalidateQueries({ ...target, refetchType: "active" });
    reissue.release();
  });
  await waitFor(() => expect(useSessionStore.getState().accessToken).toBe("renewed-token"));
  expect(client.getQueryState(key)?.error).toBeInstanceOf(NetworkError);
  expect(result.current.data).toBeUndefined();
  expect(result.current.isError).toBe(true);
});
