import { act, waitFor } from "@testing-library/react-native";
import { apiPaths as paths } from "@/api/paths";
import { useFamilies, useUpdateFamilyRelation } from "@/api/queries/family";
import { queryKeys } from "@/api/query-keys";
import { useSessionStore } from "@/stores/sessionStore";
import { requests, respond } from "@/tests/test-utils/integration/http";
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
  respond("GET", paths.families, { body: { families: [updated] } });
  await act(async () => {
    await result.current.update.mutateAsync({ familyId: 3, body });
  });
  await waitFor(() => expect(result.current.list.data).toEqual([updated]));
  expect(await requests[1].json()).toEqual(body);
  expect(requests[2].url.endsWith(paths.families)).toBe(true);
  expect(client.getQueryData(queryKeys.family.list)).toEqual([updated]);
});
