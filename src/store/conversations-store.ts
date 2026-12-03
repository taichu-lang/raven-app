import { listConversations } from '@/lib/api';
import type { Conversation } from '@/types/chat';
import { create } from 'zustand';

const PAGE_SIZE = 20;

interface ConversationsStoreValue {
  conversations: Conversation[];
  loading: boolean;
  loadingMore: boolean;
  /** False once a page shorter than PAGE_SIZE arrived. */
  hasMore: boolean;

  /**
   * Reload the most recent page of conversations. `silent` skips the loading flag, for background
   * syncs that should not show the pull-to-refresh spinner.
   */
  refresh: (options?: { silent?: boolean }) => Promise<void>;

  /** Append the next (older) page; cursor pagination by `id`. */
  loadMore: () => Promise<void>;

  reset: () => void;
}

export const useConversationsStore = create<ConversationsStoreValue>((set, get) => ({
  conversations: [],
  loading: false,
  loadingMore: false,
  hasMore: true,

  refresh: async ({ silent = false } = {}) => {
    if (!silent) {
      set({ loading: true });
    }
    try {
      const conversations = await listConversations(0, PAGE_SIZE);
      set({ conversations, hasMore: conversations.length === PAGE_SIZE });
    } finally {
      if (!silent) {
        set({ loading: false });
      }
    }
  },

  loadMore: async () => {
    const { conversations, loading, loadingMore, hasMore } = get();
    const last = conversations.at(-1);
    if (loading || loadingMore || !hasMore || !last) {
      return;
    }
    set({ loadingMore: true });
    try {
      const page = await listConversations(last.id, PAGE_SIZE);
      set((state) => {
        const known = new Set(state.conversations.map((c) => c.conversation_id));
        return {
          conversations: [
            ...state.conversations,
            ...page.filter((c) => !known.has(c.conversation_id)),
          ],
          hasMore: page.length === PAGE_SIZE,
        };
      });
    } finally {
      set({ loadingMore: false });
    }
  },

  reset: () => set({ conversations: [], hasMore: true }),
}));
