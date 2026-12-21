import { type ComponentProps, memo } from "react";
import { StyleSheet } from "react-native";
import { Text, YStack } from "tamagui";
import { PillButton } from "@/components/ui/PillButton";
import { ScreenLoadingView } from "@/components/ui/ScreenLoadingView";
import { palette } from "@/constants/design-tokens";
import {
  MedicationReportTabContent,
  type MedicationReportTabProps,
} from "@/features/manage/components/MedicationReportTabContent";
import { MedicationManagementSectionHeader } from "./components/MedicationManagementSectionHeader";
import { MedicationManagementTipCard } from "./components/MedicationManagementTipCard";
import { MedicationPrescriptionGroupCard } from "./components/MedicationPrescriptionGroupCard";
import type {
  MedicationManagementPrescriptionGroup,
  MedicationManagementViewModel,
} from "./medicationManagementModel";
import { useMedicationManagementViewModel } from "./useMedicationManagementViewModel";

function noop() {}

interface RowProps
  extends Omit<
    ComponentProps<typeof MedicationPrescriptionGroupCard>,
    | "title"
    | "medicationCountLabel"
    | "medications"
    | "isMedicationEditing"
    | "onToggleExpanded"
    | "onStartEditTitle"
    | "onDeletePrescription"
    | "onStartEditMedication"
  > {
  readonly group: MedicationManagementPrescriptionGroup;
  readonly toggle: MedicationManagementViewModel["togglePrescriptionExpanded"];
  readonly startTitle: MedicationManagementViewModel["startEditPrescriptionTitle"];
  readonly remove: MedicationManagementViewModel["handleDeletePrescription"];
  readonly startMedication: MedicationManagementViewModel["startEditMedication"];
  readonly checkEditing: MedicationManagementViewModel["isMedicationEditing"];
}
const PrescriptionRow = memo(function PrescriptionRow({
  group,
  toggle,
  startTitle,
  remove,
  startMedication,
  checkEditing,
  ...props
}: RowProps) {
  const { prescriptionId, title, medications, medicationCountLabel } = group;
  return (
    <MedicationPrescriptionGroupCard
      {...props}
      title={title}
      medications={medications}
      medicationCountLabel={medicationCountLabel}
      isMedicationEditing={(id) => checkEditing(prescriptionId, id)}
      onToggleExpanded={() => toggle(prescriptionId)}
      onStartEditTitle={() => startTitle(prescriptionId)}
      onDeletePrescription={() => remove(prescriptionId, title)}
      onStartEditMedication={(id) => startMedication(prescriptionId, id)}
    />
  );
});

export function MedicationManagementTab({ header }: MedicationReportTabProps) {
  const viewModel = useMedicationManagementViewModel();

  if (viewModel.isLoading) {
    return (
      <MedicationReportTabContent header={header}>
        <ScreenLoadingView
          accessibilityLabel="복약 관리 정보 로딩 중"
          message="복약 관리 정보를 불러오는 중입니다."
        />
      </MedicationReportTabContent>
    );
  }

  if (viewModel.isError) {
    return (
      <MedicationReportTabContent header={header}>
        <YStack style={styles.feedbackBox} gap={10}>
          <Text style={styles.feedbackText}>복약 관리 정보를 불러오지 못했습니다.</Text>
          <PillButton variant="outline" onPress={() => viewModel.refetch()} flex={0}>
            <Text style={styles.retryText}>다시 시도</Text>
          </PillButton>
        </YStack>
      </MedicationReportTabContent>
    );
  }

  return (
    <MedicationReportTabContent header={header}>
      <YStack gap={14}>
        <MedicationManagementSectionHeader />

        {viewModel.prescriptionGroups.length > 0 ? (
          <YStack gap={10}>
            {viewModel.prescriptionGroups.map((group) => {
              const editing = viewModel.isPrescriptionTitleEditing(group.prescriptionId);
              const editingMedication =
                viewModel.editingMedicationKey?.prescriptionId === group.prescriptionId;
              return (
                <PrescriptionRow
                  key={group.id}
                  group={group}
                  isExpanded={viewModel.isPrescriptionExpanded(group.prescriptionId)}
                  isTitleEditing={editing}
                  titleDraft={editing ? viewModel.prescriptionTitleDraft : ""}
                  isTitleSaveEnabled={editing && viewModel.isPrescriptionTitleSaveEnabled}
                  onSaveEditTitle={editing ? viewModel.savePrescriptionTitle : noop}
                  editDraft={editingMedication ? viewModel.editDraft : null}
                  isSaveEditEnabled={editingMedication && viewModel.isSaveEditEnabled}
                  onSaveEditMedication={editingMedication ? viewModel.saveEditMedication : noop}
                  isSaving={viewModel.isMutating}
                  onChangeTitleDraft={viewModel.changePrescriptionTitleDraft}
                  onCancelEditTitle={viewModel.cancelEditPrescriptionTitle}
                  onCancelEditMedication={viewModel.cancelEditMedication}
                  onToggleEditTakeSlot={viewModel.toggleEditTakeSlot}
                  toggle={viewModel.togglePrescriptionExpanded}
                  startTitle={viewModel.startEditPrescriptionTitle}
                  remove={viewModel.handleDeletePrescription}
                  startMedication={viewModel.startEditMedication}
                  checkEditing={viewModel.isMedicationEditing}
                />
              );
            })}
          </YStack>
        ) : (
          <YStack style={styles.emptyBox} gap={6}>
            <Text style={styles.emptyTitle}>등록된 처방전이 없습니다</Text>
            <Text style={styles.emptyDescription}>처방전 스캔으로 약물을 등록해 보세요.</Text>
          </YStack>
        )}

        <MedicationManagementTipCard />
      </YStack>
    </MedicationReportTabContent>
  );
}

const styles = StyleSheet.create({
  feedbackBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 42,
  },
  feedbackText: {
    color: palette.black,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "500",
  },
  retryText: {
    color: palette.green_deep,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "700",
  },
  emptyBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 28,
  },
  emptyTitle: {
    color: palette.title_emphasis,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "600",
  },
  emptyDescription: {
    color: palette.icon,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "400",
    textAlign: "center",
  },
});
