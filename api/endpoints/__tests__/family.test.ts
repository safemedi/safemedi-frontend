import { api } from "@/api/client";
import {
  acceptFamilyInvitation,
  deleteFamily,
  fetchFamilyMedicalSummary,
  updateFamilyRelation,
} from "@/api/endpoints/family";
import { apiPaths } from "@/api/paths";

jest.mock("@/api/client", () => ({
  api: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}));
it("가족 관계 수정은 대상 ID와 관계명을 전달한다", async () => {
  const body = { relation: "부모" };
  const response = { familyId: 7, ...body };
  (api.patch as jest.Mock).mockReturnValueOnce({ json: async () => response });
  await expect(updateFamilyRelation(7, body)).resolves.toEqual(response);
  expect(api.patch).toHaveBeenCalledWith(apiPaths.family(7), { json: body });
});
it("가족 삭제는 빈 응답을 허용한다", async () => {
  (api.delete as jest.Mock).mockReturnValueOnce({ text: async () => "" });
  await expect(deleteFamily(7)).resolves.toBeUndefined();
  expect(api.delete).toHaveBeenCalledWith(apiPaths.family(7));
});
it("만료된 초대 수락 오류를 전달한다", async () => {
  const error = new Error("초대 만료");
  (api.post as jest.Mock).mockReturnValueOnce({ json: () => Promise.reject(error) });
  await expect(acceptFamilyInvitation("expired")).rejects.toBe(error);
  expect(api.post).toHaveBeenCalledWith(apiPaths.familyInvitationAccept("expired"));
});
it("가족 건강 요약 접근 실패를 빈 데이터로 대체하지 않는다", async () => {
  const error = new Error("권한 없음");
  (api.get as jest.Mock).mockReturnValueOnce({ json: () => Promise.reject(error) });
  await expect(fetchFamilyMedicalSummary(7)).rejects.toBe(error);
  expect(api.get).toHaveBeenCalledWith(apiPaths.familyMedicalSummary(7));
});
