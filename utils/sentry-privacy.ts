import type { init } from "@sentry/react-native";
import { safePath, sanitizeUrlForLog } from "@/api/safe-path";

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
      debug_meta: event.debug_meta,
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
              filename: frame.filename?.split(/[?#]/)[0],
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
    delete span.description;
    delete span.links;
    delete span.measurements;
    return span;
  },
  beforeSendTransaction(event, hint) {
    if (hint) delete hint.attachments;
    const trace = event.contexts?.trace;
    return {
      type: event.type,
      event_id: event.event_id,
      timestamp: event.timestamp,
      start_timestamp: event.start_timestamp,
      release: event.release,
      dist: event.dist,
      environment: event.environment,
      transaction: "app",
      contexts: trace
        ? {
            trace: {
              trace_id: trace.trace_id,
              span_id: trace.span_id,
              parent_span_id: trace.parent_span_id,
              op: trace.op,
              status: trace.status,
            },
          }
        : undefined,
      spans: event.spans?.map((span) => ({
        data: {},
        trace_id: span.trace_id,
        span_id: span.span_id,
        parent_span_id: span.parent_span_id,
        start_timestamp: span.start_timestamp,
        timestamp: span.timestamp,
        op: span.op,
        status: span.status,
      })),
    };
  },
} satisfies Options;
