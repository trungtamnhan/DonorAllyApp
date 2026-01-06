import { useMemo, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Alert, Linking, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { Link2, Copy, Check, Users, ChevronLeft, ChevronRight, Bell, Globe, HelpCircle, Info, LogOut, Sun, Moon, Smartphone } from "lucide-react-native";
import * as Clipboard from "expo-clipboard";
import { useAuthStore } from "@/stores/auth-store";
import { useTheme } from "@/hooks/useTheme";

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile, organization, signOut } = useAuthStore();
  const { colors, isDark, preference, setPreference } = useTheme();
  const [copiedPortalLink, setCopiedPortalLink] = useState(false);

  // Dynamic styles based on theme
  const themedStyles = useMemo(() => ({
    container: { backgroundColor: isDark ? "#000" : "#f2f2f7" },
    header: { backgroundColor: colors.background },
    headerTitle: { color: colors.text },
    profileCard: {
      backgroundColor: isDark ? "#1c1c1e" : "#fff",
    },
    avatar: { backgroundColor: colors.avatarAccent },
    avatarText: { color: colors.avatarAccentText },
    name: { color: colors.text },
    email: { color: colors.textSecondary },
    orgBadge: { backgroundColor: isDark ? "#2c2c2e" : "#f1f5f9" },
    orgText: { color: colors.textSecondary },
    sectionLabel: { color: colors.textSecondary },
    settingsCard: {
      backgroundColor: isDark ? "#1c1c1e" : "#fff",
    },
    settingsItemText: { color: colors.text },
    settingsItemSubtext: { color: colors.textSecondary },
    iconBg: { backgroundColor: isDark ? "#2c2c2e" : "#f1f5f9" },
    chevronColor: isDark ? "#48484a" : "#c7c7cc",
    separator: { backgroundColor: isDark ? "#38383a" : "#e5e5ea" },
    themeOptionActive: { backgroundColor: isDark ? "#3a3a3c" : "#e5e5ea" },
    themeOptionText: { color: colors.text },
  }), [colors, isDark]);

  const handleOpenWebDashboard = () => {
    Linking.openURL(process.env.EXPO_PUBLIC_API_URL || "https://donorally.vercel.app");
  };

  const handleCopyDonationPortalLink = async () => {
    const portalLink = `${process.env.EXPO_PUBLIC_API_URL || "https://donorally.vercel.app"}/donate/${organization?.id || ""}`;
    await Clipboard.setStringAsync(portalLink);
    setCopiedPortalLink(true);
    setTimeout(() => setCopiedPortalLink(false), 2000);
  };

  const handleSignOut = () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: () => signOut(),
      },
    ]);
  };

  const SettingsItem = ({
    icon,
    iconBg,
    label,
    sublabel,
    onPress,
    rightElement,
    showChevron = true,
    isLast = false,
  }: {
    icon: React.ReactNode;
    iconBg: string;
    label: string;
    sublabel?: string;
    onPress?: () => void;
    rightElement?: React.ReactNode;
    showChevron?: boolean;
    isLast?: boolean;
  }) => (
    <TouchableOpacity
      style={[styles.settingsItem, !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: themedStyles.separator.backgroundColor }]}
      onPress={onPress}
      activeOpacity={0.6}
    >
      <View style={[styles.settingsIconContainer, { backgroundColor: iconBg }]}>
        {icon}
      </View>
      <View style={styles.settingsItemContent}>
        <Text style={[styles.settingsItemText, themedStyles.settingsItemText]}>{label}</Text>
        {sublabel && <Text style={[styles.settingsItemSubtext, themedStyles.settingsItemSubtext]}>{sublabel}</Text>}
      </View>
      {rightElement || (showChevron && <ChevronRight size={20} color={themedStyles.chevronColor} />)}
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, themedStyles.container]}>
      {/* Header */}
      <View style={[styles.header, themedStyles.header, { paddingTop: insets.top }]}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <ChevronLeft size={28} color="#007aff" />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, themedStyles.headerTitle]}>Settings</Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 60 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Card */}
        <View style={[styles.profileCard, themedStyles.profileCard]}>
          <View style={[styles.avatar, themedStyles.avatar]}>
            <Text style={[styles.avatarText, themedStyles.avatarText]}>
              {profile?.full_name?.split(" ").map((n) => n[0]).join("") || "?"}
            </Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={[styles.name, themedStyles.name]}>{profile?.full_name || "User"}</Text>
            <Text style={[styles.email, themedStyles.email]}>{profile?.email}</Text>
            {organization && (
              <View style={[styles.orgBadge, themedStyles.orgBadge]}>
                <Text style={[styles.orgText, themedStyles.orgText]}>{organization.name}</Text>
              </View>
            )}
          </View>
        </View>

        {/* Appearance */}
        <Text style={[styles.sectionLabel, themedStyles.sectionLabel]}>APPEARANCE</Text>
        <View style={[styles.settingsCard, themedStyles.settingsCard]}>
          <View style={styles.themeSelector}>
            <TouchableOpacity
              style={[
                styles.themeOption,
                preference === "auto" && themedStyles.themeOptionActive,
              ]}
              onPress={() => setPreference("auto")}
              activeOpacity={0.7}
            >
              <Smartphone size={20} color={preference === "auto" ? colors.tint : colors.textSecondary} />
              <Text style={[styles.themeOptionText, themedStyles.themeOptionText, preference === "auto" && { color: colors.tint }]}>Auto</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.themeOption,
                preference === "light" && themedStyles.themeOptionActive,
              ]}
              onPress={() => setPreference("light")}
              activeOpacity={0.7}
            >
              <Sun size={20} color={preference === "light" ? colors.tint : colors.textSecondary} />
              <Text style={[styles.themeOptionText, themedStyles.themeOptionText, preference === "light" && { color: colors.tint }]}>Light</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.themeOption,
                preference === "dark" && themedStyles.themeOptionActive,
              ]}
              onPress={() => setPreference("dark")}
              activeOpacity={0.7}
            >
              <Moon size={20} color={preference === "dark" ? colors.tint : colors.textSecondary} />
              <Text style={[styles.themeOptionText, themedStyles.themeOptionText, preference === "dark" && { color: colors.tint }]}>Dark</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* General Settings */}
        <Text style={[styles.sectionLabel, themedStyles.sectionLabel]}>GENERAL</Text>
        <View style={[styles.settingsCard, themedStyles.settingsCard]}>
          <SettingsItem
            icon={<Bell size={18} color="#fff" />}
            iconBg="#ff3b30"
            label="Notifications"
            onPress={() => router.push("/notifications")}
          />
          <SettingsItem
            icon={<Users size={18} color="#fff" />}
            iconBg="#007aff"
            label="Sync Contacts"
            sublabel="Import from your phone"
            onPress={() => router.push("/(tabs)/contact-sync")}
            isLast
          />
        </View>

        {/* Tools */}
        <Text style={[styles.sectionLabel, themedStyles.sectionLabel]}>TOOLS</Text>
        <View style={[styles.settingsCard, themedStyles.settingsCard]}>
          <SettingsItem
            icon={<Globe size={18} color="#fff" />}
            iconBg="#34c759"
            label="Open Web Dashboard"
            onPress={handleOpenWebDashboard}
          />
          <SettingsItem
            icon={<Link2 size={18} color="#fff" />}
            iconBg="#af52de"
            label="Copy Donation Portal Link"
            onPress={handleCopyDonationPortalLink}
            showChevron={false}
            rightElement={
              copiedPortalLink ? (
                <View style={styles.copiedBadge}>
                  <Check size={16} color="#34c759" />
                </View>
              ) : (
                <Copy size={18} color={themedStyles.chevronColor} />
              )
            }
            isLast
          />
        </View>

        {/* Support */}
        <Text style={[styles.sectionLabel, themedStyles.sectionLabel]}>SUPPORT</Text>
        <View style={[styles.settingsCard, themedStyles.settingsCard]}>
          <SettingsItem
            icon={<HelpCircle size={18} color="#fff" />}
            iconBg="#ff9500"
            label="Help & Support"
          />
          <SettingsItem
            icon={<Info size={18} color="#fff" />}
            iconBg="#5856d6"
            label="About"
            rightElement={<Text style={[styles.versionText, themedStyles.settingsItemSubtext]}>v1.0.0</Text>}
            showChevron={false}
            isLast
          />
        </View>

        {/* Sign Out */}
        <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut} activeOpacity={0.6}>
          <LogOut size={18} color="#ff3b30" />
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#c6c6c8",
  },
  backButton: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "600",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: {
    fontSize: 22,
    fontWeight: "600",
  },
  profileInfo: {
    marginLeft: 14,
    flex: 1,
  },
  name: {
    fontSize: 18,
    fontWeight: "600",
  },
  email: {
    fontSize: 14,
    marginTop: 2,
  },
  orgBadge: {
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: "flex-start",
  },
  orgText: {
    fontSize: 12,
    fontWeight: "500",
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: "500",
    marginBottom: 8,
    marginLeft: 16,
    letterSpacing: 0.5,
  },
  settingsCard: {
    borderRadius: 12,
    marginBottom: 24,
    overflow: "hidden",
  },
  settingsItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    paddingRight: 16,
  },
  settingsIconContainer: {
    width: 30,
    height: 30,
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
  },
  settingsItemContent: {
    flex: 1,
    marginLeft: 12,
  },
  settingsItemText: {
    fontSize: 16,
  },
  settingsItemSubtext: {
    fontSize: 13,
    marginTop: 1,
  },
  versionText: {
    fontSize: 15,
  },
  copiedBadge: {
    flexDirection: "row",
    alignItems: "center",
  },
  signOutButton: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    paddingVertical: 14,
    marginTop: 8,
  },
  signOutText: {
    fontSize: 16,
    fontWeight: "500",
    color: "#ff3b30",
  },
  themeSelector: {
    flexDirection: "row",
    padding: 8,
    gap: 8,
  },
  themeOption: {
    flex: 1,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 10,
    gap: 6,
  },
  themeOptionText: {
    fontSize: 13,
    fontWeight: "500",
  },
});
