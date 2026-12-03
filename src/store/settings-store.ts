// Ported from raven-ai base-ui/core/hooks/usePreference.tsx (model part).

import { secureJSONStorage } from '@/lib/token';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface ModelPreference {
  /** Model id. */
  model: string;
  /** Set when the model is served by one of the user's custom providers (BYOK). */
  providerId?: number;
}

interface SettingsStoreValue {
  /** Model for the next chat request; null means "auto" (the server default). */
  model: ModelPreference | null;
  setModel: (model: ModelPreference | null) => void;
}

export const useSettingsStore = create<SettingsStoreValue>()(
  persist(
    (set) => ({
      model: null,
      setModel: (model) => set({ model }),
    }),
    {
      name: 'raven.preference',
      storage: createJSONStorage(() => secureJSONStorage),
      partialize: ({ model }) => ({ model }),
    },
  ),
);
