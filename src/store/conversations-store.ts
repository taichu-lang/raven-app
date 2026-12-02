import { listConversations } from "@/lib/api";
import type { Conversation } from "@/types/chat";
import { create } from "zustand";

interface ConversationsStoreValue {
  conversations: Conversation[];
  loading: boolean;

  /** Reload the most recent page of conversations. Pagination is deferred. */
  refresh: () => Promise<void>;
}

export const useConversationsStore = create<ConversationsStoreValue>((set) => ({
  conversations: [],
  loading: false,

  refresh: async () => {
    set({ loading: true });
    try {
      const conversations = await listConversations(0, 30);
      set({ conversations });
    } finally {
      set({ loading: false });
    }
  },
}));
