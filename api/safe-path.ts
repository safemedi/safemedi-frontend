import { apiPaths } from "@/api/paths";

const staticPaths = new Set<string>([
  ...Object.values(apiPaths).filter((path) => typeof path === "string"),
  apiPaths.authLogin("kakao"),
  apiPaths.authLogin("google"),
  apiPaths.authLogin("apple"),
]);

// 호스트, 검색어, 토큰은 버리고 등록된 라우트의 형태만 보존한다.
export function safePath(path: string): string {
  if (staticPaths.has(path)) return path;
  const match =
    /^\/api\/v1\/(family-invitations|families|prescriptions|notifications)\/[^/]+(\/accept|\/medical-summary|\/read)?$/.exec(
      path,
    );
  return match ? `/api/v1/${match[1]}/[redacted]${match[2] ?? ""}` : "[redacted]";
}

export function sanitizeUrlForLog(raw: string): string {
  try {
    return safePath(new URL(raw).pathname);
  } catch {
    return "[invalid-url]";
  }
}
