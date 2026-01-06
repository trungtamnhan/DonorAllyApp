import { useState, useEffect, useCallback, useRef, useLayoutEffect, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  Dimensions,
  Keyboard,
  Animated,
  LayoutAnimation,
  UIManager,
  Linking,
} from "react-native";

// Enable LayoutAnimation on Android
if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { Volume2, VolumeX } from "lucide-react-native";
import { supabase } from "@/lib/supabase/client";
import { SMSMessage, Person } from "@/types/database";
import { useAuthStore } from "@/stores/auth-store";
import { useTheme } from "@/hooks/useTheme";
import AttachmentPicker, { Attachment } from "@/components/messages/AttachmentPicker";
import GoogleDrivePicker from "@/components/messages/GoogleDrivePicker";
import { useTTS } from "@/lib/audio/tts";

export default function ConversationScreen() {
  const { personId } = useLocalSearchParams<{ personId: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile } = useAuthStore();
  const { colors, isDark } = useTheme();
  const [messages, setMessages] = useState<SMSMessage[]>([]);
  const [person, setPerson] = useState<Person | null>(null);
  const [newMessage, setNewMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  // Attachment state
  const [showAttachmentPicker, setShowAttachmentPicker] = useState(false);
  const [showGoogleDrive, setShowGoogleDrive] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);

  // TTS state
  const { speak, stop, isSpeaking, isGenerating } = useTTS();
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  // Keyboard animation state
  const keyboardHeight = useRef(new Animated.Value(0)).current;
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  // Dynamic styles based on theme - iOS Messages style with floating input
  const themedStyles = useMemo(() => ({
    container: { backgroundColor: isDark ? "#000" : "#fff" },
    headerName: { color: colors.text },
    headerAvatarPlaceholder: { backgroundColor: colors.avatarAccent },
    headerAvatarText: { color: colors.avatarAccentText },
    dateHeaderText: { backgroundColor: isDark ? "#3a3a3c" : "#e2e8f0", color: isDark ? "#ebebf5" : colors.textSecondary },
    inboundBubble: {
      backgroundColor: isDark ? "#3a3a3c" : "#e5e5ea",
      borderWidth: 0,
    },
    outboundBubble: { backgroundColor: "#007aff" },
    inboundText: { color: isDark ? "#fff" : "#000" },
    outboundText: { color: "#fff" },
    inboundTime: { color: colors.textSecondary },
    outboundTime: { color: "rgba(255, 255, 255, 0.7)" },
    // Floating input wrapper - transparent so only pill shows
    inputWrapper: {},
    // Floating pill-shaped input container
    inputPill: {
      backgroundColor: isDark ? "#2c2c2e" : "#f0f0f0",
    },
    textInput: {
      color: isDark ? "#fff" : "#000",
    },
    emptyText: { color: colors.textSecondary },
    emptySubtext: { color: colors.textTertiary },
  }), [colors, isDark]);

  // Hide default header - we use custom header, but keep tab bar visible
  useLayoutEffect(() => {
    navigation.setOptions({
      headerShown: false,
    });
  }, [navigation]);

  const fetchConversation = useCallback(async () => {
    if (!personId) return;

    try {
      // Fetch person details
      const { data: personData } = await supabase
        .from("people")
        .select("*")
        .eq("id", personId)
        .single();

      if (personData) {
        setPerson(personData);
      }

      // Fetch messages
      const { data: messagesData, error } = await supabase
        .from("sms_messages")
        .select("*")
        .eq("person_id", personId)
        .order("created_at", { ascending: true });

      if (error) {
        console.error("Error fetching messages:", error);
        return;
      }

      setMessages(messagesData || []);

      // Mark inbound messages as read
      await supabase
        .from("sms_messages")
        .update({ read_at: new Date().toISOString() })
        .eq("person_id", personId)
        .eq("direction", "inbound")
        .is("read_at", null);
    } catch (error) {
      console.error("Error:", error);
    } finally {
      setIsLoading(false);
    }
  }, [personId, navigation, colors, themedStyles]);

  useEffect(() => {
    fetchConversation();
  }, [fetchConversation]);

  // Keyboard animation - match iOS keyboard timing
  useEffect(() => {
    const keyboardWillShow = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      (event) => {
        setIsKeyboardVisible(true);
        // iOS keyboard animation is ~250ms with spring curve
        Animated.timing(keyboardHeight, {
          toValue: event.endCoordinates.height,
          duration: Platform.OS === "ios" ? event.duration || 250 : 250,
          useNativeDriver: false,
        }).start();
        // Scroll to end when keyboard shows
        setTimeout(() => {
          flatListRef.current?.scrollToEnd({ animated: true });
        }, 100);
      }
    );

    const keyboardWillHide = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      (event) => {
        setIsKeyboardVisible(false);
        Animated.timing(keyboardHeight, {
          toValue: 0,
          duration: Platform.OS === "ios" ? event.duration || 250 : 250,
          useNativeDriver: false,
        }).start();
      }
    );

    return () => {
      keyboardWillShow.remove();
      keyboardWillHide.remove();
    };
  }, [keyboardHeight]);

  useEffect(() => {
    // Subscribe to new messages
    const channel = supabase
      .channel(`messages-${personId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "sms_messages",
          filter: `person_id=eq.${personId}`,
        },
        (payload) => {
          setMessages((prev) => [...prev, payload.new as SMSMessage]);
          // Mark as read if inbound
          if ((payload.new as SMSMessage).direction === "inbound") {
            supabase
              .from("sms_messages")
              .update({ read_at: new Date().toISOString() })
              .eq("id", (payload.new as SMSMessage).id);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [personId]);

  const sendMessage = async () => {
    if ((!newMessage.trim() && attachments.length === 0) || !person?.phone || isSending) return;

    setIsSending(true);
    const messageContent = newMessage.trim();
    const mediaUrls = attachments.map(a => a.publicUrl).filter(Boolean) as string[];
    setNewMessage("");
    setAttachments([]);

    try {
      // Call the web app's send SMS API
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const response = await fetch(
        `${process.env.EXPO_PUBLIC_API_URL}/api/sms/send`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session?.access_token}`,
          },
          body: JSON.stringify({
            personId: personId,
            message: messageContent,
            mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to send message");
      }

      // Refresh messages to get the new one with Twilio details
      await fetchConversation();
    } catch (error) {
      console.error("Error sending message:", error);
      Alert.alert(
        "Failed to send",
        error instanceof Error ? error.message : "Could not send message"
      );
      setNewMessage(messageContent); // Restore message
    } finally {
      setIsSending(false);
    }
  };

  const handleGoogleDriveSelect = (file: { name: string }, shareableLink: string) => {
    // Insert the link into the message
    setNewMessage(prev => prev + (prev ? " " : "") + shareableLink);
  };

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const playMessage = async (messageId: string, content: string) => {
    // If already speaking this message, stop it
    if (speakingMessageId === messageId && isSpeaking) {
      await stop();
      setSpeakingMessageId(null);
      return;
    }

    // Stop any existing playback
    if (isSpeaking) {
      await stop();
    }

    setSpeakingMessageId(messageId);
    try {
      await speak(content);
    } catch (error) {
      console.error("TTS error:", error);
      Alert.alert("Voice Error", "Could not play audio. Please try again.");
    }
    setSpeakingMessageId(null);
  };

  // Clear speaking state when TTS stops
  useEffect(() => {
    if (!isSpeaking && !isGenerating) {
      setSpeakingMessageId(null);
    }
  }, [isSpeaking, isGenerating]);

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return "Today";
    } else if (date.toDateString() === yesterday.toDateString()) {
      return "Yesterday";
    } else {
      return date.toLocaleDateString([], {
        weekday: "long",
        month: "short",
        day: "numeric",
      });
    }
  };

  const renderMessage = ({
    item,
    index,
  }: {
    item: SMSMessage;
    index: number;
  }) => {
    const isOutbound = item.direction === "outbound";
    const showDateHeader =
      index === 0 ||
      formatDate(item.created_at) !==
        formatDate(messages[index - 1].created_at);

    // Parse media_urls if present
    const mediaUrls = item.media_urls || [];
    const hasMedia = mediaUrls.length > 0;

    return (
      <View>
        {showDateHeader && (
          <View style={styles.dateHeader}>
            <Text style={[styles.dateHeaderText, themedStyles.dateHeaderText]}>
              {formatDate(item.created_at)}
            </Text>
          </View>
        )}

        {/* Render media attachments */}
        {hasMedia && (
          <View style={[styles.mediaBubble, isOutbound ? styles.outboundMedia : styles.inboundMedia]}>
            {mediaUrls.map((url: string, i: number) => {
              const isImage = /\.(jpg|jpeg|png|gif|webp)$/i.test(url) || url.includes("image");
              if (isImage) {
                return (
                  <TouchableOpacity
                    key={i}
                    onPress={() => {
                      // Could open full-screen image viewer
                    }}
                  >
                    <Image
                      source={{ uri: url }}
                      style={styles.mediaImage}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                );
              }
              // Non-image attachment (file link)
              return (
                <TouchableOpacity
                  key={i}
                  style={[styles.fileAttachment, { backgroundColor: isDark ? "#2c2c2e" : "#f1f5f9" }]}
                >
                  <FontAwesome name="file-o" size={20} color={colors.textSecondary} />
                  <Text style={[styles.fileAttachmentText, { color: colors.tint }]} numberOfLines={1}>
                    Attachment {i + 1}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Render text content if present */}
        {item.content && (
          <View style={[styles.messageBubbleRow, isOutbound ? styles.outboundRow : styles.inboundRow]}>
            <View
              style={[
                styles.messageBubble,
                isOutbound ? [styles.outboundBubble, themedStyles.outboundBubble] : [styles.inboundBubble, themedStyles.inboundBubble],
                hasMedia && { marginTop: 2 },
              ]}
            >
              <Text
                style={[
                  styles.messageText,
                  isOutbound ? themedStyles.outboundText : themedStyles.inboundText,
                ]}
              >
                {item.content}
              </Text>
              <View style={styles.messageFooter}>
                <Text
                  style={[
                    styles.messageTime,
                    isOutbound ? themedStyles.outboundTime : themedStyles.inboundTime,
                  ]}
                >
                  {formatTime(item.created_at)}
                </Text>
                {isOutbound && item.twilio_status && (
                  <FontAwesome
                    name={
                      item.twilio_status === "delivered"
                        ? "check-circle"
                        : item.twilio_status === "sent"
                        ? "check"
                        : item.twilio_status === "failed"
                        ? "exclamation-circle"
                        : "clock-o"
                    }
                    size={12}
                    color={
                      item.twilio_status === "failed" ? colors.error : colors.textSecondary
                    }
                    style={{ marginLeft: 4 }}
                  />
                )}
              </View>
            </View>
            {/* TTS Speaker button for inbound messages */}
            {!isOutbound && item.content && (
              <TouchableOpacity
                style={styles.speakerButton}
                onPress={() => playMessage(item.id, item.content)}
                disabled={isGenerating && speakingMessageId === item.id}
              >
                {isGenerating && speakingMessageId === item.id ? (
                  <ActivityIndicator size="small" color="#8e8e93" />
                ) : isSpeaking && speakingMessageId === item.id ? (
                  <VolumeX size={16} color="#007aff" strokeWidth={2} />
                ) : (
                  <Volume2 size={16} color="#8e8e93" strokeWidth={2} />
                )}
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  };

  if (isLoading) {
    return (
      <View style={[styles.container, themedStyles.container]}>
        {/* Custom iOS-style header (loading state) */}
        <View style={[styles.customHeader, { paddingTop: insets.top, backgroundColor: colors.background }]}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <FontAwesome name="chevron-left" size={18} color="#007aff" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <ActivityIndicator size="small" color={colors.tint} />
          </View>
          <View style={styles.headerCallButton} />
        </View>
        <View style={[styles.headerDivider, { backgroundColor: isDark ? "#38383a" : "#c6c6c8" }]} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.tint} />
        </View>
      </View>
    );
  }

  // Tab bar height for positioning floating input above it
  const TAB_BAR_HEIGHT = 50;

  // Floating input styling - matches Assistant exactly
  const inputStyles = {
    // When keyboard hidden: position above tab bar; when visible: above keyboard
    bottomOffset: isKeyboardVisible ? 0 : TAB_BAR_HEIGHT,
  };

  // Build subtitle from person data
  const subtitle = person?.city && person?.state
    ? `${person.city}, ${person.state}`
    : person?.city || person?.state || (person?.person_type === "supporter" ? "Supporter" : "Prospect");

  return (
    <View style={[styles.container, themedStyles.container]}>
      {/* Custom iOS-style header */}
      <View style={[styles.customHeader, { paddingTop: insets.top, backgroundColor: colors.background }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <FontAwesome name="chevron-left" size={18} color="#007aff" />
        </TouchableOpacity>

        {/* Center: Contact info */}
        <TouchableOpacity
          style={styles.headerCenter}
          activeOpacity={0.7}
          onPress={() => router.push(`/(tabs)/people/${personId}`)}
        >
          {person?.profile_image_url ? (
            <Image
              source={{ uri: person.profile_image_url }}
              style={styles.headerAvatar}
            />
          ) : (
            <View style={[styles.headerAvatarPlaceholder, themedStyles.headerAvatarPlaceholder]}>
              <Text style={[styles.headerAvatarText, themedStyles.headerAvatarText]}>
                {person?.first_name?.[0] || ""}
                {person?.last_name?.[0] || ""}
              </Text>
            </View>
          )}
          <View style={styles.headerNameRow}>
            <Text style={[styles.headerName, themedStyles.headerName]}>{person?.first_name || ""}</Text>
            <FontAwesome name="chevron-right" size={8} color="#8e8e93" style={{ marginLeft: 2 }} />
          </View>
          <Text style={styles.headerSubtitle}>{subtitle}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerCallButton}
          onPress={() => {
            if (person?.phone) {
              Linking.openURL(`tel:${person.phone}`);
            }
          }}
        >
          <FontAwesome name="phone" size={20} color="#007aff" />
        </TouchableOpacity>
      </View>

      {/* Divider line */}
      <View style={[styles.headerDivider, { backgroundColor: isDark ? "#38383a" : "#c6c6c8" }]} />

      <FlatList
        ref={flatListRef}
        data={messages}
        renderItem={renderMessage}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.messagesList,
          { paddingBottom: 80 + TAB_BAR_HEIGHT }, // Space for floating input + tab bar
        ]}
        onContentSizeChange={() =>
          flatListRef.current?.scrollToEnd({ animated: false })
        }
        onLayout={() =>
          flatListRef.current?.scrollToEnd({ animated: false })
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <FontAwesome name="comment-o" size={48} color={colors.textTertiary} />
            <Text style={[styles.emptyText, themedStyles.emptyText]}>No messages yet</Text>
            <Text style={[styles.emptySubtext, themedStyles.emptySubtext]}>
              Send a message to start the conversation
            </Text>
          </View>
        }
      />

      {/* Floating Input Area */}
      <Animated.View style={[
        styles.floatingInputWrapper,
        themedStyles.inputWrapper,
        {
          bottom: inputStyles.bottomOffset,
          marginBottom: keyboardHeight,
        }
      ]}>
        {/* Attachment Preview - inside floating wrapper */}
        {attachments.length > 0 && (
          <View style={styles.floatingAttachmentPreview}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {attachments.map((attachment, index) => (
                <View key={index} style={styles.attachmentThumb}>
                  {attachment.type === "image" ? (
                    <Image source={{ uri: attachment.uri }} style={styles.thumbImage} />
                  ) : (
                    <View style={[styles.thumbFile, { backgroundColor: isDark ? "#2c2c2e" : "#f1f5f9" }]}>
                      <FontAwesome name="file" size={20} color={colors.textSecondary} />
                    </View>
                  )}
                  <TouchableOpacity
                    style={styles.removeButton}
                    onPress={() => removeAttachment(index)}
                  >
                    <FontAwesome name="times" size={10} color="#fff" />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={[styles.floatingInputPill, themedStyles.inputPill]}>
          <TouchableOpacity
            style={styles.floatingAddButton}
            onPress={() => setShowAttachmentPicker(true)}
          >
            <FontAwesome name="plus" size={20} color="#9ca3af" />
          </TouchableOpacity>

          <TextInput
            style={[
              styles.floatingTextInput,
              themedStyles.textInput,
            ]}
            value={newMessage}
            onChangeText={setNewMessage}
            placeholder="Text Message"
            placeholderTextColor="#8e8e93"
            multiline
            maxLength={1600}
          />

          <TouchableOpacity style={styles.floatingMicButton}>
            <FontAwesome name="microphone" size={18} color="#9ca3af" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.floatingSendButton}
            onPress={sendMessage}
            disabled={(!newMessage.trim() && attachments.length === 0) || isSending}
          >
            {isSending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <FontAwesome name="arrow-up" size={16} color="#fff" />
            )}
          </TouchableOpacity>
        </View>
      </Animated.View>

      {/* Attachment Picker Modal */}
      <AttachmentPicker
        visible={showAttachmentPicker}
        onClose={() => setShowAttachmentPicker(false)}
        attachments={attachments}
        onAttachmentsChange={setAttachments}
        onOpenGoogleDrive={() => {
          setShowAttachmentPicker(false);
          setShowGoogleDrive(true);
        }}
      />

      {/* Google Drive Picker Modal */}
      <GoogleDrivePicker
        visible={showGoogleDrive}
        onClose={() => setShowGoogleDrive(false)}
        onSelectFile={handleGoogleDriveSelect}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  // Custom header styles - iOS Messages style
  customHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingBottom: 6,
  },
  backButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    paddingHorizontal: 8,
    width: 50,
  },
  headerCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  headerAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginBottom: 4,
  },
  headerAvatarPlaceholder: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#e0e7ff",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  headerAvatarText: {
    fontSize: 18,
    fontWeight: "600",
    color: "#4f46e5",
  },
  headerNameRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 1,
  },
  headerName: {
    fontSize: 11,
    fontWeight: "600",
  },
  headerSubtitle: {
    fontSize: 10,
    color: "#8e8e93",
  },
  headerCallButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    paddingHorizontal: 8,
    width: 50,
  },
  headerDivider: {
    height: StyleSheet.hairlineWidth,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  messagesList: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexGrow: 1,
  },
  dateHeader: {
    alignItems: "center",
    marginVertical: 12,
  },
  dateHeaderText: {
    fontSize: 11,
    fontWeight: "500",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    overflow: "hidden",
  },
  messageBubbleRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
    marginBottom: 2,
  },
  inboundRow: {
    alignSelf: "flex-start",
  },
  outboundRow: {
    alignSelf: "flex-end",
  },
  messageBubble: {
    maxWidth: "75%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
  },
  inboundBubble: {
    borderBottomLeftRadius: 4,
  },
  outboundBubble: {
    borderBottomRightRadius: 4,
  },
  speakerButton: {
    padding: 6,
    marginBottom: 2,
  },
  messageText: {
    fontSize: 17,
    lineHeight: 22,
  },
  inboundText: {
    color: "#fff",
  },
  outboundText: {
    color: "#fff",
  },
  messageFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 2,
    display: "none", // Hide timestamps like iOS Messages
  },
  messageTime: {
    fontSize: 11,
  },
  inboundTime: {
    color: "#8e8e93",
  },
  outboundTime: {
    color: "rgba(255, 255, 255, 0.6)",
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 100,
    gap: 8,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: "600",
    color: "#8e8e93",
  },
  emptySubtext: {
    fontSize: 14,
    color: "#636366",
  },
  // Floating input styles - matches Assistant exactly
  floatingInputWrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 8,
  },
  floatingInputPill: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 24,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 4,
  },
  floatingAddButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  floatingTextInput: {
    flex: 1,
    backgroundColor: "transparent",
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontSize: 16,
    maxHeight: 120,
  },
  floatingMicButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  floatingSendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#007aff",
    justifyContent: "center",
    alignItems: "center",
  },
  // Floating attachment preview - above the input pill
  floatingAttachmentPreview: {
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  // Attachment preview styles
  attachmentPreview: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  attachmentThumb: {
    width: 60,
    height: 60,
    borderRadius: 8,
    marginRight: 8,
    position: "relative",
  },
  thumbImage: {
    width: "100%",
    height: "100%",
    borderRadius: 8,
  },
  thumbFile: {
    width: "100%",
    height: "100%",
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  removeButton: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#ef4444",
    justifyContent: "center",
    alignItems: "center",
  },
  // Media in messages styles
  mediaBubble: {
    maxWidth: "75%",
    marginBottom: 2,
    borderRadius: 18,
    overflow: "hidden",
  },
  outboundMedia: {
    alignSelf: "flex-end",
  },
  inboundMedia: {
    alignSelf: "flex-start",
  },
  mediaImage: {
    width: 220,
    height: 220,
    borderRadius: 16,
  },
  fileAttachment: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    gap: 10,
    minWidth: 150,
  },
  fileAttachmentText: {
    fontSize: 14,
    fontWeight: "500",
    flex: 1,
  },
});
