const tintColorLight = "#007aff";
const tintColorDark = "#0a84ff";

export default {
  light: {
    // Core
    text: "#000",
    textSecondary: "#8e8e93",
    textTertiary: "#c7c7cc",
    background: "#fff",
    backgroundSecondary: "#f2f2f7",
    tint: tintColorLight,

    // Tab bar
    tabIconDefault: "#8e8e93",
    tabIconSelected: tintColorLight,

    // Components
    card: "#fff",
    cardBorder: "#e5e5ea",
    separator: "#c6c6c8",
    searchBar: "#e5e5ea",
    inputBackground: "#f2f2f7",

    // Messages
    messageBubbleOutbound: "#007aff",
    messageBubbleInbound: "#e5e5ea",
    messageTextOutbound: "#fff",
    messageTextInbound: "#000",

    // Status
    unreadDot: "#007aff",
    success: "#34c759",
    warning: "#ff9500",
    error: "#ff3b30",

    // Avatar
    avatarBackground: "#c7c7cc",
    avatarText: "#fff",
    avatarAccent: "#e0e7ff",
    avatarAccentText: "#4f46e5",
  },
  dark: {
    // Core
    text: "#fff",
    textSecondary: "#8e8e93",
    textTertiary: "#48484a",
    background: "#000",
    backgroundSecondary: "#1c1c1e",
    tint: tintColorDark,

    // Tab bar
    tabIconDefault: "#8e8e93",
    tabIconSelected: tintColorDark,

    // Components
    card: "#1c1c1e",
    cardBorder: "#38383a",
    separator: "#38383a",
    searchBar: "#1c1c1e",
    inputBackground: "#1c1c1e",

    // Messages
    messageBubbleOutbound: "#0a84ff",
    messageBubbleInbound: "#2c2c2e",
    messageTextOutbound: "#fff",
    messageTextInbound: "#fff",

    // Status
    unreadDot: "#0a84ff",
    success: "#30d158",
    warning: "#ff9f0a",
    error: "#ff453a",

    // Avatar
    avatarBackground: "#48484a",
    avatarText: "#fff",
    avatarAccent: "#3a3a5c",
    avatarAccentText: "#818cf8",
  },
};

// Type for accessing colors
export type ColorScheme = "light" | "dark";
export type ThemeColors = typeof import("./Colors").default.light;
