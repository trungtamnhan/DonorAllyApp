import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { router } from "expo-router";
import { supabase } from "@/lib/supabase/client";

// Configure how notifications appear when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

// Handle notification responses (when user taps notification)
export function setupNotificationResponseListener() {
  const subscription = Notifications.addNotificationResponseReceivedListener(
    (response) => {
      const data = response.notification.request.content.data;

      if (data?.type === "incoming_message" && data?.personId) {
        // Navigate to the conversation
        router.push(`/(tabs)/messages/${data.personId}`);
      } else if (data?.type === "task_reminder" && data?.taskId) {
        // Navigate to tasks
        router.push("/(tabs)/tasks");
      }
    }
  );

  return subscription;
}

export async function registerForPushNotifications(): Promise<string | null> {
  let token: string | null = null;

  // Must be a physical device
  if (!Device.isDevice) {
    console.log("Push notifications require a physical device");
    return null;
  }

  // Check Android-specific settings
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "default",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#3b82f6",
    });
  }

  // Check permissions
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== "granted") {
    console.log("Push notification permission denied");
    return null;
  }

  // Get the Expo push token
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;

    // In Expo Go without a project ID, skip push token registration
    if (!projectId) {
      console.log("Push notifications require EAS project ID - skipping in Expo Go");
      return null;
    }

    const pushTokenResponse = await Notifications.getExpoPushTokenAsync({
      projectId,
    });
    token = pushTokenResponse.data;
    console.log("Expo push token:", token);
  } catch (error) {
    // Gracefully handle errors in Expo Go
    console.log("Push notification setup skipped:", (error as Error).message);
    return null;
  }

  return token;
}

export async function savePushToken(token: string): Promise<boolean> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      console.log("No authenticated user for push token");
      return false;
    }

    // Get user's organization
    const { data: profile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!profile?.organization_id) {
      console.log("No organization found for user");
      return false;
    }

    // Upsert the push token
    const { error } = await supabase.from("push_notification_tokens").upsert(
      {
        user_id: user.id,
        organization_id: profile.organization_id,
        expo_push_token: token,
        platform: Platform.OS,
        device_id: Device.deviceName || "unknown",
        is_active: true,
      },
      {
        onConflict: "user_id,expo_push_token",
      }
    );

    if (error) {
      console.error("Error saving push token:", error);
      return false;
    }

    console.log("Push token saved successfully");
    return true;
  } catch (error) {
    console.error("Error in savePushToken:", error);
    return false;
  }
}

export async function removePushToken(token: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from("push_notification_tokens")
      .update({ is_active: false })
      .eq("expo_push_token", token);

    if (error) {
      console.error("Error removing push token:", error);
      return false;
    }

    return true;
  } catch (error) {
    console.error("Error in removePushToken:", error);
    return false;
  }
}

export async function initializePushNotifications(): Promise<() => void> {
  // Set up notification response listener
  const subscription = setupNotificationResponseListener();

  // Register for push notifications and save token
  const token = await registerForPushNotifications();
  if (token) {
    await savePushToken(token);
  }

  // Return cleanup function
  return () => {
    subscription.remove();
  };
}
