import { act, waitFor } from "@testing-library/react-native";
import { apiPaths as paths } from "@/api/paths";
import { queryKeys } from "@/api/query-keys";
import { useNotificationsViewModel } from "@/features/notification/list/useNotificationsViewModel";
import { useSessionStore } from "@/stores/sessionStore";
import { requestsFor, respond } from "@/tests/test-utils/integration/http";
import { renderViewModel } from "@/tests/test-utils/integration/render";

beforeEach(() => useSessionStore.getState().setAccessToken("token"));
it("알림을 누르면 읽음 상태와 미확인 개수를 갱신한다", async () => {
  const list = `${paths.notifications}?page=0&size=20`;
  const item = { notificationId: 7, isRead: false, targetType: "REPORT" };
  respond("GET", list, { body: { content: [item] } });
  respond("GET", paths.notificationsUnreadCount, { body: { unreadCount: 1 } });
  const { client, result } = renderViewModel(useNotificationsViewModel);
  await waitFor(() => expect(result.current.unreadCount).toBe(1));
  await waitFor(() => expect(result.current.items).toHaveLength(1));
  respond("PATCH", paths.notificationRead(7), { body: {} });
  respond("GET", list, { body: { content: [{ ...item, isRead: true }] } });
  respond("GET", paths.notificationsUnreadCount, { body: { unreadCount: 0 } });
  act(() => result.current.handlePressNotification(result.current.items[0]));
  await waitFor(() => {
    expect(requestsFor("PATCH", paths.notificationRead(7))).toHaveLength(1);
    expect(requestsFor("GET", list)).toHaveLength(2);
    expect(requestsFor("GET", paths.notificationsUnreadCount)).toHaveLength(2);
    expect(client.isMutating()).toBe(0);
    expect(result.current.items[0].isRead).toBe(true);
    expect(result.current.unreadCount).toBe(0);
  });
  expect(client.getQueryData(queryKeys.notification.unreadCount)).toEqual({ unreadCount: 0 });
});
