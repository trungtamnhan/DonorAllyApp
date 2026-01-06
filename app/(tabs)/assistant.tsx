import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Modal,
  Alert,
  Animated,
  Keyboard,
  Image,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { Zap, Volume2, VolumeX, Loader2 } from "lucide-react-native";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import { supabase } from "@/lib/supabase/client";
import { useTTS } from "@/lib/audio/tts";
import { useTheme } from "@/hooks/useTheme";

// Conditionally import speech recognition (requires dev build, not available in Expo Go)
let ExpoSpeechRecognitionModule: any = null;
let useSpeechRecognitionEvent: any = () => {};

try {
  const speechModule = require("expo-speech-recognition");
  ExpoSpeechRecognitionModule = speechModule.ExpoSpeechRecognitionModule;
  useSpeechRecognitionEvent = speechModule.useSpeechRecognitionEvent;
} catch (e) {
  // Speech recognition not available (running in Expo Go)
  console.log("Speech recognition not available - requires development build");
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
  toolsUsed?: string[];
  isError?: boolean;
}

interface Conversation {
  id: string;
  title: string | null;
  started_at: string;
  last_message_at: string;
}

interface ContentBlock {
  type: "text" | "rich_ui";
  text?: string;
  component?: string;
  componentData?: unknown;
}

const QUICK_ACTIONS = [
  "Who should I follow up with today?",
  "Show my overdue tasks",
  "How's my support goal looking?",
  "What tasks are due this week?",
];

export default function AssistantScreen() {
  const { colors, isDark } = useTheme();

  // Conversation state
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Chat state
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [toolsInProgress, setToolsInProgress] = useState<string[]>([]);
  const flatListRef = useRef<FlatList>(null);

  // Voice input state
  const [isRecording, setIsRecording] = useState(false);
  const [hasVoicePermission, setHasVoicePermission] = useState(false);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Attachment state
  const [attachments, setAttachments] = useState<{ uri: string; type: string; name: string }[]>([]);
  const [showAttachMenu, setShowAttachMenu] = useState(false);

  // TTS state
  const { speak, stop, isSpeaking, isGenerating } = useTTS();
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  // Dynamic styles based on theme
  const themedStyles = useMemo(() => ({
    container: { backgroundColor: isDark ? "#000" : "#fff" },
    header: {
      backgroundColor: isDark ? "#000" : "#fff",
      borderBottomColor: isDark ? "#2d2d2d" : "#e5e5ea",
    },
    headerTitle: { color: isDark ? "#fff" : "#000" },
    headerIcon: isDark ? "#9ca3af" : "#6b7280",
    emptyTitle: { color: isDark ? "#fff" : "#000" },
    emptySubtitle: { color: isDark ? "#9ca3af" : "#6b7280" },
    quickActionButton: {
      borderColor: isDark ? "#3d3d3d" : "#d1d5db",
      backgroundColor: isDark ? "transparent" : "#f9fafb",
    },
    quickActionText: { color: isDark ? "#d1d5db" : "#374151" },
    assistantText: { color: isDark ? "#e5e5e5" : "#1f2937" },
    inputContainer: { backgroundColor: isDark ? "#2d2d2d" : "#f0f0f0" },
    inputText: { color: isDark ? "#fff" : "#000" },
    inputPlaceholder: isDark ? "#6b7280" : "#9ca3af",
    attachmentThumb: { backgroundColor: isDark ? "#2d2d2d" : "#f1f5f9" },
    historyModal: { backgroundColor: isDark ? "#171717" : "#f2f2f7" },
    historyHeader: {
      backgroundColor: isDark ? "#171717" : "#f2f2f7",
      borderBottomColor: isDark ? "#2d2d2d" : "#e5e5ea",
    },
    historyHeaderTitle: { color: isDark ? "#fff" : "#000" },
    historyItem: { backgroundColor: isDark ? "#2d2d2d" : "#fff" },
    historyTitle: { color: isDark ? "#fff" : "#000" },
    historyTime: { color: isDark ? "#9ca3af" : "#6b7280" },
    historyHint: { color: isDark ? "#6b7280" : "#9ca3af" },
    newChatButton: { backgroundColor: isDark ? "#2d2d2d" : "#fff" },
    newChatButtonText: { color: isDark ? "#fff" : "#007aff" },
    attachmentPreview: { backgroundColor: isDark ? "#000" : "#fff" },
    thumbFile: { backgroundColor: isDark ? "#2d2d2d" : "#f1f5f9" },
    loadingText: { color: isDark ? "#9ca3af" : "#6b7280" },
    toolsUsedText: { color: isDark ? "#6b7280" : "#9ca3af" },
    actionIcon: isDark ? "#6b7280" : "#9ca3af",
  }), [isDark]);

  // Note: Previously hid tab bar here, but removed because it caused
  // a disorienting "pop in" animation when switching to this tab.
  // Keeping tab bar visible provides a more consistent experience.

  // Check voice permission on mount
  useEffect(() => {
    checkVoicePermission();
  }, []);

  // Load conversations on mount
  useEffect(() => {
    loadConversations();
  }, []);

  // Pulse animation for recording indicator
  useEffect(() => {
    if (isRecording) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.3,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isRecording, pulseAnim]);

  // Speech recognition event handlers (only register if module is available)
  useSpeechRecognitionEvent("start", () => {
    setIsRecording(true);
  });

  useSpeechRecognitionEvent("end", () => {
    setIsRecording(false);
  });

  useSpeechRecognitionEvent("result", (event: any) => {
    if (event.results && event.results.length > 0) {
      const result = event.results[event.results.length - 1];
      if (result && result[0]) {
        const transcript = result[0].transcript;
        if (event.isFinal) {
          setInputText((prev) => prev + transcript);
          ExpoSpeechRecognitionModule?.stop();
        }
      }
    }
  });

  useSpeechRecognitionEvent("error", (event: any) => {
    console.error("Speech recognition error:", event.error);
    setIsRecording(false);
    if (event.error !== "aborted") {
      Alert.alert("Voice Error", "Could not recognize speech. Please try again.");
    }
  });

  const checkVoicePermission = async () => {
    if (!ExpoSpeechRecognitionModule) {
      setHasVoicePermission(false);
      return;
    }
    const result = await ExpoSpeechRecognitionModule.getPermissionsAsync();
    setHasVoicePermission(result.granted);
  };

  const requestVoicePermission = async () => {
    if (!ExpoSpeechRecognitionModule) {
      Alert.alert("Not Available", "Voice input requires a development build. It's not available in Expo Go.");
      return false;
    }
    const result = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    setHasVoicePermission(result.granted);
    return result.granted;
  };

  const toggleRecording = async () => {
    if (!ExpoSpeechRecognitionModule) {
      Alert.alert("Not Available", "Voice input requires a development build. It's not available in Expo Go.");
      return;
    }
    if (isRecording) {
      ExpoSpeechRecognitionModule.stop();
      return;
    }

    // Check/request permission
    if (!hasVoicePermission) {
      const granted = await requestVoicePermission();
      if (!granted) {
        Alert.alert(
          "Permission Required",
          "Voice input requires microphone and speech recognition permissions."
        );
        return;
      }
    }

    try {
      ExpoSpeechRecognitionModule.start({
        lang: "en-US",
        interimResults: false,
        continuous: false,
      });
    } catch (error) {
      console.error("Failed to start recording:", error);
      Alert.alert("Error", "Failed to start voice input");
    }
  };

  const handleAttachPress = () => {
    Keyboard.dismiss();
    Alert.alert(
      "Add Attachment",
      "Choose what to attach",
      [
        {
          text: "Photo Library",
          onPress: pickImage,
        },
        {
          text: "Take Photo",
          onPress: takePhoto,
        },
        {
          text: "Document",
          onPress: pickDocument,
        },
        {
          text: "Cancel",
          style: "cancel",
        },
      ]
    );
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets) {
      const newAttachments = result.assets.map((asset) => ({
        uri: asset.uri,
        type: "image",
        name: asset.fileName || `image_${Date.now()}.jpg`,
      }));
      setAttachments((prev) => [...prev, ...newAttachments]);
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission Required", "Camera permission is needed to take photos");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setAttachments((prev) => [
        ...prev,
        {
          uri: result.assets[0].uri,
          type: "image",
          name: `photo_${Date.now()}.jpg`,
        },
      ]);
    }
  };

  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        multiple: true,
      });

      if (!result.canceled && result.assets) {
        const newAttachments = result.assets.map((asset) => ({
          uri: asset.uri,
          type: "document",
          name: asset.name,
        }));
        setAttachments((prev) => [...prev, ...newAttachments]);
      }
    } catch (error) {
      console.error("Error picking document:", error);
    }
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const loadConversations = async () => {
    setIsLoadingHistory(true);
    try {
      const { data, error } = await supabase
        .from("ai_conversations")
        .select("id, title, started_at, last_message_at")
        .eq("channel", "mobile")
        .order("last_message_at", { ascending: false })
        .limit(50);

      if (error) throw error;
      setConversations(data || []);
    } catch (error) {
      console.error("Error loading conversations:", error);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const loadConversation = async (conversationId: string) => {
    try {
      const { data, error } = await supabase
        .from("ai_messages")
        .select("id, role, content, created_at")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });

      if (error) throw error;
      setMessages(data || []);
      setCurrentConversationId(conversationId);
      setShowHistory(false);
    } catch (error) {
      console.error("Error loading conversation:", error);
    }
  };

  const createConversation = async (firstMessage: string): Promise<string | null> => {
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) {
        console.error("Auth error:", authError);
        throw new Error("Authentication error: " + authError.message);
      }
      if (!user) throw new Error("Not authenticated - no user");

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("organization_id")
        .eq("id", user.id)
        .single();

      if (profileError) {
        console.error("Profile error:", profileError);
        throw new Error("Profile error: " + profileError.message);
      }
      if (!profile?.organization_id) throw new Error("No organization found for user");

      const title = firstMessage.slice(0, 50) + (firstMessage.length > 50 ? "..." : "");

      console.log("Creating conversation with:", {
        organization_id: profile.organization_id,
        user_id: user.id,
        channel: "mobile",
        title,
      });

      const { data, error } = await supabase
        .from("ai_conversations")
        .insert({
          organization_id: profile.organization_id,
          user_id: user.id,
          channel: "mobile",
          title,
          started_at: new Date().toISOString(),
          last_message_at: new Date().toISOString(),
        })
        .select("id")
        .single();

      if (error) {
        console.error("Insert error:", error);
        throw new Error("Insert failed: " + error.message);
      }
      return data.id;
    } catch (error) {
      console.error("Error creating conversation:", error);
      Alert.alert("Conversation Error", error instanceof Error ? error.message : "Failed to create conversation");
      return null;
    }
  };

  const saveMessage = async (conversationId: string, role: "user" | "assistant", content: string) => {
    try {
      await supabase.from("ai_messages").insert({
        conversation_id: conversationId,
        role,
        content,
      });

      await supabase
        .from("ai_conversations")
        .update({ last_message_at: new Date().toISOString() })
        .eq("id", conversationId);
    } catch (error) {
      console.error("Error saving message:", error);
    }
  };

  const deleteConversation = async (conversationId: string) => {
    Alert.alert(
      "Delete Conversation",
      "Are you sure you want to delete this conversation?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await supabase.from("ai_conversations").delete().eq("id", conversationId);
              setConversations((prev) => prev.filter((c) => c.id !== conversationId));
              if (currentConversationId === conversationId) {
                setCurrentConversationId(null);
                setMessages([]);
              }
            } catch (error) {
              console.error("Error deleting:", error);
            }
          },
        },
      ]
    );
  };

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: text.trim(),
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputText("");
    setIsLoading(true);
    setToolsInProgress([]);

    try {
      // Create or get conversation ID
      let convId = currentConversationId;
      if (!convId) {
        convId = await createConversation(text.trim());
        if (!convId) throw new Error("Failed to create conversation");
        setCurrentConversationId(convId);
        loadConversations(); // Refresh list
      }

      // Save user message
      await saveMessage(convId, "user", text.trim());

      // Build message history for API
      const apiMessages = [...messages, userMessage].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      // Get auth token
      const { data: { session } } = await supabase.auth.getSession();

      // Call chat API
      const response = await fetch(`${process.env.EXPO_PUBLIC_API_URL}/api/ai/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({ messages: apiMessages }),
      });

      if (!response.ok) {
        // Try to parse as JSON, fall back to text
        const responseText = await response.text();
        let errorMessage = "Failed to get response";
        try {
          const errorData = JSON.parse(responseText);
          errorMessage = errorData.error || errorData.message || errorMessage;
        } catch {
          errorMessage = responseText.slice(0, 200) || `API error: ${response.status}`;
        }
        throw new Error(errorMessage);
      }

      // Parse response - handle potential non-JSON
      const rawResponse = await response.text();
      let data;
      try {
        data = JSON.parse(rawResponse);
      } catch {
        throw new Error("Invalid response from AI: " + rawResponse.slice(0, 100));
      }

      // Extract text content from content blocks
      let responseText = data.message || "";
      if (data.contentBlocks) {
        responseText = data.contentBlocks
          .filter((b: ContentBlock) => b.type === "text")
          .map((b: ContentBlock) => b.text)
          .join("\n\n");
      }

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: responseText,
        created_at: new Date().toISOString(),
        toolsUsed: data.toolsUsed,
      };

      setMessages((prev) => [...prev, assistantMessage]);

      // Save assistant message
      await saveMessage(convId, "assistant", responseText);
    } catch (error) {
      console.error("Error sending message:", error);

      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: error instanceof Error
          ? `Sorry, I encountered an error: ${error.message}`
          : "Sorry, I encountered an unexpected error. Please try again.",
        created_at: new Date().toISOString(),
        isError: true,
      };

      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      setToolsInProgress([]);
    }
  }, [messages, isLoading, currentConversationId]);

  const startNewChat = () => {
    setCurrentConversationId(null);
    setMessages([]);
    setShowHistory(false);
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

  const renderMessage = ({ item }: { item: Message }) => (
    <View style={styles.messageContainer}>
      {item.role === "user" ? (
        // User message - rounded bubble on right
        <View style={styles.userMessageRow}>
          <View style={[styles.userBubble, item.isError && styles.errorBubble]}>
            <Text style={styles.userText}>{item.content}</Text>
          </View>
        </View>
      ) : (
        // Assistant message - clean text, no bubble
        <View style={styles.assistantMessageRow}>
          <Text style={[styles.assistantText, themedStyles.assistantText, item.isError && styles.errorText]}>
            {item.content}
          </Text>
          {item.toolsUsed && item.toolsUsed.length > 0 && (
            <View style={styles.toolsUsed}>
              <FontAwesome name="cog" size={11} color={themedStyles.actionIcon} />
              <Text style={[styles.toolsUsedText, themedStyles.toolsUsedText]}>
                {item.toolsUsed.length} tool{item.toolsUsed.length !== 1 ? "s" : ""} used
              </Text>
            </View>
          )}
          {/* Action buttons like ChatGPT */}
          <View style={styles.messageActions}>
            {/* Speaker button for TTS */}
            <TouchableOpacity
              style={styles.messageActionButton}
              onPress={() => playMessage(item.id, item.content)}
              disabled={isGenerating && speakingMessageId === item.id}
            >
              {isGenerating && speakingMessageId === item.id ? (
                <ActivityIndicator size="small" color={themedStyles.actionIcon} />
              ) : isSpeaking && speakingMessageId === item.id ? (
                <VolumeX size={16} color="#3b82f6" strokeWidth={2} />
              ) : (
                <Volume2 size={16} color={themedStyles.actionIcon} strokeWidth={2} />
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.messageActionButton}>
              <FontAwesome name="clipboard" size={14} color={themedStyles.actionIcon} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.messageActionButton}>
              <FontAwesome name="thumbs-o-up" size={14} color={themedStyles.actionIcon} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.messageActionButton}>
              <FontAwesome name="thumbs-o-down" size={14} color={themedStyles.actionIcon} />
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );

  const renderHistoryItem = ({ item }: { item: Conversation }) => (
    <TouchableOpacity
      style={[
        styles.historyItem,
        themedStyles.historyItem,
        currentConversationId === item.id && styles.historyItemActive,
      ]}
      onPress={() => loadConversation(item.id)}
      onLongPress={() => deleteConversation(item.id)}
    >
      <View style={styles.historyItemContent}>
        <Text style={[styles.historyTitle, themedStyles.historyTitle]} numberOfLines={1}>
          {item.title || "New conversation"}
        </Text>
        <Text style={[styles.historyTime, themedStyles.historyTime]}>{formatTime(item.last_message_at)}</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, themedStyles.container]} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        {/* Header */}
        <View style={[styles.header, themedStyles.header]}>
          <TouchableOpacity
            style={styles.headerButton}
            onPress={() => setShowHistory(true)}
          >
            <FontAwesome name="bars" size={20} color={themedStyles.headerIcon} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerTitleButton}>
            <Text style={[styles.headerTitle, themedStyles.headerTitle]}>DonorAlly</Text>
            <FontAwesome name="chevron-down" size={12} color={themedStyles.headerIcon} style={{ marginLeft: 6 }} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerButton} onPress={startNewChat}>
            <FontAwesome name="edit" size={20} color={themedStyles.headerIcon} />
          </TouchableOpacity>
        </View>

        {/* Chat Area - Tap to dismiss keyboard */}
        {messages.length === 0 ? (
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.emptyState}>
              <View style={styles.emptyIconContainer}>
                <Zap size={32} color="#fff" strokeWidth={2} fill="#fff" />
              </View>
              <Text style={[styles.emptyTitle, themedStyles.emptyTitle]}>How can I help you today?</Text>
              <Text style={[styles.emptySubtitle, themedStyles.emptySubtitle]}>
                Ask about prospects, tasks, supporters, or your support goal
              </Text>
              <View style={styles.quickActionsContainer}>
                {QUICK_ACTIONS.map((action, index) => (
                  <TouchableOpacity
                    key={index}
                    style={[styles.quickActionButton, themedStyles.quickActionButton]}
                    onPress={() => sendMessage(action)}
                  >
                    <Text style={[styles.quickActionText, themedStyles.quickActionText]}>{action}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </TouchableWithoutFeedback>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            renderItem={renderMessage}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.messagesList}
            onContentSizeChange={() =>
              flatListRef.current?.scrollToEnd({ animated: true })
            }
            keyboardShouldPersistTaps="handled"
            onScrollBeginDrag={Keyboard.dismiss}
          />
        )}

        {/* Loading Indicator */}
        {isLoading && (
          <View style={styles.loadingIndicator}>
            <ActivityIndicator size="small" color="#3b82f6" />
            <Text style={[styles.loadingText, themedStyles.loadingText]}>Thinking...</Text>
          </View>
        )}

        {/* Attachment Preview */}
        {attachments.length > 0 && (
          <View style={[styles.attachmentPreview, themedStyles.attachmentPreview]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {attachments.map((attachment, index) => (
                <View key={index} style={styles.attachmentThumb}>
                  {attachment.type === "image" ? (
                    <Image source={{ uri: attachment.uri }} style={styles.thumbImage} />
                  ) : (
                    <View style={[styles.thumbFile, themedStyles.thumbFile]}>
                      <FontAwesome name="file" size={20} color={themedStyles.headerIcon} />
                    </View>
                  )}
                  <TouchableOpacity
                    style={styles.removeAttachment}
                    onPress={() => removeAttachment(index)}
                  >
                    <FontAwesome name="times" size={10} color="#fff" />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Input Area */}
        <View style={styles.inputWrapper}>
          <View style={[styles.inputContainer, themedStyles.inputContainer]}>
            <TouchableOpacity style={styles.attachButton} onPress={handleAttachPress}>
              <FontAwesome name="plus" size={20} color={themedStyles.headerIcon} />
            </TouchableOpacity>

            <TextInput
              style={[styles.input, themedStyles.inputText]}
              placeholder={isRecording ? "Listening..." : "Ask anything"}
              placeholderTextColor={themedStyles.inputPlaceholder}
              value={inputText}
              onChangeText={setInputText}
              multiline
              maxLength={2000}
              editable={!isLoading && !isRecording}
            />

            {/* Voice Input Button */}
            <Animated.View style={{ transform: [{ scale: isRecording ? pulseAnim : 1 }] }}>
              <TouchableOpacity
                style={[
                  styles.voiceButton,
                  isRecording && styles.voiceButtonRecording,
                ]}
                onPress={toggleRecording}
                disabled={isLoading}
              >
                <FontAwesome
                  name="microphone"
                  size={18}
                  color={isRecording ? "#fff" : themedStyles.headerIcon}
                />
              </TouchableOpacity>
            </Animated.View>

            <TouchableOpacity
              style={styles.sendButton}
              onPress={() => sendMessage(inputText)}
              disabled={!inputText.trim() || isLoading}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <FontAwesome
                  name="arrow-up"
                  size={16}
                  color="#fff"
                />
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* History Modal */}
        <Modal
          visible={showHistory}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setShowHistory(false)}
        >
          <SafeAreaView style={[styles.historyModal, themedStyles.historyModal]}>
            <View style={[styles.historyHeader, themedStyles.historyHeader]}>
              <Text style={[styles.historyHeaderTitle, themedStyles.historyHeaderTitle]}>Chat History</Text>
              <TouchableOpacity onPress={() => setShowHistory(false)}>
                <FontAwesome name="times" size={22} color={themedStyles.headerIcon} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={[styles.newChatButton, themedStyles.newChatButton]} onPress={startNewChat}>
              <FontAwesome name="plus" size={16} color="#007aff" />
              <Text style={[styles.newChatButtonText, themedStyles.newChatButtonText]}>New Chat</Text>
            </TouchableOpacity>

            {isLoadingHistory ? (
              <ActivityIndicator style={styles.historyLoader} />
            ) : conversations.length === 0 ? (
              <View style={styles.historyEmpty}>
                <Text style={[styles.historyEmptyText, themedStyles.historyHint]}>No conversations yet</Text>
              </View>
            ) : (
              <FlatList
                data={conversations}
                renderItem={renderHistoryItem}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.historyList}
              />
            )}

            <Text style={[styles.historyHint, themedStyles.historyHint]}>Long press to delete</Text>
          </SafeAreaView>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  keyboardView: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#000",
    borderBottomWidth: 0.5,
    borderBottomColor: "#2d2d2d",
  },
  headerButton: {
    padding: 8,
  },
  headerTitleButton: {
    flexDirection: "row",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: "#fff",
  },
  emptyState: {
    flex: 1,
    justifyContent: "flex-start",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 60,
  },
  emptyIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#3b82f6",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: "600",
    color: "#fff",
    marginTop: 8,
  },
  emptySubtitle: {
    fontSize: 15,
    color: "#9ca3af",
    textAlign: "center",
    marginTop: 8,
    marginBottom: 32,
  },
  quickActionsContainer: {
    width: "100%",
    gap: 10,
  },
  quickActionButton: {
    backgroundColor: "transparent",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#3d3d3d",
  },
  quickActionText: {
    fontSize: 14,
    color: "#d1d5db",
    textAlign: "center",
  },
  messagesList: {
    padding: 16,
    paddingBottom: 70, // Account for input + tab bar
  },
  messageContainer: {
    marginBottom: 16,
  },
  userMessageRow: {
    alignItems: "flex-end",
  },
  userBubble: {
    backgroundColor: "#2e5baa",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    maxWidth: "80%",
  },
  assistantMessageRow: {
    alignItems: "flex-start",
  },
  errorBubble: {
    backgroundColor: "#7f1d1d",
  },
  userText: {
    color: "#fff",
    fontSize: 16,
    lineHeight: 22,
  },
  assistantText: {
    color: "#e5e5e5",
    fontSize: 16,
    lineHeight: 24,
  },
  errorText: {
    color: "#fca5a5",
  },
  messageActions: {
    flexDirection: "row",
    marginTop: 8,
    gap: 4,
  },
  messageActionButton: {
    padding: 8,
  },
  toolsUsed: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
  },
  toolsUsedText: {
    fontSize: 12,
    color: "#6b7280",
  },
  loadingIndicator: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    gap: 8,
  },
  loadingText: {
    fontSize: 14,
    color: "#9ca3af",
  },
  inputWrapper: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 60, // Account for tab bar
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: "#2d2d2d",
    borderRadius: 24,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 4,
  },
  attachButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  input: {
    flex: 1,
    backgroundColor: "transparent",
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontSize: 16,
    maxHeight: 120,
    color: "#fff",
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#007aff",
    justifyContent: "center",
    alignItems: "center",
  },
  voiceButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "transparent",
    justifyContent: "center",
    alignItems: "center",
  },
  voiceButtonRecording: {
    backgroundColor: "#ef4444",
  },
  // History Modal Styles
  historyModal: {
    flex: 1,
    backgroundColor: "#171717",
  },
  historyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: "#171717",
    borderBottomWidth: 0.5,
    borderBottomColor: "#2d2d2d",
  },
  historyHeaderTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#fff",
  },
  newChatButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    margin: 16,
    padding: 14,
    backgroundColor: "#2d2d2d",
    borderRadius: 12,
    borderWidth: 0,
  },
  newChatButtonText: {
    fontSize: 16,
    fontWeight: "500",
    color: "#fff",
  },
  historyLoader: {
    marginTop: 40,
  },
  historyList: {
    paddingHorizontal: 16,
  },
  historyEmpty: {
    alignItems: "center",
    paddingTop: 60,
  },
  historyEmptyText: {
    fontSize: 16,
    color: "#6b7280",
  },
  historyItem: {
    backgroundColor: "#2d2d2d",
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 0,
  },
  historyItemActive: {
    backgroundColor: "#3b82f6",
  },
  historyItemContent: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  historyTitle: {
    fontSize: 15,
    fontWeight: "500",
    color: "#fff",
    flex: 1,
    marginRight: 12,
  },
  historyTime: {
    fontSize: 12,
    color: "#9ca3af",
  },
  historyHint: {
    fontSize: 12,
    color: "#6b7280",
    textAlign: "center",
    padding: 16,
  },
  // Attachment styles
  attachmentPreview: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#000",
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
    backgroundColor: "#2d2d2d",
    justifyContent: "center",
    alignItems: "center",
  },
  removeAttachment: {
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
});
