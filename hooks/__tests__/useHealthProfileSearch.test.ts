import { act, renderHook } from "@testing-library/react-native";
import { useSearchDiseasesQuery, useSearchDrugAllergiesQuery } from "@/api/queries/health-profile";
import { useDiseaseSearch, useDrugAllergySearch } from "@/hooks/useHealthProfileSearch";

jest.mock("@/api/queries/health-profile", () => ({
  useSearchDiseasesQuery: jest.fn(),
  useSearchDrugAllergiesQuery: jest.fn(),
}));
const disease = jest.mocked(useSearchDiseasesQuery);
const allergy = jest.mocked(useSearchDrugAllergiesQuery);
const fetchNextPage = jest.fn();
const page = {
  items: [],
  isFetching: false,
  isFetchingNextPage: false,
  isError: false,
  error: null,
  hasNextPage: true,
  fetchNextPage,
};
const item = { diseaseName: "고혈압", diseaseCode: "I10" };
beforeEach(() => {
  jest.clearAllMocks();
  disease.mockReturnValue({ ...page, items: [item] });
  allergy.mockReturnValue(page);
});

it("질환은 공백을 제외하고 두 글자가 된 뒤 지연 시간이 지나면 검색한다", () => {
  jest.useFakeTimers();
  try {
    const { result, rerender } = renderHook((keyword: string) => useDiseaseSearch({ keyword }), {
      initialProps: " 고 ",
    });
    expect(disease).toHaveBeenCalledWith("고", false);
    rerender(" 고혈 ");
    expect(result.current.isSearchEnabled).toBe(false);
    act(() => jest.advanceTimersByTime(250));
    expect(disease).toHaveBeenLastCalledWith("고혈", true);
    expect(result.current.items).toEqual([item]);
  } finally {
    jest.useRealTimers();
  }
});

it("알레르기는 한 글자부터 검색하고 선택한 이름만 제외한다", () => {
  const milk = { allergyType: "FOOD", allergyValue: "milk", allergyName: "우유" } as const;
  allergy.mockReturnValue({
    ...page,
    items: [milk, { ...milk, allergyName: "우유 단백", allergyValue: "protein" }],
  });
  const { result } = renderHook(() =>
    useDrugAllergySearch({ keyword: " 우 ", excludeNames: ["우유"] }),
  );
  expect(allergy).toHaveBeenCalledWith("우", true);
  expect(result.current.items.map((i) => i.allergyName)).toEqual(["우유 단백"]);
  expect(fetchNextPage).not.toHaveBeenCalled();
});

it("모두 선택한 결과는 같은 페이지에서 한 번만 자동 조회하고 새 결과가 생기면 멈춘다", () => {
  const { rerender, result } = renderHook(() =>
    useDiseaseSearch({ keyword: "고혈", excludeNames: ["고혈압"] }),
  );
  expect(result.current.items).toEqual([]);
  rerender({});
  expect(fetchNextPage).toHaveBeenCalledTimes(1);
  const other = { diseaseCode: "I11", diseaseName: "고혈압성 심장병" };
  disease.mockReturnValue({ ...page, items: [item, other] });
  rerender({});
  expect(result.current.items).toEqual([other]);
  expect(fetchNextPage).toHaveBeenCalledTimes(1);
  result.current.loadMore();
  expect(fetchNextPage).toHaveBeenCalledTimes(2);
});

it.each([
  { isFetchingNextPage: true },
  { hasNextPage: false },
])("다음 페이지 요청을 자동·수동 모두 생략한다 %j", (state) => {
  disease.mockReturnValue({ ...page, items: [item], ...state });
  const { result } = renderHook(() =>
    useDiseaseSearch({ keyword: "고혈", excludeNames: ["고혈압"] }),
  );
  result.current.loadMore();
  expect(fetchNextPage).not.toHaveBeenCalled();
});

it("검색 실패 시 오류를 노출하고 빈 결과로 자동 조회하지 않는다", () => {
  const error = new Error("실패");
  disease.mockReturnValue({ ...page, isError: true, error });
  const { result } = renderHook(() => useDiseaseSearch({ keyword: "고혈" }));
  expect(result.current).toMatchObject({ isError: true, error, items: [] });
  expect(fetchNextPage).not.toHaveBeenCalled();
});

it("공백만 입력한 알레르기 검색은 비활성화한다", () => {
  const { result } = renderHook(() => useDrugAllergySearch({ keyword: "  " }));
  expect(allergy).toHaveBeenCalledWith("", false);
  expect(result.current.isSearchEnabled).toBe(false);
});

it("첫 페이지를 다시 가져오는 중에는 선택 항목만 있어도 자동 조회를 보류한다", () => {
  disease.mockReturnValue({ ...page, items: [item], isFetching: true });
  const { rerender } = renderHook(() =>
    useDiseaseSearch({ keyword: "고혈", excludeNames: ["고혈압"] }),
  );
  expect(fetchNextPage).not.toHaveBeenCalled();
  disease.mockReturnValue({ ...page, items: [item] });
  rerender({});
  expect(fetchNextPage).toHaveBeenCalledTimes(1);
});
