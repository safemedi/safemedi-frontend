interface Reply {
  status?: number;
  delayMs?: number;
  body: unknown;
}

export const baseUrl = "https://integration.invalid";
const handlers = new Map<string, Reply>();
const unexpected: string[] = [];
export const requests: Request[] = [];
const pending = new Set<() => void>();

export function respond(method: string, path: string, reply: Reply) {
  handlers.set(`${method} ${baseUrl}${path}`, reply);
}

export const testFetch: typeof fetch = async (input, init) => {
  const request = input instanceof Request && !init ? input : new Request(input, init);
  requests.push(request);
  const key = `${request.method} ${request.url}`;
  const reply = handlers.get(key);
  if (!reply) {
    unexpected.push(key);
    throw new Error(`등록되지 않은 요청 ${key}`);
  }
  if (reply.delayMs) {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(cancel);
        resolve();
      }, reply.delayMs);
      function cancel() {
        clearTimeout(timer);
        reject(new DOMException("취소", "AbortError"));
      }
      pending.add(cancel);
    });
  }
  return new Response(reply.status === 204 ? null : JSON.stringify(reply.body), {
    status: reply.status ?? 200,
    headers: { "Content-Type": "application/json" },
  });
};

export function resetHttp() {
  for (const cancel of pending) cancel();
  pending.clear();
  handlers.clear();
  requests.length = 0;
  expect(unexpected.splice(0)).toEqual([]);
}
