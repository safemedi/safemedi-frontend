import { api } from "@/api/client";
import { fetchMedicationRecords, fetchMedicationStatistics } from "@/api/endpoints/medications";
import { apiPaths } from "@/api/paths";

jest.mock("@/api/client", () => ({
  api: {
    get: jest.fn(),
  },
}));

const mockApiGet = api.get as jest.Mock;

describe("medications endpoints", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("일별 복약 기록 조회 시 type과 date를 전달한다", async () => {
    const wireResponse = {
      type: "DAILY",
      date: "2026-05-12",
      summary: { totalCount: 2, takenCount: 1, fraction: "1/2" },
      records: [],
    };
    mockApiGet.mockReturnValueOnce({ json: jest.fn(async () => wireResponse) });

    const result = await fetchMedicationRecords({ type: "DAILY", date: "2026-05-12" });

    expect(mockApiGet).toHaveBeenCalledWith(apiPaths.medicationRecords, {
      searchParams: { type: "DAILY", date: "2026-05-12" },
    });
    expect(result).toEqual({
      date: "2026-05-12",
      summary: {
        totalCount: 2,
        takenCount: 1,
        fraction: "1/2",
        complianceRate: 50,
      },
      records: [],
    });
  });

  it("일별 복약 기록 summary가 누락돼도 기본값으로 정규화한다", async () => {
    const wireResponse = {
      type: "DAILY",
      date: "2026-05-12",
      records: [],
    };
    mockApiGet.mockReturnValueOnce({ json: jest.fn(async () => wireResponse) });

    const result = await fetchMedicationRecords({ type: "DAILY", date: "2026-05-12" });

    expect(result).toEqual({
      date: "2026-05-12",
      summary: {
        totalCount: 0,
        takenCount: 0,
        fraction: "0/0",
        complianceRate: 0,
      },
      records: [],
    });
  });

  it("월간 복약 기록 조회 시 date를 해당 월 1일로 정규화한다", async () => {
    const wireResponse = {
      type: "MONTH",
      periodStartDate: "2026-05-01",
      periodEndDate: "2026-05-31",
      summary: { totalCount: 4, takenCount: 3, fraction: "3/4" },
      dailyRecords: [],
    };
    mockApiGet.mockReturnValueOnce({ json: jest.fn(async () => wireResponse) });

    const result = await fetchMedicationRecords({ type: "MONTH", date: "2026-05-19" });

    expect(mockApiGet).toHaveBeenCalledWith(apiPaths.medicationRecords, {
      searchParams: { type: "MONTH", date: "2026-05-01" },
    });
    expect(result).toEqual({
      period: "2026-05",
      summary: {
        totalCount: 4,
        takenCount: 3,
        fraction: "3/4",
        complianceRate: 75,
      },
      records: [],
    });
  });

  it("복약 통계 조회 시 startDate와 endDate를 전달하고 응답을 정규화한다", async () => {
    const wireResponse = {
      startDate: "2026-05-14",
      endDate: "2026-05-20",
      totalCount: 10,
      takenCount: 7,
      fraction: "7/10",
      dailyCompliance: [],
    };
    mockApiGet.mockReturnValueOnce({ json: jest.fn(async () => wireResponse) });

    const result = await fetchMedicationStatistics({
      startDate: "2026-05-14",
      endDate: "2026-05-20",
    });

    expect(mockApiGet).toHaveBeenCalledWith(apiPaths.medicationsStatistics, {
      searchParams: { startDate: "2026-05-14", endDate: "2026-05-20" },
    });
    expect(result).toEqual({
      startDate: "2026-05-14",
      endDate: "2026-05-20",
      totalScheduled: 10,
      totalTaken: 7,
      totalComplianceRate: 70,
      dailyCompliance: [],
    });
  });
});

it("가족 일별 조회에서 ID를 문자열로 보내고 누락된 약 정보와 알 수 없는 상태를 정규화한다", async () => {
  const date = "2026-05-12";
  mockApiGet.mockReturnValueOnce({
    json: async () => ({
      date,
      familyId: 7,
      relation: "부모",
      records: [
        { recordIds: [1], status: "UNKNOWN" },
        { recordIds: [2], status: "SUCCESS", medicationNames: ["약"], takenTime: "09:00" },
      ],
    }),
  });
  const result = await fetchMedicationRecords({ type: "DAILY", date, familyId: 7 });
  expect(mockApiGet).toHaveBeenCalledWith(apiPaths.medicationRecords, {
    searchParams: { type: "DAILY", date, familyId: "7" },
  });
  expect(result).toMatchObject({
    familyId: 7,
    relation: "부모",
    records: [
      { status: "PENDING", takenTime: null, medicationNames: [] },
      { status: "SUCCESS", takenTime: "09:00", medicationNames: ["약"] },
    ],
  });
});
it("주간 조회 날짜를 유지하고 비어 있는 기간 응답을 처리한다", async () => {
  const date = "2026-05-12";
  mockApiGet.mockReturnValueOnce({ json: async () => ({ dailyRecords: null }) });
  await expect(fetchMedicationRecords({ type: "WEEK", date })).resolves.toMatchObject({
    period: "",
    records: [],
    summary: { complianceRate: 0 },
  });
  expect(mockApiGet).toHaveBeenCalledWith(apiPaths.medicationRecords, {
    searchParams: { type: "WEEK", date },
  });
});
it("복약 기록과 통계 조회 실패를 호출자에게 전달한다", async () => {
  const error = new Error("조회 실패");
  const failed = { json: () => Promise.reject(error) };
  mockApiGet.mockReturnValueOnce(failed).mockReturnValueOnce(failed);
  const date = "2026-05-12";
  await expect(fetchMedicationRecords({ type: "DAILY", date })).rejects.toBe(error);
  await expect(fetchMedicationStatistics({ startDate: date, endDate: date })).rejects.toBe(error);
});

it("월간 조회 날짜를 해석할 수 없으면 원본을 전달하고 서버 오류를 보존한다", async () => {
  const error = new Error("날짜 오류");
  mockApiGet.mockReturnValueOnce({ json: () => Promise.reject(error) });
  await expect(fetchMedicationRecords({ type: "MONTH", date: "invalid" })).rejects.toBe(error);
  expect(mockApiGet).toHaveBeenLastCalledWith(apiPaths.medicationRecords, {
    searchParams: { type: "MONTH", date: "invalid" },
  });
});
it("기간별 복약 항목에서 기록 ID와 상태를 유지하고 일별 전용 값을 비운다", async () => {
  const date = "2026-05-12";
  const item = {
    recordIds: [2],
    prescriptionTitle: "처방",
    scheduledTime: "08:00",
    status: "PENDING",
  };
  mockApiGet.mockReturnValueOnce({
    json: async () => ({ periodStartDate: date, dailyRecords: [{ date, items: [item] }] }),
  });
  await expect(fetchMedicationRecords({ type: "WEEK", date })).resolves.toMatchObject({
    period: "2026-05",
    records: [{ date, items: [{ ...item, takenTime: null, medicationNames: [] }] }],
  });
});
it("이미 정규화한 일별·월별 기록과 통계의 복약률을 보존한다", async () => {
  const date = "2026-05-12";
  const summary = { totalCount: 3, takenCount: 2, fraction: "2/3", complianceRate: 67 };
  const daily = { date, summary, records: [] };
  const monthly = { period: "2026-05", summary, records: [] };
  const statistics = {
    startDate: date,
    endDate: date,
    totalScheduled: 3,
    totalTaken: 2,
    totalComplianceRate: 67,
    dailyCompliance: [],
  };
  for (const response of [daily, monthly, statistics])
    mockApiGet.mockReturnValueOnce({ json: async () => response });
  await expect(fetchMedicationRecords({ type: "DAILY", date })).resolves.toEqual(daily);
  await expect(fetchMedicationRecords({ type: "MONTH", date })).resolves.toEqual(monthly);
  await expect(fetchMedicationStatistics({ startDate: date, endDate: date })).resolves.toEqual(
    statistics,
  );
});
