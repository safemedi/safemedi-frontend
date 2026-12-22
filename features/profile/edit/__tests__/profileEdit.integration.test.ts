import { act, waitFor } from "@testing-library/react-native";
import { apiPaths as paths } from "@/api/paths";
import { queryKeys } from "@/api/query-keys";
import { useProfileEditViewModel } from "@/features/profile/edit/useProfileEditViewModel";
import { useSessionStore } from "@/stores/sessionStore";
import { useUserStore } from "@/stores/userStore";
import { createFixtures } from "@/tests/test-utils/integration/fixtures";
import { requests, respond } from "@/tests/test-utils/integration/http";
import { renderViewModel } from "@/tests/test-utils/integration/render";

beforeEach(() => useSessionStore.getState().setAccessToken("token"));

it("질병·알레르기 검색 결과를 선택하고 저장하면 프로필과 사용자 Store에 반영한다", async () => {
  useUserStore.getState().setUser(createFixtures().user);
  const allergy = { type: "INGREDIENT", value: "TEST", name: "가상성분" };
  const disease = { code: "X01", name: "가상질환" };
  const page = { page: 0, size: 10, isLast: true };
  respond("GET", `${paths.drugAllergiesSearch}?keyword=drug&page=0&size=10`, {
    body: {
      ...page,
      content: [
        { allergyType: allergy.type, allergyValue: allergy.value, allergyName: allergy.name },
      ],
    },
  });
  respond("GET", `${paths.diseasesSearch}?keyword=test&page=0&size=10`, {
    body: { ...page, content: [{ diseaseCode: disease.code, diseaseName: disease.name }] },
  });
  const profile = {
    nickname: "사용자",
    diseases: [disease],
    allergies: [{ code: allergy.value, name: allergy.name }],
  };
  respond("PATCH", paths.usersMe, { body: profile });
  const { result, client } = renderViewModel(useProfileEditViewModel);
  act(() => {
    result.current.handleAllergyInputChange("drug");
    result.current.handleChronicInputChange("test");
  });
  await waitFor(() => {
    expect(result.current.allergySearchResults).toHaveLength(1);
    expect(result.current.chronicSearchResults).toHaveLength(1);
  });
  act(() => {
    result.current.handleSelectAllergySearchResult(result.current.allergySearchResults[0]);
    result.current.handleSelectChronicSearchResult(result.current.chronicSearchResults[0]);
  });
  await act(() => result.current.handleSubmit());
  await waitFor(() =>
    expect(useUserStore.getState().user).toMatchObject({
      allergies: [allergy.name],
      chronicConditions: [disease.name],
    }),
  );
  expect(await requests.find((r) => r.method === "PATCH")?.json()).toMatchObject({
    diseaseCodes: [disease.code],
    allergies: [allergy],
  });
  expect(client.getQueryData(queryKeys.user.me)).toMatchObject({
    diseases: [disease],
    allergies: profile.allergies,
  });
});
