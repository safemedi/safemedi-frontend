import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { PropsWithChildren } from "react";
import { searchDiseases, searchDrugAllergies } from "@/api/endpoints/health-profile";
import { useSearchDiseasesQuery, useSearchDrugAllergiesQuery } from "@/api/queries/health-profile";

jest.mock("@/api/endpoints/health-profile", () => ({
  HEALTH_PROFILE_SEARCH_PAGE_SIZE: 10,
  searchDiseases: jest.fn(),
  searchDrugAllergies: jest.fn(),
}));
function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}
beforeEach(() => jest.clearAllMocks());
it("질환 검색을 활성화하면 0페이지부터 마지막 페이지까지 순서대로 합친다", async () => {
  const first = { diseaseCode: "A", diseaseName: "질환 가" };
  const second = { diseaseCode: "B", diseaseName: "질환 나" };
  jest
    .mocked(searchDiseases)
    .mockResolvedValueOnce({ content: [first], page: 0, size: 10, isLast: false })
    .mockResolvedValueOnce({ content: [second], page: 1, size: 10, isLast: true });
  const { result, rerender } = renderHook(
    (enabled: boolean) => useSearchDiseasesQuery("질환", enabled),
    { initialProps: false, wrapper: createWrapper() },
  );
  expect(searchDiseases).not.toHaveBeenCalled();
  rerender(true);
  await waitFor(() => expect(result.current.hasNextPage).toBe(true));
  act(() => result.current.fetchNextPage());
  await waitFor(() => expect(result.current.items).toEqual([first, second]));
  expect(searchDiseases).toHaveBeenNthCalledWith(1, { keyword: "질환", page: 0, size: 10 });
  expect(searchDiseases).toHaveBeenNthCalledWith(2, { keyword: "질환", page: 1, size: 10 });
  expect(result.current.hasNextPage).toBe(false);
});
it("알레르기 추가 조회 실패 시 기존 항목을 유지하고 재시도하면 마지막 페이지에서 멈춘다", async () => {
  const item = { allergyType: "FOOD", allergyValue: "milk", allergyName: "우유" } as const;
  const error = new Error("통신 오류");
  jest
    .mocked(searchDrugAllergies)
    .mockResolvedValueOnce({ content: [item], page: 0, size: 10, isLast: false })
    .mockRejectedValueOnce(error)
    .mockResolvedValueOnce({ content: [], page: 1, size: 10, isLast: true });
  const { result } = renderHook(() => useSearchDrugAllergiesQuery("우", true), {
    wrapper: createWrapper(),
  });
  await waitFor(() => expect(result.current.hasNextPage).toBe(true));
  act(() => result.current.fetchNextPage());
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.error).toBe(error);
  expect(result.current.items).toEqual([item]);
  act(() => result.current.fetchNextPage());
  await waitFor(() => expect(result.current.hasNextPage).toBe(false));
  expect(result.current.isError).toBe(false);
  expect(searchDrugAllergies).toHaveBeenLastCalledWith({ keyword: "우", page: 1, size: 10 });
});
