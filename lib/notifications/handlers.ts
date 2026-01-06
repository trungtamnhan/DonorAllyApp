import * as Notifications from "expo-notifications";
import { router } from "expo-router";

export interface NotificationData {
  type: "task_reminder" | "follow_up" | "meeting" | "general";
  taskId?: string;
  personId?: string;
  screen?: string;
}

// Handle notification received while app is foregrounded
export function addNotificationReceivedListener(
  callback: (notification: Notifications.Notification) => void
) {
  return Notifications.addNotificationReceivedListener(callback);
}

// Handle notification tapped (user interaction)
export function addNotificationResponseReceivedListener() {
  return Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as NotificationData;

    console.log("Notification tapped:", data);

    // Navigate based on notification type
    if (data.personId) {
      router.push(`/people/${data.personId}`);
    } else if (data.taskId) {
      router.push("/(tabs)/tasks");
    } else if (data.screen) {
      router.push(data.screen as any);
    }
  });
}

// Get the last notification response (for cold start handling)
export async function getLastNotificationResponse() {
  return await Notifications.getLastNotificationResponseAsync();
}

// Handle notification that launched the app
export async function handleInitialNotification() {
  const response = await getLastNotificationResponse();
  if (response) {
    const data = response.notification.request.content.data as NotificationData;

    // Small delay to ensure navigation is ready
    setTimeout(() => {
      if (data.personId) {
        router.push(`/people/${data.personId}`);
      } else if (data.taskId) {
        router.push("/(tabs)/tasks");
      } else if (data.screen) {
        router.push(data.screen as any);
      }
    }, 500);
  }
}

// Schedule a local notification (for testing)
export async function scheduleLocalNotification(
  title: string,
  body: string,
  data: NotificationData,
  delaySeconds: number = 5
) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data,
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: delaySeconds,
    },
  });
}

// Cancel all scheduled notifications
export async function cancelAllNotifications() {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

// Get badge count
export async function getBadgeCount(): Promise<number> {
  return await Notifications.getBadgeCountAsync();
}

// Set badge count
export async function setBadgeCount(count: number) {
  await Notifications.setBadgeCountAsync(count);
}
