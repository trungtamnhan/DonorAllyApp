import React from "react";
import { TouchableOpacity, View, Text, StyleSheet } from "react-native";
import { DollarSign, Users, Zap, ListTodo, MessageSquare } from "lucide-react-native";
import { Tabs, useRouter } from "expo-router";

import Colors from "@/constants/Colors";
import { useColorScheme } from "@/components/useColorScheme";
import { useAuthStore } from "@/stores/auth-store";
import { useTheme } from "@/hooks/useTheme";

function ProfileButton() {
  const router = useRouter();
  const { profile } = useAuthStore();
  const { colors } = useTheme();

  const initials = profile?.full_name
    ?.split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase() || "?";

  return (
    <TouchableOpacity
      style={styles.profileButton}
      onPress={() => router.push("/(tabs)/settings")}
    >
      <View style={[styles.profileAvatar, { backgroundColor: colors.avatarAccent }]}>
        <Text style={[styles.profileAvatarText, { color: colors.avatarAccentText }]}>{initials}</Text>
      </View>
    </TouchableOpacity>
  );
}

// Custom AI Assistant tab icon - always filled
function AssistantTabIcon({ focused, color }: { focused: boolean; color: string }) {
  return (
    <Zap
      size={24}
      color={color}
      strokeWidth={2}
      fill={color}
    />
  );
}

const styles = StyleSheet.create({
  profileButton: {
    marginRight: 16,
  },
  profileAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#e0e7ff",
    justifyContent: "center",
    alignItems: "center",
  },
  profileAvatarText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#4f46e5",
  },
});

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const { colors, isDark } = useTheme();

  const sceneBackground = isDark ? "#000" : "#f8fafc";

  return (
    <View style={{ flex: 1, backgroundColor: sceneBackground }}>
      <Tabs
      sceneContainerStyle={{
        backgroundColor: sceneBackground,
      }}
      screenOptions={{
        tabBarActiveTintColor: colors.tint,
        tabBarInactiveTintColor: colors.tabIconDefault,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: isDark ? "#1c1c1e" : "#f8f8f8",
          borderTopColor: isDark ? "#38383a" : "#d1d1d6",
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "500",
        },
        headerStyle: {
          backgroundColor: colors.background,
        },
        headerTintColor: colors.text,
        headerShown: true,
        animation: "shift",
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Support",
          tabBarIcon: ({ color }) => <DollarSign size={24} color={color} strokeWidth={2} />,
          headerRight: () => <ProfileButton />,
        }}
      />
      <Tabs.Screen
        name="people"
        options={{
          title: "People",
          tabBarIcon: ({ color }) => <Users size={24} color={color} strokeWidth={2} />,
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="assistant"
        options={{
          title: "Assistant",
          tabBarIcon: ({ focused, color }) => <AssistantTabIcon focused={focused} color={color} />,
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="tasks"
        options={{
          title: "Tasks",
          tabBarIcon: ({ color }) => <ListTodo size={24} color={color} strokeWidth={2} />,
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: "Messages",
          tabBarIcon: ({ color }) => <MessageSquare size={24} color={color} strokeWidth={2} />,
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="pipeline"
        options={{
          href: null, // Hide from tab bar - desktop only
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          href: null, // Hidden from tab bar - accessed via profile button
          headerShown: false,
        }}
      />
      <Tabs.Screen
        name="contact-sync"
        options={{
          href: null, // Hidden from tab bar - accessed via settings
          headerShown: false,
        }}
      />
    </Tabs>
    </View>
  );
}
