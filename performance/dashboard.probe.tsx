import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import {
  useDashboardTodayMedicationSchedules,
  useFamilyTodayMedicationSchedules,
  useMarkMedicationRecordsMutation,
} from "@/api/queries/dashboard";
import { useMedicationDailyRecords, useMedicationStatistics } from "@/api/queries/medications";
import { queryKeys } from "@/api/query-keys";
import { useDashboardViewModel } from "@/features/dashboard/home/useDashboardViewModel";

const mockToday = jest.fn(async () => ({
  summary: { completedCount: 0, totalCount: 0, completionRate: 0 },
  schedules: [],
}));
const mockList = jest.fn(async () => ({ prescriptions: [] }));
jest.mock("@/stores/sessionStore", () => ({ useSessionStore: () => "test" }));
jest.mock("@/api/endpoints/dashboard", () => ({
  fetchTodayMedicationSchedules: () => mockToday(),
  updateMedicationRecords: async () => ({}),
}));
jest.mock("@/api/endpoints/prescriptions", () => ({ fetchPrescriptions: () => mockList() }));
it("신선한 캐시에서 대시보드 재조회 10회에 따른 엔드포인트 호출을 센다", async () => {
  const client = new QueryClient({
    defaultOptions: {
      mutations: { gcTime: Infinity },
      queries: { retry: false, gcTime: Infinity },
    },
  });
  client.setQueryData(queryKeys.dashboard.todayMedicationSchedules, await mockToday());
  client.setQueryData(queryKeys.prescriptions.list, await mockList());
  jest.clearAllMocks();
  const view = renderHook(useDashboardViewModel, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  const counts = () => [mockToday.mock.calls.length, mockList.mock.calls.length];
  console.log("mount", counts());
  for (let i = 0; i < 10; i++)
    await act(async () => {
      await view.result.current.refetch("focus");
    });
  console.log("after 10 refetches", counts());
  expect(counts()).toEqual([10, 0]);
  await act(async () => {
    await view.result.current.refetch();
  });
  expect(counts()).toEqual([11, 1]);
  expect(client.isFetching()).toBe(0);
  view.unmount();
  client.clear();
});

const mockDaily = jest.fn(async () => ({}));
const mockStats = jest.fn(async () => ({}));
jest.mock("@/api/endpoints/medications", () => ({
  fetchMedicationRecords: () => mockDaily(),
  fetchMedicationStatistics: () => mockStats(),
}));
it("날짜와 가족 전환 후 복약 완료 시 재조회 범위를 기록한다", async () => {
  const client = new QueryClient({
    defaultOptions: {
      mutations: { gcTime: Infinity },
      queries: { retry: false, gcTime: Infinity },
    },
  });
  jest.clearAllMocks();
  const view = renderHook(
    (id: number) => {
      useDashboardTodayMedicationSchedules();
      useFamilyTodayMedicationSchedules(id);
      useMedicationDailyRecords({ date: `2026-05-0${id}` });
      useMedicationStatistics({ startDate: "2026-05-01", endDate: "2026-05-31" });
      return useMarkMedicationRecordsMutation();
    },
    {
      initialProps: 1,
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  const counts = () => [
    mockToday.mock.calls.length,
    mockDaily.mock.calls.length,
    mockStats.mock.calls.length,
  ];
  for (const id of [1, 2, 1]) {
    await act(async () => {
      view.rerender(id);
    });
    expect(client.isFetching()).toBe(0);
    console.log("selected", id, counts());
  }
  await act(async () => {
    await view.result.current.mutateAsync({ recordIds: [1], status: "SUCCESS" });
  });
  expect(client.isFetching()).toBe(0);
  console.log("after mutation", counts());
  view.unmount();
  client.clear();
});
