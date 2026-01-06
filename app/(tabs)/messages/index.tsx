import { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { SquarePen } from "lucide-react-native";
import { supabase } from "@/lib/supabase/client";
import { SMSMessage, Person } from "@/types/database";
import { useTheme } from "@/hooks/useTheme";

interface ConversationPreview {
  person_id: string;
  person: Pick<Person, "id" | "first_name" | "last_name" | "phone" | "profile_image_url"> | null;
  last_message: SMSMessage;
  unread_count: number;
}

export default function MessagesScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const [conversations, setConversations] = useState<ConversationPreview[]>([]);
  const [filteredConversations, setFilteredConversations] = useState<ConversationPreview[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Dynamic styles based on theme
  const themedStyles = useMemo(() => ({
    container: { backgroundColor: colors.background },
    header: { backgroundColor: colors.background },
    title: { color: colors.text },
    editButtonText: { color: colors.tint },
    searchContainer: { backgroundColor: colors.background },
    searchBar: { backgroundColor: colors.searchBar },
    conversationRow: { backgroundColor: colors.background },
    personName: { color: colors.text },
    timestamp: { color: colors.textSecondary },
    unreadTimestamp: { color: colors.tint },
    messagePreview: { color: colors.textSecondary },
    unreadPreview: { color: isDark ? "#ebebf5" : "#3c3c43" },
    avatarPlaceholder: { backgroundColor: colors.avatarBackground },
    avatarText: { color: colors.avatarText },
    unreadDot: { backgroundColor: colors.unreadDot },
    separator: { borderBottomColor: colors.separator },
    chevron: { color: isDark ? "#48484a" : "#c7c7cc" },
    emptyTitle: { color: colors.text },
    emptyText: { color: colors.textSecondary },
  }), [colors, isDark]);

  const fetchConversations = useCallback(async (refresh = false) => {
    if (refresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }

    try {
      // Get all messages grouped by person, with most recent first
      const { data: messages, error } = await supabase
        .from("sms_messages")
        .select("*, person:people(id, first_name, last_name, phone, profile_image_url)")
        .not("person_id", "is", null)
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Error fetching messages:", error);
        return;
      }

      // Group by person_id and get latest message + unread count
      const conversationMap = new Map<string, ConversationPreview>();

      for (const message of messages || []) {
        if (!message.person_id) continue;

        if (!conversationMap.has(message.person_id)) {
          conversationMap.set(message.person_id, {
            person_id: message.person_id,
            person: message.person,
            last_message: message,
            unread_count: 0,
          });
        }

        // Count unread inbound messages
        if (message.direction === "inbound" && !message.read_at) {
          const conv = conversationMap.get(message.person_id)!;
          conv.unread_count++;
        }
      }

      // Sort by most recent message
      const sortedConversations = Array.from(conversationMap.values()).sort(
        (a, b) =>
          new Date(b.last_message.created_at).getTime() -
          new Date(a.last_message.created_at).getTime()
      );

      setConversations(sortedConversations);
      setFilteredConversations(sortedConversations);
    } catch (error) {
      console.error("Error:", error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // Filter conversations based on search query
  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredConversations(conversations);
    } else {
      const query = searchQuery.toLowerCase();
      const filtered = conversations.filter((conv) => {
        const personName = conv.person
          ? `${conv.person.first_name} ${conv.person.last_name || ""}`.toLowerCase()
          : "";
        return personName.includes(query) || conv.last_message.content.toLowerCase().includes(query);
      });
      setFilteredConversations(filtered);
    }
  }, [searchQuery, conversations]);

  const onRefresh = useCallback(() => {
    fetchConversations(true);
  }, [fetchConversations]);

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) {
      return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    } else if (days === 1) {
      return "Yesterday";
    } else if (days < 7) {
      return date.toLocaleDateString([], { weekday: "short" });
    } else {
      return date.toLocaleDateString([], { month: "short", day: "numeric" });
    }
  };

  const renderConversation = ({ item, index }: { item: ConversationPreview; index: number }) => {
    const personName = item.person
      ? `${item.person.first_name} ${item.person.last_name || ""}`.trim()
      : "Unknown";

    const isUnread = item.unread_count > 0;
    const isLastItem = index === filteredConversations.length - 1;

    return (
      <TouchableOpacity
        style={[styles.conversationRow, themedStyles.conversationRow]}
        onPress={() => router.push(`/(tabs)/messages/${item.person_id}`)}
        activeOpacity={0.6}
      >
        {/* Unread indicator dot */}
        <View style={styles.unreadIndicatorContainer}>
          {isUnread && <View style={[styles.unreadDot, themedStyles.unreadDot]} />}
        </View>

        {/* Avatar */}
        {item.person?.profile_image_url ? (
          <Image
            source={{ uri: item.person.profile_image_url }}
            style={styles.avatar}
          />
        ) : (
          <View style={[styles.avatarPlaceholder, themedStyles.avatarPlaceholder]}>
            <Text style={[styles.avatarText, themedStyles.avatarText]}>
              {personName
                .split(" ")
                .map((n) => n[0])
                .join("")
                .toUpperCase()
                .slice(0, 2)}
            </Text>
          </View>
        )}

        {/* Content */}
        <View style={[styles.conversationContent, !isLastItem && styles.conversationContentBorder, !isLastItem && themedStyles.separator]}>
          <View style={styles.conversationMain}>
            <View style={styles.topRow}>
              <Text style={[styles.personName, themedStyles.personName, isUnread && styles.unreadName]} numberOfLines={1}>
                {personName}
              </Text>
              <View style={styles.timeRow}>
                <Text style={[styles.timestamp, themedStyles.timestamp, isUnread && themedStyles.unreadTimestamp]}>
                  {formatTime(item.last_message.created_at)}
                </Text>
                <FontAwesome name="chevron-right" size={12} color={themedStyles.chevron.color} style={styles.chevron} />
              </View>
            </View>
            <Text style={[styles.messagePreview, themedStyles.messagePreview, isUnread && themedStyles.unreadPreview]} numberOfLines={2}>
              {item.last_message.direction === "outbound" ? "You: " : ""}
              {item.last_message.content}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, themedStyles.container]} edges={["top"]}>
        <View style={[styles.header, themedStyles.header]}>
          <Text style={[styles.title, themedStyles.title]}>Messages</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.tint} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, themedStyles.container]} edges={["top"]}>
      {/* Header */}
      <View style={[styles.header, themedStyles.header]}>
        <TouchableOpacity style={styles.editButton}>
          <Text style={[styles.editButtonText, themedStyles.editButtonText]}>Edit</Text>
        </TouchableOpacity>
        <Text style={[styles.title, themedStyles.title]}>Messages</Text>
        <TouchableOpacity
          style={styles.composeButton}
          onPress={() => router.push("/(tabs)/messages/compose")}
        >
          <SquarePen size={24} color={colors.tint} strokeWidth={1.5} />
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={[styles.searchContainer, themedStyles.searchContainer]}>
        <View style={[styles.searchBar, themedStyles.searchBar]}>
          <FontAwesome name="search" size={16} color={colors.textSecondary} style={styles.searchIcon} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search"
            placeholderTextColor={colors.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
            clearButtonMode="while-editing"
          />
        </View>
      </View>

      <FlatList
        data={filteredConversations}
        renderItem={renderConversation}
        keyExtractor={(item) => item.person_id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={colors.tint} />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <FontAwesome name="comments-o" size={48} color={colors.textTertiary} />
            <Text style={[styles.emptyTitle, themedStyles.emptyTitle]}>No Messages</Text>
            <Text style={[styles.emptyText, themedStyles.emptyText]}>
              Start a conversation from a person's profile
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000", // Default dark, overridden by themedStyles
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#fff",
  },
  editButton: {
    width: 60,
  },
  editButtonText: {
    fontSize: 17,
    color: "#007aff",
  },
  title: {
    fontSize: 17,
    fontWeight: "600",
    color: "#000",
  },
  composeButton: {
    width: 60,
    alignItems: "flex-end",
  },
  searchContainer: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    backgroundColor: "#fff",
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#e5e5ea",
    borderRadius: 10,
    paddingHorizontal: 8,
    height: 36,
  },
  searchIcon: {
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 17,
    color: "#000",
    padding: 0,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  listContent: {
    flexGrow: 1,
    paddingBottom: 16,
  },
  conversationRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    paddingLeft: 8,
  },
  unreadIndicatorContainer: {
    width: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#007aff",
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  avatarPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#c7c7cc",
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: {
    fontSize: 20,
    fontWeight: "500",
    color: "#fff",
  },
  conversationContent: {
    flex: 1,
    marginLeft: 12,
    paddingVertical: 12,
    paddingRight: 16,
  },
  conversationContentBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#c6c6c8",
  },
  conversationMain: {
    flex: 1,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  personName: {
    fontSize: 17,
    fontWeight: "400",
    color: "#000",
    flex: 1,
    marginRight: 8,
  },
  unreadName: {
    fontWeight: "600",
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  timestamp: {
    fontSize: 15,
    color: "#8e8e93",
  },
  unreadTimestamp: {
    color: "#007aff",
  },
  chevron: {
    marginLeft: 4,
  },
  messagePreview: {
    fontSize: 15,
    color: "#8e8e93",
    lineHeight: 20,
  },
  unreadPreview: {
    color: "#3c3c43",
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 100,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#000",
  },
  emptyText: {
    fontSize: 15,
    color: "#8e8e93",
    textAlign: "center",
  },
});
