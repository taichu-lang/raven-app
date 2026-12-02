// Ported from raven-ai base-ui/core/hooks/useDraftMessage.tsx.
// Carries the first message from the new-chat screen to the conversation screen.

import type { Skill } from "@/types/chat";
import { create } from "zustand";

export interface DraftMessage {
  content: string;
  conversationID: string;
  skills?: Skill[];
}

interface DraftMessageValue {
  message?: DraftMessage;

  setDraft: (message: DraftMessage) => void;
  clearDraft: () => void;
}

export const useDraftStore = create<DraftMessageValue>((set) => ({
  message: undefined,

  setDraft: (message) => {
    set({ message });
  },

  clearDraft: () => {
    set({ message: undefined });
  },
}));
