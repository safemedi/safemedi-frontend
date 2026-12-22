import type { TodayMedicationSchedulesResponse } from "@/api/types/dashboard";
import type { PrescriptionListItem } from "@/api/types/prescriptions";
import type { User } from "@/stores/userStore";

export function createFixtures() {
  const user: User = {
    id: "test-user",
    displayName: "가상 사용자",
    email: "user@example.invalid",
    birthDate: null,
    height: null,
    weight: null,
    gender: null,
    bloodType: null,
    allergies: [],
    chronicConditions: [],
    isTutorial: false,
  };
  const prescription: PrescriptionListItem = {
    prescriptionId: 12,
    title: "가상 내과 처방",
    medications: [
      {
        medicationId: 23,
        atcCode: "TEST",
        drugName: "가상정",
        takeTimes: ["08:00"],
        mainIngredient: "가상 성분",
        hasWarning: false,
      },
    ],
  };
  const today: TodayMedicationSchedulesResponse = {
    date: "2026-01-12",
    summary: { completedCount: 0, totalCount: 1, completionRate: 0 },
    schedules: [
      {
        takeTime: "08:00",
        status: "NEED_TAKE",
        prescriptionId: prescription.prescriptionId,
        prescriptionTitle: prescription.title,
        drugCount: 1,
        drugNames: ["가상정"],
        recordIds: [34],
      },
    ],
  };
  return { user, prescription, today };
}
