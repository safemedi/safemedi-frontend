import { api } from "@/api/client";
import { apiPaths } from "@/api/paths";
import type {
  TodayMedicationSchedulesResponse,
  UpdateMedicationRecordRequest,
  UpdateMedicationRecordResponse,
} from "@/api/types/dashboard";

interface FamilyMedicationRequestOptions {
  readonly signal: AbortSignal;
  readonly onAccessDenied: () => void;
}

export async function fetchTodayMedicationSchedules(
  familyId?: number,
  options?: FamilyMedicationRequestOptions,
): Promise<TodayMedicationSchedulesResponse> {
  if (familyId !== undefined) {
    return api
      .get(apiPaths.medicationRecordsToday, {
        searchParams: { familyId: String(familyId) },
        signal: options?.signal,
        context: {
          preserveUnauthorizedOnRefreshFailure: true,
          onAccessDenied: options?.onAccessDenied,
        },
      })
      .json<TodayMedicationSchedulesResponse>();
  }
  return api.get(apiPaths.medicationRecordsToday).json<TodayMedicationSchedulesResponse>();
}

export async function updateMedicationRecords(
  body: UpdateMedicationRecordRequest,
): Promise<UpdateMedicationRecordResponse> {
  return api
    .patch(apiPaths.medicationRecords, { json: body })
    .json<UpdateMedicationRecordResponse>();
}
