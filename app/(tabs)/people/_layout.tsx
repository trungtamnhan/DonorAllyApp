import { View } from "react-native";
import { Stack } from "expo-router";
import { useTheme } from "@/hooks/useTheme";

export default function PeopleLayout() {
  const { colors, isDark } = useTheme();
  const backgroundColor = isDark ? "#000" : "#f8fafc";

  return (
    <View style={{ flex: 1, backgroundColor }}>
      <Stack
        screenOptions={{
          headerStyle: {
            backgroundColor: colors.background,
          },
          headerTintColor: colors.tint,
          headerTitleStyle: {
            color: colors.text,
          },
          headerShadowVisible: false,
          headerBackTitleVisible: false,
          contentStyle: {
            backgroundColor,
          },
          animation: "slide_from_right",
          animationDuration: 200,
          gestureEnabled: true,
          gestureDirection: "horizontal",
        }}
      >
        <Stack.Screen
          name="index"
          options={{
            title: "People",
            headerShown: true,
          }}
        />
        <Stack.Screen
          name="[id]"
          options={{
            title: "",
            headerTransparent: true,
            animation: "slide_from_right",
          }}
        />
      </Stack>
    </View>
  );
}
