import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiPaths } from "@/api/paths";
import { testSession as defaultSession } from "@/constants/e2e";
import { testSession } from "../e2e";
import { registerSaf26Mocks } from "../handlers";
import { createMockFetch } from "../mock-fetch";
import { MockRegistry } from "../registry";

jest.mock("expo-asset", () => ({ Asset: {} }));

function boot() {
  const registry = new MockRegistry();
  testSession.register(registry);
  registerSaf26Mocks(registry);
  const request = createMockFetch(registry);
  return (path: string, method = "GET", body?: unknown) =>
    request(`https://maestro.invalid${path}`, {
      method,
      body: JSON.stringify(body),
    });
}

beforeEach(async () => {
  await AsyncStorage.clear();
  testSession.start("member");
});

it("일반 번들에서는 테스트 세션을 제공하지 않는다", () => {
  expect(defaultSession).toBeNull();
});

it("정상 완료 요청만 재시작 후 유지하고 데이터 초기화 시 복원한다", async () => {
  const request = boot();
  const today = async () => (await boot()(apiPaths.medicationRecordsToday)).json();
  expect((await today()).summary.completedCount).toBe(0);
  expect(
    (await request(apiPaths.medicationRecords, "PATCH", { recordIds: [999], status: "SUCCESS" }))
      .status,
  ).toBe(400);
  expect((await today()).summary.completedCount).toBe(0);
  await request(apiPaths.medicationRecords, "PATCH", { recordIds: [501], status: "SUCCESS" });
  expect(await today()).toMatchObject({
    summary: { completedCount: 1 },
    schedules: [{ status: "SUCCESS" }],
  });
  await AsyncStorage.clear();
  expect((await today()).summary.completedCount).toBe(0);
});

it("신규 가입과 오류 시나리오를 분리한다", async () => {
  const request = boot();
  testSession.start("signup");
  expect(await (await request(apiPaths.usersMe)).json()).toMatchObject({
    isTutorialCompleted: false,
  });
  testSession.start("expired");
  expect((await request(apiPaths.medicationRecords, "PATCH")).status).toBe(401);
  expect((await request(apiPaths.authReissue, "POST")).status).toBe(401);
  testSession.start("failure");
  expect(testSession.cameraPermission.granted).toBe(false);
  expect((await request(apiPaths.prescriptionsExtract, "POST")).status).toBe(422);
});

it("가입 시 입력한 건강정보를 프로필 조회에 반영한다", async () => {
  const request = boot();
  testSession.start("signup");
  const health = { birthDate: "1995-01-01", height: 170, weight: 65 };
  const response = await request(apiPaths.usersMeTutorial, "POST", { ...health, gender: "MALE" });
  expect(response.status).toBe(201);
  expect(await (await request(apiPaths.usersMe)).json()).toMatchObject(health);
});

it("성분 분석은 첫 요청 실패 후 재시도 시 성공한다", async () => {
  const request = boot();
  testSession.start("analysis");
  expect((await request(apiPaths.prescriptionsExtract, "POST")).status).toBe(200);
  expect((await request(apiPaths.prescriptionsAnalysis, "POST")).status).toBe(422);
  expect((await request(apiPaths.prescriptionsAnalysis, "POST")).status).toBe(200);
});
