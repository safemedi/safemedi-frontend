interface Reply {
  status?: number;
  delayMs?: number;
  body: unknown;
}

type Handler = Reply | (() => Reply | Promise<Reply>);

// 낙관적 변경과 재조회 결과를 응답 시간에 의존하지 않고 따로 검증한다.
export function deferredReply(reply: Reply) {
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { handler: () => ready.then(() => reply), release };
}

export const baseUrl = "https://integration.invalid";
const handlers = new Map<string, Handler>();
const unexpected: string[] = [];
export const requests: Request[] = [];
const pending = new Set<() => void>();

export function respond(method: string, path: string, reply: Handler) {
  handlers.set(`${method} ${baseUrl}${path}`, reply);
}

export function requestsFor(method: string, path: string) {
  return requests.filter((request) => request.method === method && request.url === baseUrl + path);
}

async function waitForReply(handler: Handler, signal: AbortSignal): Promise<Reply> {
  let cancel!: () => void;
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const aborted = new Promise<never>((_, reject) => {
    cancel = () => {
      cancelled = true;
      if (timer !== undefined) clearTimeout(timer);
      reject(new DOMException("취소", "AbortError"));
    };
  });
  pending.add(cancel);
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const reply =
      typeof handler === "function" ? await Promise.race([handler(), aborted]) : handler;
    if (cancelled) throw new DOMException("취소", "AbortError");
    if (reply.delayMs) {
      const delay = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, reply.delayMs);
      });
      await Promise.race([delay, aborted]);
      if (cancelled) throw new DOMException("취소", "AbortError");
    }
    return reply;
  } finally {
    signal.removeEventListener("abort", cancel);
    pending.delete(cancel);
  }
}

export const testFetch: typeof fetch = async (input, init) => {
  const request = input instanceof Request && !init ? input : new Request(input, init);
  const { signal } = request;
  if (signal.aborted) throw new DOMException("취소", "AbortError");
  requests.push(request);
  const key = `${request.method} ${request.url}`;
  const handler = handlers.get(key);
  if (!handler) {
    unexpected.push(key);
    throw new Error(`등록되지 않은 요청 ${key}`);
  }
  const reply = await waitForReply(handler, signal);
  const status = reply.status ?? 200;
  const body = [204, 205, 304].includes(status) ? null : JSON.stringify(reply.body);
  return new Response(body, {
    status,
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
