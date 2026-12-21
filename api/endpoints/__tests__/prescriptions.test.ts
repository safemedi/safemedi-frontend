import { apiPaths } from "@/api/paths";
import {
  deletePrescription,
  fetchPrescription,
  fetchPrescriptions,
  updatePrescription,
} from "../prescriptions";

const mockApiGet = jest.fn();
const mockApiPatch = jest.fn();
const mockApiDelete = jest.fn();

jest.mock("@/api/client", () => ({
  api: {
    get: (...args: unknown[]) => mockApiGet(...args),
    patch: (...args: unknown[]) => mockApiPatch(...args),
    delete: (...args: unknown[]) => mockApiDelete(...args),
  },
}));

describe("api/endpoints/prescriptions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("처방전 목록을 GET으로 조회한다", async () => {
    const expected = { prescriptions: [] };
    mockApiGet.mockReturnValueOnce({ json: jest.fn(async () => expected) });

    const result = await fetchPrescriptions();

    expect(mockApiGet).toHaveBeenCalledWith(apiPaths.prescriptions);
    expect(result).toEqual(expected);
  });

  it("처방전 목록 조회 실패를 호출자에게 전달한다", async () => {
    mockApiGet.mockImplementationOnce(() => {
      throw new Error("network down");
    });

    await expect(fetchPrescriptions()).rejects.toThrow("network down");
  });

  it("처방전 상세를 prescriptionId로 조회한다", async () => {
    const expected = {
      prescriptionId: 11,
      title: "신장내과 처방전",
      startDate: "2026-05-19",
      endDate: "2026-05-25",
      isDoctorApproved: false,
      hasAllergyConflict: false,
      medications: [],
    };
    mockApiGet.mockReturnValueOnce({ json: jest.fn(async () => expected) });

    const result = await fetchPrescription(11);

    expect(mockApiGet).toHaveBeenCalledWith(apiPaths.prescription(11));
    expect(result).toEqual({
      ...expected,
      drugCount: 0,
      medications: [],
    });
  });

  it("처방전 수정 PATCH 요청을 호출한다", async () => {
    const expected = { prescriptionId: 11, title: "수정", message: "ok" };
    mockApiPatch.mockReturnValueOnce({ json: jest.fn(async () => expected) });

    const result = await updatePrescription(11, {
      medications: [{ prescriptionDrugId: 101, takeTimes: ["08:00"] }],
    });

    expect(mockApiPatch).toHaveBeenCalledWith(apiPaths.prescription(11), {
      json: {
        medications: [{ prescriptionDrugId: 101, takeTimes: ["08:00"] }],
      },
    });
    expect(result).toEqual(expected);
  });

  it("처방전 DELETE 요청을 호출한다", async () => {
    const expected = { message: "deleted" };
    mockApiDelete.mockReturnValueOnce({ json: jest.fn(async () => expected) });

    const result = await deletePrescription(11);

    expect(mockApiDelete).toHaveBeenCalledWith(apiPaths.prescription(11));
    expect(result).toEqual(expected);
  });
});

it("페이지 목록의 제목과 상세 약 정보를 결합하고 누락된 성분과 경고에 기본값을 적용한다", async () => {
  const page = { content: [{ prescriptionId: 7, title: "목록 제목" }], isLast: false };
  const detail = {
    prescriptionId: 7,
    title: "상세 제목",
    medications: [
      { prescriptionDrugId: 1, drugName: "약 가" },
      {
        prescriptionDrugId: 2,
        drugName: "약 나",
        mainIngredient: "성분",
        hasWarning: true,
        warningMessage: "주의",
      },
    ],
  };
  mockApiGet
    .mockReturnValueOnce({ json: async () => page })
    .mockReturnValueOnce({ json: async () => detail });
  await expect(fetchPrescriptions()).resolves.toMatchObject({
    isLast: false,
    prescriptions: [
      {
        title: "목록 제목",
        drugCount: 2,
        medications: [
          { medicationId: 1, mainIngredient: "약 가", hasWarning: false, warningMessage: null },
          { medicationId: 2, mainIngredient: "성분", hasWarning: true, warningMessage: "주의" },
        ],
      },
    ],
  });
  expect(mockApiGet).toHaveBeenLastCalledWith(apiPaths.prescription(7));
});
it("목록의 상세 조회가 실패하면 불완전한 처방전을 반환하지 않는다", async () => {
  const error = new Error("상세 실패");
  mockApiGet
    .mockReturnValueOnce({ json: async () => ({ content: [{ prescriptionId: 7 }], isLast: true }) })
    .mockReturnValueOnce({ json: () => Promise.reject(error) });
  await expect(fetchPrescriptions()).rejects.toBe(error);
});
it("제목만 수정할 때 약 정보는 보내지 않고 수정 실패를 전달한다", async () => {
  const error = new Error("수정 실패");
  mockApiPatch.mockReturnValueOnce({ json: () => Promise.reject(error) });
  await expect(updatePrescription(7, { title: "수정" })).rejects.toBe(error);
  expect(mockApiPatch).toHaveBeenLastCalledWith(apiPaths.prescription(7), {
    json: { title: "수정" },
  });
});
