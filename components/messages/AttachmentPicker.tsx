import { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Alert,
  ActivityIndicator,
  Image,
  ScrollView,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import { Camera, Image as ImageIcon, FileText, X, Link2 } from "lucide-react-native";
import { supabase } from "@/lib/supabase/client";
import { useTheme } from "@/hooks/useTheme";

export interface Attachment {
  type: "image" | "file" | "link";
  uri: string;
  name?: string;
  mimeType?: string;
  size?: number;
  publicUrl?: string;
}

interface AttachmentPickerProps {
  visible: boolean;
  onClose: () => void;
  onAttachmentsChange: (attachments: Attachment[]) => void;
  attachments: Attachment[];
  maxAttachments?: number;
  onOpenGoogleDrive?: () => void;
}

export default function AttachmentPicker({
  visible,
  onClose,
  onAttachmentsChange,
  attachments,
  maxAttachments = 5,
  onOpenGoogleDrive,
}: AttachmentPickerProps) {
  const { colors, isDark } = useTheme();
  const [isUploading, setIsUploading] = useState(false);

  const pickImage = async (useCamera: boolean) => {
    try {
      // Request permissions
      if (useCamera) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== "granted") {
          Alert.alert("Permission Required", "Camera access is needed to take photos");
          return;
        }
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== "granted") {
          Alert.alert("Permission Required", "Photo library access is needed to select images");
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        selectionLimit: maxAttachments - attachments.length,
        quality: 0.8,
        ...(useCamera && {
          allowsMultipleSelection: false,
          selectionLimit: 1,
        }),
      });

      if (result.canceled || !result.assets.length) return;

      // Upload images to Supabase storage
      setIsUploading(true);
      const newAttachments: Attachment[] = [];

      for (const asset of result.assets) {
        try {
          const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${asset.uri.split(".").pop() || "jpg"}`;

          // Get the file blob
          const response = await fetch(asset.uri);
          const blob = await response.blob();

          // Upload to Supabase storage
          const { data, error } = await supabase.storage
            .from("sms-media")
            .upload(fileName, blob, {
              contentType: asset.mimeType || "image/jpeg",
              upsert: false,
            });

          if (error) throw error;

          // Get public URL
          const { data: urlData } = supabase.storage
            .from("sms-media")
            .getPublicUrl(fileName);

          newAttachments.push({
            type: "image",
            uri: asset.uri,
            name: asset.fileName || fileName,
            mimeType: asset.mimeType || "image/jpeg",
            size: asset.fileSize,
            publicUrl: urlData.publicUrl,
          });
        } catch (err) {
          console.error("Error uploading image:", err);
          Alert.alert("Upload Failed", "Failed to upload one or more images");
        }
      }

      onAttachmentsChange([...attachments, ...newAttachments]);
      onClose();
    } catch (error) {
      console.error("Error picking image:", error);
      Alert.alert("Error", "Failed to pick image");
    } finally {
      setIsUploading(false);
    }
  };

  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "image/*"],
        copyToCacheDirectory: true,
        multiple: true,
      });

      if (result.canceled || !result.assets.length) return;

      setIsUploading(true);
      const newAttachments: Attachment[] = [];

      for (const asset of result.assets) {
        try {
          const fileName = `${Date.now()}-${asset.name}`;

          const response = await fetch(asset.uri);
          const blob = await response.blob();

          const { data, error } = await supabase.storage
            .from("sms-media")
            .upload(fileName, blob, {
              contentType: asset.mimeType || "application/octet-stream",
              upsert: false,
            });

          if (error) throw error;

          const { data: urlData } = supabase.storage
            .from("sms-media")
            .getPublicUrl(fileName);

          newAttachments.push({
            type: "file",
            uri: asset.uri,
            name: asset.name,
            mimeType: asset.mimeType,
            size: asset.size,
            publicUrl: urlData.publicUrl,
          });
        } catch (err) {
          console.error("Error uploading file:", err);
        }
      }

      onAttachmentsChange([...attachments, ...newAttachments]);
      onClose();
    } catch (error) {
      console.error("Error picking document:", error);
    } finally {
      setIsUploading(false);
    }
  };

  const removeAttachment = (index: number) => {
    const newAttachments = attachments.filter((_, i) => i !== index);
    onAttachmentsChange(newAttachments);
  };

  const themedStyles = {
    modalOverlay: { backgroundColor: "rgba(0,0,0,0.5)" },
    sheet: { backgroundColor: isDark ? "#1c1c1e" : "#fff" },
    handle: { backgroundColor: isDark ? "#48484a" : "#e5e5ea" },
    title: { color: colors.text },
    optionText: { color: colors.text },
    optionSubtext: { color: colors.textSecondary },
    cancelText: { color: colors.tint },
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={[styles.modalOverlay, themedStyles.modalOverlay]}
        activeOpacity={1}
        onPress={onClose}
      >
        <View style={[styles.sheet, themedStyles.sheet]}>
          <View style={[styles.handle, themedStyles.handle]} />

          {isUploading ? (
            <View style={styles.uploadingContainer}>
              <ActivityIndicator size="large" color={colors.tint} />
              <Text style={[styles.uploadingText, themedStyles.optionText]}>
                Uploading...
              </Text>
            </View>
          ) : (
            <>
              <Text style={[styles.title, themedStyles.title]}>Add Attachment</Text>

              {/* Current attachments preview */}
              {attachments.length > 0 && (
                <ScrollView horizontal style={styles.attachmentsPreview} showsHorizontalScrollIndicator={false}>
                  {attachments.map((attachment, index) => (
                    <View key={index} style={styles.attachmentThumb}>
                      {attachment.type === "image" ? (
                        <Image source={{ uri: attachment.uri }} style={styles.thumbImage} />
                      ) : (
                        <View style={styles.thumbFile}>
                          <FileText size={24} color={colors.textSecondary} />
                        </View>
                      )}
                      <TouchableOpacity
                        style={styles.removeButton}
                        onPress={() => removeAttachment(index)}
                      >
                        <X size={14} color="#fff" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              )}

              <View style={styles.options}>
                <TouchableOpacity
                  style={styles.option}
                  onPress={() => pickImage(true)}
                >
                  <View style={[styles.optionIcon, { backgroundColor: "#f97316" }]}>
                    <Camera size={24} color="#fff" />
                  </View>
                  <View style={styles.optionContent}>
                    <Text style={[styles.optionText, themedStyles.optionText]}>Camera</Text>
                    <Text style={[styles.optionSubtext, themedStyles.optionSubtext]}>Take a photo</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.option}
                  onPress={() => pickImage(false)}
                >
                  <View style={[styles.optionIcon, { backgroundColor: "#22c55e" }]}>
                    <ImageIcon size={24} color="#fff" />
                  </View>
                  <View style={styles.optionContent}>
                    <Text style={[styles.optionText, themedStyles.optionText]}>Photo Library</Text>
                    <Text style={[styles.optionSubtext, themedStyles.optionSubtext]}>Choose from gallery</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.option}
                  onPress={pickDocument}
                >
                  <View style={[styles.optionIcon, { backgroundColor: "#3b82f6" }]}>
                    <FileText size={24} color="#fff" />
                  </View>
                  <View style={styles.optionContent}>
                    <Text style={[styles.optionText, themedStyles.optionText]}>Files</Text>
                    <Text style={[styles.optionSubtext, themedStyles.optionSubtext]}>Browse documents</Text>
                  </View>
                </TouchableOpacity>

                {onOpenGoogleDrive && (
                  <TouchableOpacity
                    style={styles.option}
                    onPress={() => {
                      onClose();
                      onOpenGoogleDrive();
                    }}
                  >
                    <View style={[styles.optionIcon, { backgroundColor: "#8b5cf6" }]}>
                      <Link2 size={24} color="#fff" />
                    </View>
                    <View style={styles.optionContent}>
                      <Text style={[styles.optionText, themedStyles.optionText]}>Google Drive</Text>
                      <Text style={[styles.optionSubtext, themedStyles.optionSubtext]}>Share a link</Text>
                    </View>
                  </TouchableOpacity>
                )}
              </View>

              <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
                <Text style={[styles.cancelText, themedStyles.cancelText]}>Cancel</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 34,
  },
  handle: {
    width: 36,
    height: 5,
    borderRadius: 3,
    alignSelf: "center",
    marginTop: 8,
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 16,
  },
  uploadingContainer: {
    padding: 40,
    alignItems: "center",
    gap: 12,
  },
  uploadingText: {
    fontSize: 16,
  },
  attachmentsPreview: {
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  attachmentThumb: {
    width: 72,
    height: 72,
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
    backgroundColor: "#f1f5f9",
    justifyContent: "center",
    alignItems: "center",
  },
  removeButton: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#ef4444",
    justifyContent: "center",
    alignItems: "center",
  },
  options: {
    paddingHorizontal: 16,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    gap: 16,
  },
  optionIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  optionContent: {
    flex: 1,
  },
  optionText: {
    fontSize: 17,
    fontWeight: "500",
  },
  optionSubtext: {
    fontSize: 13,
    marginTop: 2,
  },
  cancelButton: {
    marginTop: 16,
    paddingVertical: 16,
    alignItems: "center",
  },
  cancelText: {
    fontSize: 17,
    fontWeight: "500",
  },
});
