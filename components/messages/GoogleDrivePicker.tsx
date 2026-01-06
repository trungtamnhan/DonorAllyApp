import { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  FlatList,
  TextInput,
  ActivityIndicator,
  Alert,
} from "react-native";
import {
  X,
  Search,
  Folder,
  FileText,
  Image as ImageIcon,
  File,
  ChevronRight,
  Check,
  RefreshCw,
} from "lucide-react-native";
import { supabase } from "@/lib/supabase/client";
import { useTheme } from "@/hooks/useTheme";

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  iconLink?: string;
  webViewLink?: string;
}

interface GoogleDrivePickerProps {
  visible: boolean;
  onClose: () => void;
  onSelectFile: (file: DriveFile, shareableLink: string) => void;
}

export default function GoogleDrivePicker({
  visible,
  onClose,
  onSelectFile,
}: GoogleDrivePickerProps) {
  const { colors, isDark } = useTheme();
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isCheckingConnection, setIsCheckingConnection] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentFolder, setCurrentFolder] = useState<{ id: string; name: string } | null>(null);
  const [folderStack, setFolderStack] = useState<{ id: string; name: string }[]>([]);
  const [selectedFile, setSelectedFile] = useState<DriveFile | null>(null);
  const [isSharing, setIsSharing] = useState(false);

  const themedStyles = {
    container: { backgroundColor: isDark ? "#000" : "#fff" },
    header: { backgroundColor: isDark ? "#1c1c1e" : "#f8fafc", borderBottomColor: isDark ? "#38383a" : "#e2e8f0" },
    title: { color: colors.text },
    searchInput: { backgroundColor: isDark ? "#2c2c2e" : "#f1f5f9", color: colors.text },
    fileItem: { backgroundColor: isDark ? "#1c1c1e" : "#fff", borderBottomColor: isDark ? "#38383a" : "#f1f5f9" },
    fileName: { color: colors.text },
    fileInfo: { color: colors.textSecondary },
    emptyText: { color: colors.textSecondary },
    breadcrumb: { color: colors.textSecondary },
    breadcrumbActive: { color: colors.tint },
  };

  const checkConnection = useCallback(async () => {
    setIsCheckingConnection(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setIsConnected(false);
        return;
      }

      const response = await fetch(
        `${process.env.EXPO_PUBLIC_API_URL}/api/google/drive/status`,
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        }
      );

      const data = await response.json();
      setIsConnected(data.connected);
    } catch (error) {
      console.error("Error checking drive connection:", error);
      setIsConnected(false);
    } finally {
      setIsCheckingConnection(false);
    }
  }, []);

  const fetchFiles = useCallback(async (folderId?: string, query?: string) => {
    setIsLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const params = new URLSearchParams();
      if (folderId) params.append("folderId", folderId);
      if (query) params.append("q", query);

      const response = await fetch(
        `${process.env.EXPO_PUBLIC_API_URL}/api/google/drive/files?${params}`,
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        }
      );

      if (!response.ok) throw new Error("Failed to fetch files");

      const data = await response.json();
      setFiles(data.files || []);
    } catch (error) {
      console.error("Error fetching files:", error);
      Alert.alert("Error", "Failed to load files from Google Drive");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      checkConnection();
    }
  }, [visible, checkConnection]);

  useEffect(() => {
    if (visible && isConnected) {
      fetchFiles(currentFolder?.id);
    }
  }, [visible, isConnected, currentFolder, fetchFiles]);

  const handleSearch = () => {
    if (searchQuery.trim()) {
      fetchFiles(undefined, searchQuery);
    } else {
      fetchFiles(currentFolder?.id);
    }
  };

  const navigateToFolder = (folder: DriveFile) => {
    if (currentFolder) {
      setFolderStack([...folderStack, currentFolder]);
    }
    setCurrentFolder({ id: folder.id, name: folder.name });
    setSearchQuery("");
  };

  const navigateBack = () => {
    if (folderStack.length > 0) {
      const newStack = [...folderStack];
      const previousFolder = newStack.pop();
      setFolderStack(newStack);
      setCurrentFolder(previousFolder || null);
    } else {
      setCurrentFolder(null);
    }
  };

  const handleSelectFile = async (file: DriveFile) => {
    if (file.mimeType === "application/vnd.google-apps.folder") {
      navigateToFolder(file);
      return;
    }

    setSelectedFile(file);
    setIsSharing(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated");

      const response = await fetch(
        `${process.env.EXPO_PUBLIC_API_URL}/api/google/drive/share`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ fileId: file.id }),
        }
      );

      if (!response.ok) throw new Error("Failed to create shareable link");

      const data = await response.json();
      onSelectFile(file, data.webViewLink);
      onClose();
    } catch (error) {
      console.error("Error sharing file:", error);
      Alert.alert("Error", "Failed to create shareable link");
    } finally {
      setIsSharing(false);
      setSelectedFile(null);
    }
  };

  const getFileIcon = (mimeType: string) => {
    if (mimeType === "application/vnd.google-apps.folder") {
      return <Folder size={24} color="#f59e0b" />;
    }
    if (mimeType.startsWith("image/") || mimeType.includes("photo")) {
      return <ImageIcon size={24} color="#22c55e" />;
    }
    if (mimeType.includes("document") || mimeType.includes("word")) {
      return <FileText size={24} color="#3b82f6" />;
    }
    if (mimeType.includes("spreadsheet") || mimeType.includes("excel")) {
      return <FileText size={24} color="#22c55e" />;
    }
    if (mimeType.includes("presentation") || mimeType.includes("powerpoint")) {
      return <FileText size={24} color="#f97316" />;
    }
    if (mimeType.includes("pdf")) {
      return <FileText size={24} color="#ef4444" />;
    }
    return <File size={24} color={colors.textSecondary} />;
  };

  const formatFileSize = (bytes?: string) => {
    if (!bytes) return "";
    const size = parseInt(bytes);
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  };

  const renderFile = ({ item }: { item: DriveFile }) => {
    const isFolder = item.mimeType === "application/vnd.google-apps.folder";
    const isSelected = selectedFile?.id === item.id;

    return (
      <TouchableOpacity
        style={[styles.fileItem, themedStyles.fileItem, isSelected && styles.fileItemSelected]}
        onPress={() => handleSelectFile(item)}
        disabled={isSharing}
      >
        <View style={styles.fileIcon}>{getFileIcon(item.mimeType)}</View>
        <View style={styles.fileContent}>
          <Text style={[styles.fileName, themedStyles.fileName]} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={[styles.fileInfo, themedStyles.fileInfo]}>
            {formatFileSize(item.size)}
            {item.modifiedTime && ` • ${new Date(item.modifiedTime).toLocaleDateString()}`}
          </Text>
        </View>
        {isSelected && isSharing ? (
          <ActivityIndicator size="small" color={colors.tint} />
        ) : isFolder ? (
          <ChevronRight size={20} color={colors.textSecondary} />
        ) : (
          <Check size={20} color="transparent" />
        )}
      </TouchableOpacity>
    );
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, themedStyles.container]}>
        {/* Header */}
        <View style={[styles.header, themedStyles.header]}>
          <View style={styles.headerTop}>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <X size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.title, themedStyles.title]}>Google Drive</Text>
            <TouchableOpacity onPress={() => fetchFiles(currentFolder?.id)} style={styles.refreshButton}>
              <RefreshCw size={20} color={colors.tint} />
            </TouchableOpacity>
          </View>

          {/* Search */}
          <View style={styles.searchContainer}>
            <View style={[styles.searchInput, themedStyles.searchInput]}>
              <Search size={18} color={colors.textSecondary} />
              <TextInput
                style={[styles.searchTextInput, { color: colors.text }]}
                placeholder="Search files..."
                placeholderTextColor={colors.textSecondary}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onSubmitEditing={handleSearch}
                returnKeyType="search"
              />
            </View>
          </View>

          {/* Breadcrumb */}
          {(currentFolder || folderStack.length > 0) && (
            <View style={styles.breadcrumb}>
              <TouchableOpacity onPress={() => { setCurrentFolder(null); setFolderStack([]); }}>
                <Text style={[styles.breadcrumbText, themedStyles.breadcrumbActive]}>My Drive</Text>
              </TouchableOpacity>
              {folderStack.map((folder, index) => (
                <View key={folder.id} style={styles.breadcrumbItem}>
                  <Text style={[styles.breadcrumbText, themedStyles.breadcrumb]}> / </Text>
                  <TouchableOpacity onPress={() => {
                    setCurrentFolder(folder);
                    setFolderStack(folderStack.slice(0, index));
                  }}>
                    <Text style={[styles.breadcrumbText, themedStyles.breadcrumbActive]}>{folder.name}</Text>
                  </TouchableOpacity>
                </View>
              ))}
              {currentFolder && (
                <View style={styles.breadcrumbItem}>
                  <Text style={[styles.breadcrumbText, themedStyles.breadcrumb]}> / </Text>
                  <Text style={[styles.breadcrumbText, themedStyles.breadcrumb]}>{currentFolder.name}</Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Content */}
        {isCheckingConnection ? (
          <View style={styles.centerContent}>
            <ActivityIndicator size="large" color={colors.tint} />
            <Text style={[styles.emptyText, themedStyles.emptyText]}>Connecting...</Text>
          </View>
        ) : !isConnected ? (
          <View style={styles.centerContent}>
            <Text style={[styles.emptyTitle, themedStyles.fileName]}>Google Drive Not Connected</Text>
            <Text style={[styles.emptyText, themedStyles.emptyText]}>
              Connect your Google Drive in the web dashboard to access files here.
            </Text>
          </View>
        ) : isLoading ? (
          <View style={styles.centerContent}>
            <ActivityIndicator size="large" color={colors.tint} />
          </View>
        ) : (
          <FlatList
            data={files}
            renderItem={renderFile}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.centerContent}>
                <Text style={[styles.emptyText, themedStyles.emptyText]}>
                  No files found
                </Text>
              </View>
            }
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingTop: 60,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  closeButton: {
    padding: 4,
  },
  title: {
    fontSize: 17,
    fontWeight: "600",
  },
  refreshButton: {
    padding: 4,
  },
  searchContainer: {
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  searchInput: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 8,
  },
  searchTextInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 0,
  },
  breadcrumb: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  breadcrumbItem: {
    flexDirection: "row",
  },
  breadcrumbText: {
    fontSize: 13,
  },
  listContent: {
    flexGrow: 1,
  },
  fileItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  fileItemSelected: {
    backgroundColor: "rgba(59, 130, 246, 0.1)",
  },
  fileIcon: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
  },
  fileContent: {
    flex: 1,
  },
  fileName: {
    fontSize: 16,
    fontWeight: "500",
  },
  fileInfo: {
    fontSize: 13,
    marginTop: 2,
  },
  centerContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
  },
  emptyText: {
    fontSize: 15,
    textAlign: "center",
  },
});
