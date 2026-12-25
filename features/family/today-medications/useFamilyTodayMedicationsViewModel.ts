import { useIsFocused } from "@react-navigation/native";
import { router, useLocalSearchParams } from "expo-router";
import { isNetworkError } from "ky";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useFamilyTodayMedicationSchedules } from "@/api/queries/dashboard";
import type { TodayMedicationSchedulesResponse } from "@/api/types/dashboard";

export interface FamilyTodayMedicationsViewModel {
  readonly title: string;
  readonly familyId: number | undefined;
  readonly hasValidFamilyId: boolean;
  readonly data: TodayMedicationSchedulesResponse | undefined;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly isRefreshing: boolean;
  readonly handleRefresh: () => void;
  readonly handleHealthInfo: () => void;
  readonly handleBack: () => void;
}

export function useFamilyTodayMedicationsViewModel(): FamilyTodayMedicationsViewModel {
  const params = useLocalSearchParams<{
    familyId?: string | string[];
    name?: string;
    relation?: string;
  }>();
  const familyId =
    typeof params.familyId === "string" && /^\d+$/.test(params.familyId)
      ? Number(params.familyId)
      : undefined;
  const hasValidFamilyId = familyId !== undefined && Number.isSafeInteger(familyId) && familyId > 0;
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(AppState.currentState !== "background");
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "inactive") setForeground(state === "active");
    });
    return () => subscription.remove();
  }, []);
  const query = useFamilyTodayMedicationSchedules(
    hasValidFamilyId ? familyId : undefined,
    focused && foreground,
  );
  const networkFailure =
    isNetworkError(query.error) ||
    query.error instanceof TypeError ||
    query.error?.name === "TimeoutError";

  const name = typeof params.name === "string" ? params.name : "가족";

  return {
    title: `${name}님의 오늘 복약`,
    familyId,
    hasValidFamilyId,
    data: query.data ?? undefined,
    isLoading: query.isLoading,
    isError: query.data === null || (query.isError && !(query.data && networkFailure)),
    isRefreshing: refreshing && query.isRefetching,
    handleRefresh: () => {
      if (!hasValidFamilyId || !query.isEnabled) return;
      setRefreshing(true);
      void query.refetch().finally(() => setRefreshing(false));
    },
    handleHealthInfo: () => {
      if (!hasValidFamilyId) return;
      router.push({ pathname: "/family/health-info", params: { familyId: String(familyId) } });
    },
    handleBack: () => router.back(),
  };
}
