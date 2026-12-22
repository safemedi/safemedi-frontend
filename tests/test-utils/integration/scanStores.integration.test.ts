import { useIngredientAnalysisStore } from "@/features/scan/ingredient-analysis/useIngredientAnalysisStore";
import { usePrescriptionDraftStore } from "@/features/scan/prescription-scan/usePrescriptionDraftStore";

// 두 실행 모두 세션을 변경하지 않고 데이터를 남겨 공통 afterEach를 검증한다.
it.each([1, 2])("로그인 없이도 스캔 저장소가 비어 있는 상태로 시작한다 (%i회차)", () => {
  expect({
    draft: usePrescriptionDraftStore.getState().result,
    request: useIngredientAnalysisStore.getState().request,
  }).toEqual({ draft: null, request: null });

  const draft = {
    title: "가상 처방전",
    startDate: "2026-01-12",
    endDate: "2026-01-13",
    medications: [],
  };
  usePrescriptionDraftStore.getState().setResult({ imageUri: "file:///test.jpg", draft });
  useIngredientAnalysisStore.getState().setRequest({ ...draft, takeTimes: ["08:00"] });
});
