import type { init } from "@sentry/react-native";
import { safePath, sanitizeUrlForLog } from "@/api/safe-path";
import { bundleFile, debugMeta, screenName, traceIds } from "@/utils/sentry-fields";

type Options = Parameters<typeof init>[0];

function beforeBreadcrumb(crumb: Parameters<NonNullable<Options["beforeBreadcrumb"]>>[0]) {
  if (crumb.category !== "xhr" && crumb.category !== "fetch") return null;
  const url = crumb.data?.url;
  if (typeof url !== "string") return null;
  const status = crumb.data?.status_code;
  return {
    category: crumb.category,
    timestamp: crumb.timestamp,
    data: {
      url: url.startsWith("/") ? safePath(url) : sanitizeUrlForLog(url),
      status_code: typeof status === "number" ? status : undefined,
    },
  };
}
// SDK가 자동으로 추가한 필드도 전송 직전에 다시 검사한다.
export const sentryPrivacy = {
  // 네이티브 SDK는 JS 필터를 우회한다. 재활성화 조건은 SENTRY-PRIVACY.md 참고.
  enableNative: false,
  enableNativeNagger: false,
  sendDefaultPii: false,
  attachScreenshot: false,
  attachViewHierarchy: false,
  beforeBreadcrumb,
  beforeSend(event, hint) {
    if (hint) delete hint.attachments;
    const status = String(event.tags?.http_status ?? "");
    const [kind, method, path] = event.fingerprint ?? [];
    const tags = /^5\d\d$/.test(status) ? { http_status: status } : undefined;
    return {
      type: event.type,
      event_id: event.event_id,
      timestamp: event.timestamp,
      platform: event.platform,
      environment: event.environment,
      release: event.release,
      dist: event.dist,
      debug_meta: debugMeta(event.debug_meta),
      contexts: { trace: traceIds(event.contexts?.trace) },
      level: event.level,
      tags,
      fingerprint:
        tags &&
        kind === "api-5xx" &&
        /^(GET|POST|PATCH|PUT|DELETE|HEAD|OPTIONS)$/.test(method) &&
        typeof path === "string"
          ? ["api-5xx", method, safePath(path), status]
          : undefined,
      message: event.message ? "[redacted]" : undefined,
      breadcrumbs: event.breadcrumbs?.flatMap((b) => beforeBreadcrumb(b) ?? []),
      exception: {
        values: event.exception?.values?.map((ex) => ({
          type: ex.type && /^[\w.]+Error$|^[\w.]+Exception$/.test(ex.type) ? ex.type : "Error",
          value: tags ? `HTTP ${status}` : "[redacted]",
          mechanism: ex.mechanism && { type: "generic", handled: ex.mechanism.handled },
          stacktrace: ex.stacktrace && {
            frames: ex.stacktrace.frames?.map((frame) => ({
              filename: bundleFile(frame.filename ?? frame.abs_path),
              function: frame.function,
              lineno: frame.lineno,
              colno: frame.colno,
              in_app: frame.in_app,
            })),
          },
        })),
      },
    };
  },
  beforeSendSpan(span) {
    span.data = {};
    if (span.is_segment) span.description = screenName(span.description);
    else delete span.description;
    delete span.links;
    delete span.measurements;
    return span;
  },
  beforeSendTransaction(event, hint) {
    if (hint) delete hint.attachments;
    const trace = traceIds(event.contexts?.trace);
    return {
      type: event.type,
      event_id: event.event_id,
      timestamp: event.timestamp,
      start_timestamp: event.start_timestamp,
      release: event.release,
      dist: event.dist,
      environment: event.environment,
      transaction: screenName(event.transaction),
      contexts: trace
        ? {
            trace: {
              ...trace,
              op: event.contexts?.trace?.op,
              status: event.contexts?.trace?.status,
            },
          }
        : undefined,
      spans: event.spans?.flatMap((span) => {
        const ids = traceIds(span);
        return ids
          ? [
              {
                ...ids,
                data: {},
                start_timestamp: span.start_timestamp,
                timestamp: span.timestamp,
                op: span.op,
                status: span.status,
              },
            ]
          : [];
      }),
    };
  },
} satisfies Options;
