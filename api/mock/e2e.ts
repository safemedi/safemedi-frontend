import AsyncStorage from "@react-native-async-storage/async-storage";
import { Asset } from "expo-asset";
import { apiPaths } from "@/api/paths";
import type { TodayMedicationSchedulesResponse } from "@/api/types/dashboard";
import type { Scenario, TestSession } from "@/constants/e2e";
import { mockState } from "./state";

const takenKey = "@maestro/taken";
let failNextAnalysis = false;
let scenario: Scenario = "member";
const expired = () =>
  new Response(JSON.stringify({ code: "AUTH_003", message: "세션 만료" }), {
    status: 401,
    headers: { "Content-Type": "application/json" },
  });
const today = () => new Date().toISOString().slice(0, 10);

export const testSession: TestSession = {
  start(value) {
    scenario = value;
    failNextAnalysis = value === "analysis";
    mockState.profile.isTutorialCompleted = value !== "signup";
    return "maestro-local";
  },
  cameraPermission: { granted: false },
  async pickGalleryImage() {
    const asset = await Asset.fromModule(
      require("../../assets/images/scan_icon.png"),
    ).downloadAsync();
    if (!asset.localUri) throw new Error("테스트 이미지 로딩 실패");
    return asset.localUri;
  },
  register(registry) {
    mockState.profile.isTutorialCompleted = true;
    registry.register("GET", apiPaths.medicationRecordsToday, async () => {
      const taken = (await AsyncStorage.getItem(takenKey)) === "1";
      return {
        date: today(),
        summary: { completedCount: Number(taken), totalCount: 1, completionRate: taken ? 100 : 0 },
        schedules: [
          {
            takeTime: "08:00",
            prescriptionId: 11,
            prescriptionTitle: "신장내과 처방전",
            recordIds: [501],
            drugCount: 1,
            drugNames: ["타이레놀정 500mg"],
            status: taken ? "SUCCESS" : "NEED_TAKE",
          },
        ],
      } satisfies TodayMedicationSchedulesResponse;
    });
    registry.register("PATCH", apiPaths.medicationRecords, async ({ jsonBody }) => {
      if (scenario === "expired") return expired();
      const body = jsonBody as { recordIds?: number[]; status?: string };
      if (body?.recordIds?.length !== 1 || body.recordIds[0] !== 501 || body.status !== "SUCCESS")
        return new Response(null, { status: 400 });
      await AsyncStorage.setItem(takenKey, "1");
      return {
        recordIds: [501],
        prescriptionId: 11,
        scheduledAt: `${today()}T08:00:00`,
        drugNames: ["타이레놀정 500mg"],
        takenAt: new Date().toISOString(),
        status: "SUCCESS",
      };
    });
    registry.register("POST", apiPaths.authReissue, expired);
    registry.register("POST", apiPaths.prescriptionsExtract, () => {
      if (scenario === "failure")
        return new Response(JSON.stringify({ message: "사진 분석 실패" }), {
          status: 422,
          headers: { "Content-Type": "application/json" },
        });
      return {
        title: "테스트 처방전",
        startDate: today(),
        endDate: today(),
        medications: [
          {
            drugCode: "202000123",
            atcCode: "J01CA04",
            drugName: "아목시실린",
            dailyDoseCount: 3,
            instructions: null,
          },
        ],
      };
    });
    registry.register("POST", apiPaths.prescriptionsAnalysis, () => {
      if (failNextAnalysis) {
        failNextAnalysis = false;
        return new Response(JSON.stringify({ message: "성분 분석 실패" }), {
          status: 422,
          headers: { "Content-Type": "application/json" },
        });
      }
      return {
        safetySummary: { safeCount: 1, warningCount: 0, dangerCount: 0 },
        analyzedMedications: [
          {
            atcCode: "J01CA04",
            drugName: "아목시실린",
            status: "SAFE",
            efficacy: "테스트",
            precautions: [],
            warnings: [],
          },
        ],
      };
    });
  },
};
