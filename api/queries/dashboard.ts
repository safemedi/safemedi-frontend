import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { fetchTodayMedicationSchedules, updateMedicationRecords } from "@/api/endpoints/dashboard";
import { getHttpStatus } from "@/api/error";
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
  const queryClient = useQueryClient();
  const accessToken = useSessionStore((state) => state.accessToken);
  const hasValidFamilyId = familyId !== undefined && Number.isSafeInteger(familyId) && familyId > 0;
  const queryKey = queryKeys.family.todayMedicationSchedules(familyId);

  return useQuery({
    queryKey,
    enabled: active && !!accessToken && hasValidFamilyId,
    staleTime: 0,
    queryFn: ({ signal }) => {
      if (!hasValidFamilyId) throw new Error("유효하지 않은 가족 ID입니다.");
      return fetchTodayMedicationSchedules(familyId, {
        signal,
        onAccessDenied: () => {
          if (signal.aborted) return;
          // 재발급 대기 중 취소되더라도 권한이 거부된 기록으로 되돌리지 않는다.
          queryClient.setQueryData<TodayMedicationSchedulesResponse | null>(queryKey, (cached) =>
            cached ? null : undefined,
          );
        },
      }).catch((error: unknown) => {
        const status = getHttpStatus(error);
        // 권한 오류를 캐시에 기록해 이후 통신 실패 때 이전 복약 기록이 노출되지 않게 한다.
        if (status === 401 || status === 403) return null;
        throw error;
      });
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
