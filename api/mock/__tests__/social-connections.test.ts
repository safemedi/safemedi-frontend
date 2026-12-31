import { registerSaf26Mocks } from "@/api/mock/handlers";
import { createMockFetch } from "@/api/mock/mock-fetch";
import { MockRegistry } from "@/api/mock/registry";
import { apiPaths } from "@/api/paths";

function makeFetch() {
  const registry = new MockRegistry();
  registerSaf26Mocks(registry);
  return createMockFetch(registry);
}

function connect(fetchMock: typeof fetch, body: unknown) {
  return fetchMock(`https://mock.invalid${apiPaths.authConnection("google")}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("소셜 계정 연동 mock", () => {
  it("기존 계정 재인증을 요구하고 정상 연동 결과를 목록에 반영한다", async () => {
    const fetchMock = makeFetch();
    const url = `https://mock.invalid${apiPaths.authConnections}`;
    expect(await (await fetchMock(url)).json()).toEqual({ providers: ["kakao"] });
    expect((await connect(fetchMock, { idToken: "target" })).status).toBe(400);
    const result = await connect(fetchMock, {
      existingProvider: "kakao",
      existingAccount: { accessToken: "existing" },
      targetAccount: { idToken: "target" },
    });
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ provider: "google" });
    expect(await (await fetchMock(url)).json()).toEqual({ providers: ["kakao", "google"] });
  });

  it("연동되지 않은 기존 공급자로 재인증하면 거부한다", async () => {
    const fetchMock = makeFetch();
    const result = await connect(fetchMock, {
      existingProvider: "apple",
      existingAccount: { authorizationCode: "code", nonce: "nonce" },
      targetAccount: { idToken: "target" },
    });
    expect(result.status).toBe(403);
  });
});
