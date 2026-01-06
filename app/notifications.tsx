import { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  ActivityIndicator,
  Alert,
  TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { supabase } from "@/lib/supabase/client";
import { registerForPushNotifications, savePushToken } from "@/lib/notifications/push-token";

interface NotificationPreferences {
  push_notifications_enabled: boolean;
  push_reminder_1_hour: boolean;
  push_reminder_1_day: boolean;
  push_reminder_3_days: boolean;
}

export default function NotificationsScreen() {
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [preferences, setPreferences] = useState<NotificationPreferences>({
    push_notifications_enabled: true,
    push_reminder_1_hour: true,
    push_reminder_1_day: true,
    push_reminder_3_days: true,
  });

  useEffect(() => {
    loadPreferences();
  }, []);

  const loadPreferences = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("push_notifications_enabled, push_reminder_1_hour, push_reminder_1_day, push_reminder_3_days")
        .eq("id", user.id)
        .single();

      if (error) throw error;

      if (profile) {
        setPreferences({
          push_notifications_enabled: profile.push_notifications_enabled ?? true,
          push_reminder_1_hour: profile.push_reminder_1_hour ?? true,
          push_reminder_1_day: profile.push_reminder_1_day ?? true,
          push_reminder_3_days: profile.push_reminder_3_days ?? true,
        });
      }

      // Check if we have a push token registered
      const { data: tokens } = await supabase
        .from("push_notification_tokens")
        .select("expo_push_token")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .limit(1);

      if (tokens && tokens.length > 0) {
        setPushToken(tokens[0].expo_push_token);
      }
    } catch (error) {
      console.error("Error loading preferences:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const updatePreference = async (key: keyof NotificationPreferences, value: boolean) => {
    setPreferences((prev) => ({ ...prev, [key]: value }));

    setIsSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { error } = await supabase
        .from("profiles")
        .update({ [key]: value })
        .eq("id", user.id);

      if (error) throw error;

      // If enabling push notifications and no token, register for push
      if (key === "push_notifications_enabled" && value && !pushToken) {
        const token = await registerForPushNotifications();
        if (token) {
          setPushToken(token);
        }
      }
    } catch (error) {
      console.error("Error updating preference:", error);
      // Revert on error
      setPreferences((prev) => ({ ...prev, [key]: !value }));
      Alert.alert("Error", "Failed to update notification preferences");
    } finally {
      setIsSaving(false);
    }
  };

  const handleRegisterPush = async () => {
    setIsSaving(true);
    try {
      const token = await registerForPushNotifications();
      if (token) {
        const saved = await savePushToken(token);
        if (saved) {
          setPushToken(token);
          Alert.alert("Success", "Push notifications are now enabled!");
        } else {
          Alert.alert("Error", "Failed to save notification settings");
        }
      } else {
        Alert.alert(
          "Permission Required",
          "Please enable notifications in your device settings to receive task reminders."
        );
      }
    } catch (error) {
      console.error("Error registering push:", error);
      Alert.alert("Error", "Failed to enable push notifications");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container} edges={["bottom"]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3b82f6" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <ScrollView style={styles.scrollView}>
        {/* Push Notifications Status */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Push Notifications</Text>
          <View style={styles.card}>
            <View style={styles.settingRow}>
              <View style={styles.settingInfo}>
                <Text style={styles.settingLabel}>Enable Push Notifications</Text>
                <Text style={styles.settingDescription}>
                  Receive reminders about upcoming tasks
                </Text>
              </View>
              <Switch
                value={preferences.push_notifications_enabled}
                onValueChange={(value) => updatePreference("push_notifications_enabled", value)}
                trackColor={{ false: "#e2e8f0", true: "#3b82f6" }}
                thumbColor="#fff"
              />
            </View>

            {!pushToken && preferences.push_notifications_enabled && (
              <TouchableOpacity
                style={styles.registerButton}
                onPress={handleRegisterPush}
                disabled={isSaving}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color="#3b82f6" />
                ) : (
                  <>
                    <FontAwesome name="bell" size={16} color="#3b82f6" />
                    <Text style={styles.registerButtonText}>
                      Enable on this device
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            )}

            {pushToken && (
              <View style={styles.registeredStatus}>
                <FontAwesome name="check-circle" size={16} color="#22c55e" />
                <Text style={styles.registeredText}>
                  This device is registered for notifications
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Reminder Preferences */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Task Reminders</Text>
          <Text style={styles.sectionDescription}>
            Choose when to receive reminders for upcoming tasks
          </Text>
          <View style={styles.card}>
            <View style={[styles.settingRow, styles.settingRowBorder]}>
              <View style={styles.settingInfo}>
                <Text style={styles.settingLabel}>1 Hour Before</Text>
                <Text style={styles.settingDescription}>
                  Quick reminder before a task is due
                </Text>
              </View>
              <Switch
                value={preferences.push_reminder_1_hour}
                onValueChange={(value) => updatePreference("push_reminder_1_hour", value)}
                trackColor={{ false: "#e2e8f0", true: "#3b82f6" }}
                thumbColor="#fff"
                disabled={!preferences.push_notifications_enabled}
              />
            </View>

            <View style={[styles.settingRow, styles.settingRowBorder]}>
              <View style={styles.settingInfo}>
                <Text style={styles.settingLabel}>1 Day Before</Text>
                <Text style={styles.settingDescription}>
                  Prepare for tomorrow's tasks
                </Text>
              </View>
              <Switch
                value={preferences.push_reminder_1_day}
                onValueChange={(value) => updatePreference("push_reminder_1_day", value)}
                trackColor={{ false: "#e2e8f0", true: "#3b82f6" }}
                thumbColor="#fff"
                disabled={!preferences.push_notifications_enabled}
              />
            </View>

            <View style={styles.settingRow}>
              <View style={styles.settingInfo}>
                <Text style={styles.settingLabel}>3 Days Before</Text>
                <Text style={styles.settingDescription}>
                  Plan ahead for upcoming tasks
                </Text>
              </View>
              <Switch
                value={preferences.push_reminder_3_days}
                onValueChange={(value) => updatePreference("push_reminder_3_days", value)}
                trackColor={{ false: "#e2e8f0", true: "#3b82f6" }}
                thumbColor="#fff"
                disabled={!preferences.push_notifications_enabled}
              />
            </View>
          </View>
        </View>

        {/* Info Section */}
        <View style={styles.section}>
          <View style={styles.infoCard}>
            <FontAwesome name="info-circle" size={20} color="#64748b" />
            <Text style={styles.infoText}>
              Push notifications help you stay on top of your tasks and never miss a follow-up
              with your prospects and supporters.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  scrollView: {
    flex: 1,
  },
  section: {
    padding: 16,
    paddingBottom: 0,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1e293b",
    marginBottom: 8,
  },
  sectionDescription: {
    fontSize: 14,
    color: "#64748b",
    marginBottom: 12,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    overflow: "hidden",
  },
  settingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
  },
  settingRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  settingInfo: {
    flex: 1,
    marginRight: 12,
  },
  settingLabel: {
    fontSize: 16,
    fontWeight: "500",
    color: "#1e293b",
  },
  settingDescription: {
    fontSize: 13,
    color: "#64748b",
    marginTop: 2,
  },
  registerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    margin: 16,
    marginTop: 0,
    padding: 12,
    backgroundColor: "#eff6ff",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#bfdbfe",
  },
  registerButtonText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#3b82f6",
  },
  registeredStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    marginHorizontal: 16,
    marginBottom: 16,
    backgroundColor: "#f0fdf4",
    borderRadius: 8,
  },
  registeredText: {
    fontSize: 13,
    color: "#16a34a",
  },
  infoCard: {
    flexDirection: "row",
    gap: 12,
    padding: 16,
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    color: "#64748b",
    lineHeight: 20,
  },
});
