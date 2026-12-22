import { baseUrl, deferredReply, resetHttp, respond } from "./http";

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

it("보류한 응답을 해제하기 전에 요청을 취소하면 즉시 거절한다", async () => {
  jest.useFakeTimers();
  const reply = deferredReply({ body: {}, delayMs: 1000 });
  respond("GET", path, reply.handler);
  const controller = new AbortController();
  const response = fetch(url, { signal: controller.signal });
  controller.abort();
  await expect(response).rejects.toMatchObject({ name: "AbortError" });
  reply.release();
  await Promise.resolve();
  expect(jest.getTimerCount()).toBe(0);
});

it("HTTP 초기화 시 해제되지 않은 모든 응답 대기를 취소한다", async () => {
  respond("GET", path, deferredReply({ body: {} }).handler);
  const responses = [fetch(url), fetch(url)];
  resetHttp();
  await Promise.all(
    responses.map((response) => expect(response).rejects.toMatchObject({ name: "AbortError" })),
  );
});
