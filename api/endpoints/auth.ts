import { api } from "@/api/client";
import { apiPaths } from "@/api/paths";
import type {
  LogoutBody,
  LogoutResponse,
  ReissueTokenResponse,
  SocialConnectionCredentialsPair,
  SocialConnectionResponse,
  SocialConnectionsResponse,
  SocialLoginCredentials,
  SocialLoginResponse,
} from "@/api/types/auth";

export async function postSocialLogin({
  provider,
  ...body
}: SocialLoginCredentials): Promise<SocialLoginResponse> {
  return api
    .post(apiPaths.authLogin(provider), {
      json: body,
      // Apple 승인 코드는 한 번만 사용할 수 있으므로 실패하면 새 인증이 필요하다.
      ...(provider === "apple" ? { retry: 0, context: { skipAuthRefresh: true } } : {}),
    })
    .json<SocialLoginResponse>();
}

export function fetchSocialConnections(
  requiredSessionVersion: number,
  signal?: AbortSignal,
): Promise<SocialConnectionsResponse> {
  return api
    .get(apiPaths.authConnections, { signal, context: { requiredSessionVersion } })
    .json<SocialConnectionsResponse>();
}

export function postSocialConnection(
  { existingAccount, targetAccount }: SocialConnectionCredentialsPair,
  requiredSessionVersion: number,
): Promise<SocialConnectionResponse> {
  const { provider: existingProvider, ...existingBody } = existingAccount;
  const { provider: targetProvider, ...targetBody } = targetAccount;
  // 제공자 인증 실패도 401이며, Apple 승인 코드는 한 번만 사용할 수 있다.
  return api
    .post(apiPaths.authConnection(targetProvider), {
      json: { existingProvider, existingAccount: existingBody, targetAccount: targetBody },
      retry: 0,
      context: { requiredSessionVersion, skipAuthRefresh: true },
    })
    .json<SocialConnectionResponse>();
}

export async function postLogout(body: LogoutBody): Promise<LogoutResponse> {
  return api.post(apiPaths.authLogout, { json: body }).json<LogoutResponse>();
}

export async function postReissueToken(refreshToken: string): Promise<ReissueTokenResponse> {
  return api
    .post(apiPaths.authReissue, {
      json: { refreshToken },
    })
    .json<ReissueTokenResponse>();
}
