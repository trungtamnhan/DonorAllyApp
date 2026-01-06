import { View } from "react-native";
import { Stack } from "expo-router";
import { useTheme } from "@/hooks/useTheme";

export default function MessagesLayout() {
  const { colors, isDark } = useTheme();
  const backgroundColor = colors.background;

  return (
    <View style={{ flex: 1, backgroundColor }}>
      <Stack
        screenOptions={{
          animation: "slide_from_right",
          animationDuration: 200,
          gestureEnabled: true,
          gestureDirection: "horizontal",
          contentStyle: {
            backgroundColor,
          },
        }}
      >
        <Stack.Screen
          name="index"
          options={{
            title: "Messages",
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="compose"
          options={{
            headerShown: false,
            presentation: "modal",
            animation: "slide_from_bottom",
          }}
        />
        <Stack.Screen
          name="[personId]"
          options={{
            headerShown: false,
            animation: "slide_from_right",
          }}
        />
      </Stack>
    </View>
  );
}
