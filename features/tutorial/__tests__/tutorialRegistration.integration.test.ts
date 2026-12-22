import { act } from "@testing-library/react-native";
import { apiPaths as paths } from "@/api/paths";
import { useCompleteTutorialMutation } from "@/api/queries/user";
import { queryKeys } from "@/api/query-keys";
import { useSessionStore } from "@/stores/sessionStore";
import { requests, respond } from "@/tests/test-utils/integration/http";
import { renderViewModel } from "@/tests/test-utils/integration/render";

beforeEach(() => useSessionStore.getState().setAccessToken("token"));

it("튜토리얼 제출 성공 시 세션과 프로필에 완료를 기록한다", async () => {
  const { client, result } = renderViewModel(useCompleteTutorialMutation);
  client.setQueryData(queryKeys.user.me, { isTutorialCompleted: false });
  const body = { birthDate: "1990-01-01", gender: "MALE", isPregnant: false } as const;
  respond("POST", paths.usersMeTutorial, { body: { message: "완료", isTutorialCompleted: true } });
  await act(async () => {
    await result.current.mutateAsync(body);
  });
  expect(await requests[0].json()).toEqual(body);
  expect(useSessionStore.getState().isTutorialCompleted).toBe(true);
  expect(client.getQueryData(queryKeys.user.me)).toMatchObject({ isTutorialCompleted: true });
});
