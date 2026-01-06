import { Audio } from "expo-av";
import { supabase } from "@/lib/supabase/client";

const API_URL = process.env.EXPO_PUBLIC_API_URL || "https://donorally.vercel.app";

interface TTSOptions {
  voice?: "alloy" | "ash" | "coral" | "echo" | "fable" | "onyx" | "nova" | "sage" | "shimmer";
  playbackSpeed?: number;
}

class TTSService {
  private sound: Audio.Sound | null = null;
  private isPlaying: boolean = false;

  async speak(text: string, options: TTSOptions = {}): Promise<void> {
    const { voice = "coral", playbackSpeed = 1.0 } = options;

    // Stop any existing playback
    await this.stop();

    try {
      // Get auth session for API call
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error("Not authenticated");
      }

      // Truncate text to avoid excessive API costs
      const truncatedText = text.slice(0, 4096);

      // Fetch audio from TTS API
      const response = await fetch(`${API_URL}/api/ai/tts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ text: truncatedText, voice }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`TTS request failed: ${errorText}`);
      }

      // Get audio blob
      const audioBlob = await response.blob();

      // Convert blob to base64 data URI
      const base64Audio = await this.blobToBase64(audioBlob);

      // Configure audio mode for playback
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
      });

      // Create and play sound
      const { sound } = await Audio.Sound.createAsync(
        { uri: base64Audio },
        {
          shouldPlay: true,
          rate: playbackSpeed,
          shouldCorrectPitch: true,
        }
      );

      this.sound = sound;
      this.isPlaying = true;

      // Set up completion handler
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) {
          this.cleanup();
        }
      });
    } catch (error) {
      console.error("TTS error:", error);
      this.cleanup();
      throw error;
    }
  }

  async stop(): Promise<void> {
    if (this.sound) {
      try {
        await this.sound.stopAsync();
      } catch (e) {
        // Ignore errors when stopping
      }
      this.cleanup();
    }
  }

  private async cleanup(): Promise<void> {
    if (this.sound) {
      try {
        await this.sound.unloadAsync();
      } catch (e) {
        // Ignore unload errors
      }
      this.sound = null;
    }
    this.isPlaying = false;
  }

  private blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result);
        } else {
          reject(new Error("Failed to convert blob to base64"));
        }
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  getIsPlaying(): boolean {
    return this.isPlaying;
  }
}

// Singleton instance
export const ttsService = new TTSService();

// React hook for TTS
import { useState, useCallback } from "react";

export function useTTS() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const speak = useCallback(async (text: string, options?: TTSOptions) => {
    setError(null);
    setIsGenerating(true);

    try {
      await ttsService.speak(text, options);
      setIsSpeaking(true);
      setIsGenerating(false);

      // Monitor playback status
      const checkInterval = setInterval(() => {
        if (!ttsService.getIsPlaying()) {
          setIsSpeaking(false);
          clearInterval(checkInterval);
        }
      }, 500);
    } catch (err) {
      setError((err as Error).message);
      setIsGenerating(false);
      setIsSpeaking(false);
    }
  }, []);

  const stop = useCallback(async () => {
    await ttsService.stop();
    setIsSpeaking(false);
  }, []);

  return {
    speak,
    stop,
    isSpeaking,
    isGenerating,
    error,
  };
}
