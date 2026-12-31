import type { MockRegistry } from "@/api/mock/registry";
import { apiPaths } from "@/api/paths";
import type { SocialConnectionProvider } from "@/api/types/auth";

const providers = ["kakao", "google", "apple"] as const;

function isProvider(value: unknown): value is SocialConnectionProvider {
  return providers.some((provider) => provider === value);
}

function hasCredentials(provider: SocialConnectionProvider, value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const body = value as Record<string, unknown>;
  const keys =
    provider === "apple"
      ? ["authorizationCode", "nonce"]
      : [provider === "google" ? "idToken" : "accessToken"];
  return keys.every((key) => typeof body[key] === "string" && body[key].length > 0);
}

export function registerSocialConnectionMocks(registry: MockRegistry): void {
  // 로컬/E2E의 기본 사용자 계정은 카카오로 로그인한다.
  const connected = new Set<SocialConnectionProvider>(["kakao"]);
  registry.register("GET", apiPaths.authConnections, () => ({ providers: [...connected] }));
  for (const provider of providers) {
    registry.register("POST", apiPaths.authConnection(provider), ({ jsonBody }) => {
      const body = jsonBody as Record<string, unknown> | undefined;
      if (
        !isProvider(body?.existingProvider) ||
        !hasCredentials(body.existingProvider, body.existingAccount) ||
        !hasCredentials(provider, body.targetAccount)
      ) {
        return Response.json(
          { code: "VAL_001", message: "기존 계정 및 추가 계정 인증 정보가 필요합니다." },
          { status: 400 },
        );
      }
      if (!connected.has(body.existingProvider)) {
        return Response.json(
          { code: "AUTH_009", message: "현재 사용자에게 연결된 소셜 계정으로 다시 인증해 주세요." },
          { status: 403 },
        );
      }
      connected.add(provider);
      return { provider };
    });
  }
}
