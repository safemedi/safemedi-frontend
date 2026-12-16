import { memo, useCallback } from "react";
import { FlatList, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, YStack } from "tamagui";
import type { NotificationItem } from "@/api/types";
import { PillButton } from "@/components/ui/PillButton";
import { ScreenLoadingView } from "@/components/ui/ScreenLoadingView";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { palette } from "@/constants/design-tokens";
import { useScreenBottomPadding } from "@/hooks/useScreenBottomPadding";
import { formatNotificationRelativeTime } from "@/utils/format-relative-time";
import { NotificationCard } from "./components/NotificationCard";
import { NotificationHeader } from "./components/NotificationHeader";
import { useNotificationsViewModel } from "./useNotificationsViewModel";

const MemoCard = memo(NotificationCard);
const keyExtractor = (item: NotificationItem) => String(item.notificationId);
function Separator() {
  return <YStack height={10} />;
}

export function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const bottomPadding = useScreenBottomPadding(24);
  const viewModel = useNotificationsViewModel();

  const { handlePressNotification } = viewModel;
  const renderItem = useCallback(
    ({ item }: { item: NotificationItem }) => (
      <MemoCard
        item={item}
        onPress={handlePressNotification}
        timeLabel={formatNotificationRelativeTime(item.createdAt)}
      />
    ),
    [handlePressNotification],
  );

  if (viewModel.isLoading) {
    return (
      <ScreenLoadingView accessibilityLabel="알림 로딩 중" message="알림을 불러오는 중입니다." />
    );
  }

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 14, paddingBottom: bottomPadding },
      ]}
      data={viewModel.items}
      keyExtractor={keyExtractor}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={
        <YStack gap={14} style={styles.headerSection}>
          <NotificationHeader
            unreadCount={viewModel.unreadCount}
            onPressBack={viewModel.handlePressBack}
            onPressMarkAllRead={viewModel.handlePressMarkAllRead}
            isMarkAllReadDisabled={viewModel.unreadCount === 0 || viewModel.isMarkAllReadPending}
          />

          {viewModel.isError ? (
            <YStack style={styles.feedbackBox} gap={10}>
              <Text style={styles.feedbackText}>알림을 불러오지 못했습니다.</Text>
              <PillButton variant="outline" onPress={() => viewModel.refetch()} flex={0}>
                <Text style={styles.retryText}>다시 시도</Text>
              </PillButton>
            </YStack>
          ) : null}
        </YStack>
      }
      renderItem={renderItem}
      ItemSeparatorComponent={Separator}
      ListEmptyComponent={
        !viewModel.isLoading && !viewModel.isError ? (
          <SurfaceCard style={styles.emptyCard}>
            <Text style={styles.emptyText}>받은 알림이 없습니다.</Text>
          </SurfaceCard>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 14,
  },
  headerSection: {
    marginBottom: 14,
  },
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
  emptyCard: {
    padding: 24,
    alignItems: "center",
  },
  emptyText: {
    color: palette.icon,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "500",
  },
});
