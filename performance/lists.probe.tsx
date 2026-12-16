import { render } from "@testing-library/react-native";
import { MedicationManagementTab } from "@/features/manage/medication-management/MedicationManagementTab";
import { NotificationsScreen } from "@/features/notification/list/NotificationsScreen";

const mockGroup = jest.fn(() => null);
const mockCard = jest.fn(() => null);
const mockManagement = {
  prescriptionGroups: Array.from({ length: 50 }, (_, i) => ({
    id: String(i),
    prescriptionId: i + 1,
    medications: [],
  })),
  isPrescriptionExpanded: () => false,
  isPrescriptionTitleEditing: (id: number) => id === 1,
  prescriptionTitleDraft: "",
};
const mockNotifications = {
  items: Array.from({ length: 20 }, (_, i) => ({ notificationId: i + 1 })),
  unreadCount: 20,
};
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
jest.mock("tamagui", () => ({
  YStack: require("react-native").View,
  Text: require("react-native").Text,
}));
jest.mock("@/components/ui/PillButton", () => ({ PillButton: () => null }));
jest.mock("@/components/ui/SurfaceCard", () => ({ SurfaceCard: () => null }));
jest.mock("@/features/manage/medication-management/useMedicationManagementViewModel", () => ({
  useMedicationManagementViewModel: () => mockManagement,
}));
jest.mock(
  "@/features/manage/medication-management/components/MedicationManagementSectionHeader",
  () => ({ MedicationManagementSectionHeader: () => null }),
);
jest.mock("@/features/manage/medication-management/components/MedicationManagementTipCard", () => ({
  MedicationManagementTipCard: () => null,
}));
jest.mock(
  "@/features/manage/medication-management/components/MedicationPrescriptionGroupCard",
  () => ({ MedicationPrescriptionGroupCard: () => mockGroup() }),
);
jest.mock("@/features/notification/list/useNotificationsViewModel", () => ({
  useNotificationsViewModel: () => mockNotifications,
}));
jest.mock("@/features/notification/list/components/NotificationCard", () => ({
  NotificationCard: () => mockCard(),
}));
jest.mock("@/features/notification/list/components/NotificationHeader", () => ({
  NotificationHeader: () => null,
}));
it("처방전 50건 중 제목 초안 한 글자 변경 시 카드 호출을 센다", () => {
  const view = render(<MedicationManagementTab />);
  const initial = mockGroup.mock.calls.length;
  mockManagement.prescriptionTitleDraft = "약";
  view.rerender(<MedicationManagementTab />);
  expect(initial).toBeGreaterThan(0);
  expect(mockGroup.mock.calls.length - initial).toBe(1);
  console.log("management mount/update", initial, mockGroup.mock.calls.length - initial);
});
it("알림 20건 중 헤더 숫자 변경 시 카드 호출을 센다", () => {
  const view = render(<NotificationsScreen />);
  const initial = mockCard.mock.calls.length;
  mockNotifications.unreadCount--;
  view.rerender(<NotificationsScreen />);
  expect(initial).toBeGreaterThan(0);
  expect(mockCard.mock.calls.length - initial).toBe(0);
  console.log("notifications mount/update", initial, mockCard.mock.calls.length - initial);
  mockNotifications.items = mockNotifications.items.map((item, index) =>
    index === 0 ? { ...item, isRead: true } : item,
  );
  view.rerender(<NotificationsScreen />);
  expect(mockCard.mock.calls.length - initial).toBe(1);
});
