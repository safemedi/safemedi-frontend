import { api } from "@/api/client";
import { apiPaths } from "@/api/paths";
import type {
  LogoutBody,
  LogoutResponse,
  ReissueTokenResponse,
  SocialLoginCredentials,
  SocialLoginResponse,
} from "@/api/types/auth";

export async function postSocialLogin(
  provider: SocialLoginCredentials["provider"],
  token: string,
): Promise<SocialLoginResponse> {
  return api
    .post(apiPaths.authLogin(provider), {
      json: provider === "google" ? { idToken: token } : { accessToken: token },
    })
    .json<SocialLoginResponse>();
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
