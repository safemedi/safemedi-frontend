import type { init } from "@sentry/react-native";

type ErrorPayload = Parameters<NonNullable<Parameters<typeof init>[0]["beforeSend"]>>[0];

const routes = new Map([
  ["dashboard", "dashboard"],
  ["manage", "medication-management"],
  ["map", "map"],
  ["profile", "profile"],
  ["scan", "prescription-scan"],
  ["scan/scan", "prescription-scan"],
  ["scan/scan-result", "scan-result"],
  ["scan/ingredient-analysis", "ingredient-analysis"],
  ["dashboard/medication-history", "medication-history"],
  ["family/manage", "family-management"],
  ["family/health-info", "family-health-info"],
  ["family/today-medications", "family-medications"],
  ["notifications/index", "notifications"],
  ["profile/edit", "profile-edit"],
  ["profile/health-info", "profile-health-info"],
  ["login", "login"],
  ["tutorial", "tutorial"],
]);

// 루트 스팬과 트랜잭션에서 두 번 호출해도 동일한 이름을 반환한다.
const names = new Set(routes.values());
export function screenName(value?: string) {
  if (!value) return "app";
  const path = value.split(/[?#]/)[0].replace(/^\/?(?:\((?:tabs|detail|auth)\)\/)?/, "");
  return routes.get(path) ?? (names.has(path) ? path : "app");
}

export function traceIds(trace?: { trace_id: string; span_id: string; parent_span_id?: string }) {
  if (
    !trace ||
    typeof trace.trace_id !== "string" ||
    !/^[a-f\d]{32}$/i.test(trace.trace_id) ||
    /^0+$/.test(trace.trace_id) ||
    !validSpanId(trace.span_id)
  )
    return undefined;
  return {
    trace_id: trace.trace_id,
    span_id: trace.span_id,
    parent_span_id: validSpanId(trace.parent_span_id) ? trace.parent_span_id : undefined,
  };
}

function validSpanId(id?: string) {
  return typeof id === "string" && /^[a-f\d]{16}$/i.test(id) && !/^0+$/.test(id);
}

// 스택과 디버그 이미지의 번들 이름이 일치해야 소스맵을 찾을 수 있다.
export function bundleFile(path?: string) {
  const file = path?.split(/[?#]/)[0].split(/[\\/]/).pop();
  if (file === "index.android.bundle" || file === "main.jsbundle") return `app:///${file}`;
  return file && /^[\w.-]+\.(?:js|bundle|jsbundle|hbc)$/.test(file) ? file : undefined;
}

export function debugMeta(meta: ErrorPayload["debug_meta"]) {
  const images = meta?.images?.flatMap((image) => {
    const file = bundleFile(image.code_file);
    if (
      typeof image.debug_id !== "string" ||
      image.type !== "sourcemap" ||
      !file ||
      !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(image.debug_id)
    )
      return [];
    return [{ type: image.type, code_file: file, debug_id: image.debug_id }];
  });
  return images?.length ? { images } : undefined;
}
