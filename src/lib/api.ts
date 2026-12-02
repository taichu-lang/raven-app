import type { ApiResponse, Conversation, ConversationView } from '@/types/chat';

import { API_URL } from './config';

/**
 * Ports of raven-ai base-ui/core/chat/api.ts and base-ui/core/layout/lib.ts.
 * Unlike the web versions these let network errors throw so callers can toast.
 */
export async function listConversations(
  from = 0,
  limit = 30,
  signal?: AbortSignal,
): Promise<Conversation[]> {
  const params = new URLSearchParams();
  params.set('from', from.toString());
  params.set('limit', limit.toString());
  const client = await fetch(`${API_URL}/api/v1/conversations?${params}`, { signal });
  const response = (await client.json()) as ApiResponse<Conversation[]>;
  return response.code === 0 ? response.data : [];
}

export async function getConversation(conversationId: string): Promise<ConversationView | null> {
  const client = await fetch(`${API_URL}/api/v1/conversations/${conversationId}`);
  const response = (await client.json()) as ApiResponse<ConversationView>;
  return response.code === 0 ? response.data : null;
}
