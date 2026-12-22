import { act, waitFor } from "@testing-library/react-native";
import { apiPaths as paths } from "@/api/paths";
import { useFamilies, useUpdateFamilyRelation } from "@/api/queries/family";
import { queryKeys } from "@/api/query-keys";
import { useSessionStore } from "@/stores/sessionStore";
import { requestsFor, respond } from "@/tests/test-utils/integration/http";
import { renderViewModel } from "@/tests/test-utils/integration/render";

beforeEach(() => useSessionStore.getState().setAccessToken("token"));
it("가족 관계 수정 후 재조회한 가족 목록을 표시한다", async () => {
  const original = { familyId: 3, name: "가족", relation: "기타", isPregnant: false };
  respond("GET", paths.families, { body: { families: [original] } });
  const { client, result } = renderViewModel(() => ({
    list: useFamilies(),
    update: useUpdateFamilyRelation(),
  }));
  await waitFor(() => expect(result.current.list.data).toEqual([original]));
  const body = { relation: "부모" };
  const updated = { ...original, ...body };
  respond("PATCH", paths.family(3), { body: updated });
  const refetched = { ...updated, name: "김민지" };
  respond("GET", paths.families, { body: { families: [refetched] } });
  await act(async () => {
    await result.current.update.mutateAsync({ familyId: 3, body });
  });
  await waitFor(() => {
    expect(result.current.list.data).toEqual([refetched]);
    expect(client.getQueryData(queryKeys.family.list)).toEqual([refetched]);
  });
  const updates = requestsFor("PATCH", paths.family(3));
  expect(updates).toHaveLength(1);
  expect(await updates[0].json()).toEqual(body);
  expect(requestsFor("GET", paths.families)).toHaveLength(2);
});
