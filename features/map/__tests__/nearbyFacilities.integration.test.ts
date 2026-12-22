import { act, waitFor } from "@testing-library/react-native";
import { apiPaths as paths } from "@/api/paths";
import { queryKeys } from "@/api/query-keys";
import { useMapViewModel } from "@/features/map/useMapViewModel";
import { useSessionStore } from "@/stores/sessionStore";
import { respond } from "@/tests/test-utils/integration/http";
import { renderViewModel } from "@/tests/test-utils/integration/render";

jest.mock("@/features/map/resolveMapLocation", () => ({
  resolveMapLocation: jest
    .fn()
    .mockResolvedValueOnce({ currentCoordinate: { latitude: 37, longitude: 127 } })
    .mockResolvedValueOnce({ currentCoordinate: { latitude: 36, longitude: 128 } }),
}));
beforeEach(() => useSessionStore.getState().setAccessToken("token"));
it("위치를 다시 확인하면 새 좌표로 조회하고 이전 지역 캐시를 구분한다", async () => {
  const first = { facilities: [{ id: "1", name: "첫 약국" }] };
  const second = { facilities: [{ id: "2", name: "둘째 약국" }] };
  respond("GET", `${paths.mapFacilities}?latitude=37&longitude=127&category=all&keyword=`, {
    body: first,
  });
  respond("GET", `${paths.mapFacilities}?latitude=36&longitude=128&category=all&keyword=`, {
    body: second,
  });
  const { client, result } = renderViewModel(useMapViewModel);
  await waitFor(() => expect(result.current.facilities).toEqual(first.facilities));
  act(() => result.current.retryLocation());
  await waitFor(() => expect(result.current.facilities).toEqual(second.facilities));
  expect(client.getQueryData(queryKeys.map.nearbyFacilities(37, 127, "all", ""))).toEqual(first);
});
