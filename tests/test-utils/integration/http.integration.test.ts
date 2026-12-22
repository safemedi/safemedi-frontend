import { baseUrl, respond } from "./http";

const path = "/test";
const url = baseUrl + path;

it("이미 취소된 요청은 즉시 AbortError로 거절한다", async () => {
  respond("GET", path, { body: {} });
  const controller = new AbortController();
  controller.abort();
  await expect(fetch(url, { signal: controller.signal })).rejects.toMatchObject({
    name: "AbortError",
  });
});

it("지연 응답을 기다리다 취소하면 타이머를 해제하고 AbortError로 거절한다", async () => {
  jest.useFakeTimers();
  respond("GET", path, { body: {}, delayMs: 1000 });
  const controller = new AbortController();
  const response = fetch(new Request(url, { signal: controller.signal }));
  controller.abort();
  const remaining = jest.getTimerCount();
  jest.advanceTimersByTime(1000);
  await expect(response).rejects.toMatchObject({ name: "AbortError" });
  expect(remaining).toBe(0);
});

it.each([204, 205, 304])("%i 응답은 등록된 본문을 무시한다", async (status) => {
  respond("GET", path, { status, body: { ignored: true } });
  const response = await fetch(url);
  expect(response.status).toBe(status);
  expect(response.body).toBeNull();
  expect(await response.text()).toBe("");
});
