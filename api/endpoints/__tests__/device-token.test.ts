import { api } from "@/api/client";
import { deleteDeviceToken, postDeviceToken } from "@/api/endpoints/device-token";
import { apiPaths } from "@/api/paths";

jest.mock("@/api/client", () => ({ api: { post: jest.fn(), delete: jest.fn() } }));
const post = api.post as jest.Mock;
const remove = api.delete as jest.Mock;
const body = { deviceType: "IOS", deviceToken: "test-device" } as const;
const options = { accessToken: "test-session", signal: new AbortController().signal };
const auth = {
  headers: { Authorization: "Bearer test-session" },
  signal: options.signal,
  context: { skipAuthRefresh: true },
};
it("기본 등록은 기기 정보만 보내고 등록 결과를 반환한다", async () => {
  const response = { deviceId: 1, message: "등록" };
  post.mockReturnValueOnce({ json: async () => response });
  await expect(postDeviceToken(body)).resolves.toEqual(response);
  expect(post).toHaveBeenCalledWith(apiPaths.usersDeviceToken, { json: body });
});
it("세션 지정 등록과 해제에 같은 인증 정보와 취소 신호를 전달한다", async () => {
  post.mockReturnValueOnce({ json: async () => ({ deviceId: 1, message: "등록" }) });
  remove.mockReturnValueOnce({ json: async () => ({}) });
  await postDeviceToken(body, options);
  await deleteDeviceToken(body.deviceToken, options);
  expect(post).toHaveBeenCalledWith(apiPaths.usersDeviceToken, { json: body, ...auth });
  expect(remove).toHaveBeenCalledWith(apiPaths.usersDeviceToken, {
    searchParams: { deviceToken: body.deviceToken },
    ...auth,
  });
});
it("등록과 해제 중 발생한 요청 오류를 그대로 전달한다", async () => {
  const error = new Error("요청 취소");
  const failed = { json: () => Promise.reject(error) };
  post.mockReturnValueOnce(failed);
  remove.mockReturnValueOnce(failed);
  await expect(postDeviceToken(body, options)).rejects.toBe(error);
  await expect(deleteDeviceToken(body.deviceToken, options)).rejects.toBe(error);
});
