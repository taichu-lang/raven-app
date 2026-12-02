import { DEFAULT_MODEL } from "@/lib/chat-config";
import { create } from "zustand";

interface SettingsStoreValue {
  /** Model used for the next chat request. */
  model: string;
  setModel: (model: string) => void;
}

export const useSettingsStore = create<SettingsStoreValue>((set) => ({
  model: DEFAULT_MODEL,
  setModel: (model) => set({ model }),
}));
