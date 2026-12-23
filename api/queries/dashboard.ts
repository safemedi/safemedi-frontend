import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { fetchTodayMedicationSchedules, updateMedicationRecords } from "@/api/endpoints/dashboard";
import { invalidateTodaySchedulesAfterWrites } from "@/api/queries/invalidateTodaySchedules";
import {
  applyOptimisticMedicationRecordsUpdate,
  rollbackMedicationRecordsUpdate,
} from "@/api/queries/optimisticTodayMedicationSchedules";
import { queryKeys } from "@/api/query-keys";
import type {
  TodayMedicationSchedulesResponse,
  UpdateMedicationRecordRequest,
} from "@/api/types/dashboard";
import { useSessionStore } from "@/stores/sessionStore";

const STALE_MS = 60 * 1000;

export function useDashboardTodayMedicationSchedules() {
  const accessToken = useSessionStore((state) => state.accessToken);

  return useQuery({
    queryKey: queryKeys.dashboard.todayMedicationSchedules,
    enabled: !!accessToken,
    staleTime: STALE_MS,
    queryFn: () => fetchTodayMedicationSchedules(),
  });
}

export function useFamilyTodayMedicationSchedules(familyId?: number, active = true) {
  const accessToken = useSessionStore((state) => state.accessToken);
  const hasValidFamilyId = familyId !== undefined && Number.isSafeInteger(familyId) && familyId > 0;

  return useQuery({
    queryKey: queryKeys.family.todayMedicationSchedules(familyId),
    enabled: active && !!accessToken && hasValidFamilyId,
    staleTime: 0,
    queryFn: () => {
      if (!hasValidFamilyId) throw new Error("유효하지 않은 가족 ID입니다.");
      return fetchTodayMedicationSchedules(familyId);
    },
  });
}

interface MarkMedicationRecordsMutationContext {
  readonly hasRefetched: () => boolean;
  readonly unsubscribe: () => void;
  readonly previousData: TodayMedicationSchedulesResponse | undefined;
}

export function useMarkMedicationRecordsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: queryKeys.dashboard.markRecords,
    mutationFn: (variables: UpdateMedicationRecordRequest) => updateMedicationRecords(variables),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.dashboard.todayMedicationSchedules,
      });

      const previousData = queryClient.getQueryData<TodayMedicationSchedulesResponse>(
        queryKeys.dashboard.todayMedicationSchedules,
      );

      if (previousData) {
        queryClient.setQueryData(
          queryKeys.dashboard.todayMedicationSchedules,
          applyOptimisticMedicationRecordsUpdate(previousData, variables.recordIds, variables),
        );
      }

      let hasRefetched = false;
      const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
        if (
          event.type === "updated" &&
          event.query.queryHash === JSON.stringify(queryKeys.dashboard.todayMedicationSchedules) &&
          event.action.type === "success" &&
          !event.action.manual
        )
          hasRefetched = true;
      });
      return {
        previousData,
        hasRefetched: () => hasRefetched,
        unsubscribe,
      } satisfies MarkMedicationRecordsMutationContext;
    },
    onError: (_error, variables, context) => {
      const previous = context?.previousData;
      if (previous && !context?.hasRefetched()) {
        queryClient.setQueryData(
          queryKeys.dashboard.todayMedicationSchedules,
          (current: TodayMedicationSchedulesResponse | undefined) =>
            current
              ? rollbackMedicationRecordsUpdate(current, previous, variables.recordIds)
              : current,
        );
      }
    },
    onSettled: (_data, _error, _variables, context) => {
      context?.unsubscribe();
      invalidateTodaySchedulesAfterWrites(queryClient);
    },
  });
}
