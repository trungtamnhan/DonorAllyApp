import { useColorScheme } from "react-native";
import Colors from "@/constants/Colors";
import { useThemeStore, ThemePreference } from "@/stores/theme-store";

export function useTheme() {
  const systemColorScheme = useColorScheme();
  const { preference, setPreference } = useThemeStore();

  // Determine actual color scheme based on preference
  let colorScheme: "light" | "dark";
  if (preference === "auto") {
    colorScheme = systemColorScheme ?? "light";
  } else {
    colorScheme = preference;
  }

  const isDark = colorScheme === "dark";
  const colors = Colors[colorScheme];

  return {
    colors,
    isDark,
    colorScheme,
    preference,
    setPreference,
  };
}
