import { sanitizeUrlForLog } from "@/api/safe-path";
import { sentryPrivacy } from "@/utils/sentry-privacy";

const secret = "가상약-secret";
const trace = { trace_id: "a".repeat(32), span_id: "b".repeat(16), op: "http.client" };

it.each([
  "https://test.invalid/secret",
  "https://test.invalid/api/v1/drugs/search?q=secret",
  "https://secret.invalid/api/v1/prescriptions/secret",
  "invalid-secret",
])("동적 경로와 검색어를 제거한다 %s", (url) => {
  expect(sanitizeUrlForLog(url)).not.toContain("secret");
});

it("예외의 개인정보와 첨부파일을 제거하고 진단 위치와 상태를 유지한다", () => {
  const hint = { attachments: [{ filename: "scan.jpg", data: secret }] };
  const result = sentryPrivacy.beforeSend(
    {
      type: undefined,
      message: secret,
      user: { username: secret },
      tags: { http_status: "503", name: secret },
      extra: { body: secret },
      request: { url: secret },
      contexts: { custom: { name: secret } },
      fingerprint: [secret],
      breadcrumbs: [
        { category: "touch", data: { label: secret } },
        { category: "xhr", data: { url: "/api/v1/users/me" } },
      ],
      exception: {
        values: [
          {
            type: "TypeError",
            value: secret,
            stacktrace: {
              frames: [{ lineno: 42, filename: `app.js?q=${secret}`, vars: { name: secret } }],
            },
          },
        ],
      },
    },
    hint,
  );
  expect(JSON.stringify([result, hint])).not.toContain(secret);
  expect(result.tags).toEqual({ http_status: "503" });
  expect(result.breadcrumbs).toHaveLength(1);
  expect(result.exception.values?.[0].stacktrace?.frames?.[0].lineno).toBe(42);
  expect(hint.attachments).toBeUndefined();
});

it("성능 스팬과 트랜잭션에서 요청 정보와 화면 매개변수를 제거한다", () => {
  const span = { ...trace, start_timestamp: 1, description: secret, data: { url: secret } };
  const result = sentryPrivacy.beforeSendTransaction(
    {
      type: "transaction",
      transaction: secret,
      spans: [span],
      contexts: { trace: { ...trace, data: { url: secret } } },
      user: { id: secret },
    },
    {},
  );
  expect(JSON.stringify(result)).not.toContain(secret);
  expect(result.spans?.[0].trace_id).toBe(trace.trace_id);
  expect(JSON.stringify(sentryPrivacy.beforeSendSpan(span))).not.toContain(secret);
});

it("5xx 그룹 키는 재정제한 경로와 검증된 상태로 구성한다", () => {
  const result = sentryPrivacy.beforeSend(
    {
      type: undefined,
      tags: { http_status: "502" },
      fingerprint: ["api-5xx", "GET", "/api/v1/family-invitations/secret/accept", secret],
    },
    {},
  );
  expect(result.fingerprint).toEqual([
    "api-5xx",
    "GET",
    "/api/v1/family-invitations/[redacted]/accept",
    "502",
  ]);
});

it("프레임과 디버그 이미지에서 같은 번들 이름과 디버그 ID만 유지한다", () => {
  const debug_id = "12345678-1234-1234-1234-123456789abc";
  const filename = `https://test.invalid/${secret}/index.android.bundle?q=${secret}`;
  const event = sentryPrivacy.beforeSend(
    {
      type: undefined,
      debug_meta: {
        images: [
          { type: "sourcemap", code_file: filename, debug_id },
          { type: "sourcemap", code_file: "app.js", debug_id: secret },
        ],
      },
      exception: { values: [{ stacktrace: { frames: [{ filename }] } }] },
    },
    {},
  );
  expect(event.debug_meta?.images).toEqual([
    { type: "sourcemap", code_file: "app:///index.android.bundle", debug_id },
  ]);
  expect(event.exception.values?.[0].stacktrace?.frames?.[0].filename).toBe(
    "app:///index.android.bundle",
  );
  expect(JSON.stringify(event)).not.toContain(secret);
});

it("오류와 성능 기록을 연결하는 유효한 ID만 유지한다", () => {
  const ids = { trace_id: trace.trace_id, span_id: trace.span_id, parent_span_id: "c".repeat(16) };
  const error = (input: typeof ids) =>
    sentryPrivacy.beforeSend(
      { type: undefined, contexts: { trace: { ...input, data: { name: secret } } } },
      {},
    ).contexts.trace;
  expect(error(ids)).toStrictEqual(ids);
  expect(error({ ...ids, parent_span_id: secret })?.parent_span_id).toBeUndefined();
  expect(error({ ...ids, span_id: "0".repeat(16) })).toBeUndefined();
  expect(error({ ...ids, trace_id: secret })).toBeUndefined();
});

it.each([
  [`/(tabs)/dashboard?name=${secret}`, "dashboard"],
  ["(tabs)/manage", "medication-management"],
  ["(detail)/family/manage", "family-management"],
  ["invite/[token]", "invite"],
  [`/(detail)/invite/[token]?token=${secret}`, "invite"],
  [`/invite/${secret}`, "app"],
  [secret, "app"],
])("루트 스팬과 트랜잭션 이름을 허용 목록으로 제한한다 %s", (route, expected) => {
  const root = sentryPrivacy.beforeSendSpan({
    ...trace,
    start_timestamp: 1,
    is_segment: true,
    description: route,
    data: {},
  });
  expect(root.description).toBe(expected);
  const result = sentryPrivacy.beforeSendTransaction(
    { type: "transaction", transaction: root.description, contexts: { trace } },
    {},
  );
  expect(result.transaction).toBe(expected);
  expect(result.contexts?.trace.trace_id).toBe(trace.trace_id);
});

it("iOS 번들 경로에서 사용자 폴더와 fragment를 제외한다", () => {
  const event = sentryPrivacy.beforeSend(
    {
      type: undefined,
      exception: {
        values: [
          { stacktrace: { frames: [{ abs_path: `file:///${secret}/main.jsbundle#${secret}` }] } },
        ],
      },
    },
    {},
  );
  expect(event.exception.values?.[0].stacktrace?.frames?.[0].filename).toBe("app:///main.jsbundle");
  expect(JSON.stringify(event)).not.toContain(secret);
});

it.each([
  "FakeDrug-secret.js",
  "patient-name.bundle",
  "private.jsbundle",
  "secret.hbc",
  "main.jsbundle.js",
])("등록되지 않은 파일명 %s을 스택과 디버그 이미지 모두에서 제거한다", (file) => {
  const path = `https://test.invalid/document/${file}?token=private`;
  const result = sentryPrivacy.beforeSend(
    {
      type: undefined,
      debug_meta: {
        images: [
          { type: "sourcemap", code_file: path, debug_id: "12345678-1234-1234-1234-123456789abc" },
        ],
      },
      exception: {
        values: [
          {
            stacktrace: {
              frames: [
                { filename: path, lineno: 42 },
                { abs_path: path, lineno: 43 },
              ],
            },
          },
        ],
      },
    },
    {},
  );
  expect(result.debug_meta).toBeUndefined();
  const frames = result.exception.values?.[0].stacktrace?.frames;
  expect(frames?.map((frame) => frame.lineno)).toEqual([42, 43]);
  expect(JSON.stringify(result)).not.toContain(file);
});

it("앱 시작과 프레임 지표는 숫자만 유지하고 임의 이름과 단위를 제거한다", () => {
  const result = sentryPrivacy.beforeSendTransaction(
    {
      type: "transaction",
      measurements: {
        app_start_cold: { value: 340, unit: secret },
        frames_total: { value: 12, unit: "none" },
        frames_frozen: { value: Number.NaN, unit: "none" },
        [secret]: { value: 4, unit: "none" },
      },
    },
    {},
  );
  expect(result.measurements).toEqual({
    app_start_cold: { value: 340, unit: "millisecond" },
    frames_total: { value: 12, unit: "none" },
  });
});

it("루트 스팬을 거쳐 트랜잭션으로 복원할 때 허용된 지표만 남긴다", () => {
  const span = {
    ...trace,
    start_timestamp: 1,
    data: {},
    measurements: {
      app_start_cold: { value: 340, unit: secret },
      frames_total: { value: 12, unit: "none" },
      [secret]: { value: 4, unit: secret },
    },
  };
  const root = sentryPrivacy.beforeSendSpan({ ...span, is_segment: true });
  const result = sentryPrivacy.beforeSendTransaction(
    { type: "transaction", measurements: root.measurements },
    {},
  );
  expect(root.measurements).toEqual({
    app_start_cold: { value: 340, unit: "millisecond" },
    frames_total: { value: 12, unit: "none" },
  });
  expect(result.measurements).toEqual(root.measurements);
  expect(sentryPrivacy.beforeSendSpan({ ...span, is_segment: false }).measurements).toBeUndefined();
});
