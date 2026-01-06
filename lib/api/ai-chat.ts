import { supabase } from "@/lib/supabase/client";

const API_URL = process.env.EXPO_PUBLIC_API_URL || "https://donorally.vercel.app";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ToolResult {
  id: string;
  result: unknown;
}

export interface ChatResponse {
  content: string;
  toolCalls?: ToolCall[];
  toolResults?: ToolResult[];
  proposals?: Proposal[];
}

export interface Proposal {
  id: string;
  action: string;
  description: string;
  data: Record<string, unknown>;
}

export async function sendChatMessage(
  messages: ChatMessage[],
  onStream?: (chunk: string) => void
): Promise<ChatResponse> {
  // Get current session for auth
  const { data: { session } } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error("Not authenticated");
  }

  const response = await fetch(`${API_URL}/api/ai/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      messages,
      stream: false, // Start without streaming for simplicity
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Chat API error: ${error}`);
  }

  const data = await response.json();
  return data;
}

export async function confirmProposal(
  proposalId: string,
  confirmed: boolean
): Promise<{ success: boolean; message?: string }> {
  const { data: { session } } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error("Not authenticated");
  }

  const response = await fetch(`${API_URL}/api/ai/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      proposalId,
      confirmed,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Confirm API error: ${error}`);
  }

  return await response.json();
}

// Helper to format AI response with rich content
export function parseAIResponse(content: string): {
  text: string;
  lists?: string[][];
  highlights?: string[];
} {
  const result: {
    text: string;
    lists?: string[][];
    highlights?: string[];
  } = { text: content };

  // Extract bullet lists
  const listMatches = content.match(/^[\s]*[-•]\s+.+$/gm);
  if (listMatches) {
    result.lists = [listMatches.map(item => item.replace(/^[\s]*[-•]\s+/, ""))];
  }

  // Extract highlighted text (between ** or __)
  const highlightMatches = content.match(/\*\*([^*]+)\*\*|__([^_]+)__/g);
  if (highlightMatches) {
    result.highlights = highlightMatches.map(h => h.replace(/\*\*|__/g, ""));
  }

  return result;
}
