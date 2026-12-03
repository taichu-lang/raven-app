// Model catalog and skill marketplace, loaded once per session and shared by the composers.
// Web reference: base-ui/core/hooks/useModelCatalog.tsx and the platform skills loader.

import { listModels, listSkills } from '@/lib/api';
import type { ModelCatalog, Skill } from '@/types/chat';
import { create } from 'zustand';

type LoadState = 'idle' | 'loading' | 'loaded' | 'error';

interface CatalogStoreValue {
  models: ModelCatalog[];
  modelsState: LoadState;
  skills: Skill[];
  skillsState: LoadState;

  /** Load the catalogs unless already loaded or loading; `force` reloads. */
  loadModels: (force?: boolean) => Promise<void>;
  loadSkills: (force?: boolean) => Promise<void>;
  reset: () => void;
}

export const useCatalogStore = create<CatalogStoreValue>()((set, get) => ({
  models: [],
  modelsState: 'idle',
  skills: [],
  skillsState: 'idle',

  loadModels: async (force = false) => {
    const { modelsState } = get();
    if (modelsState === 'loading' || (modelsState === 'loaded' && !force)) {
      return;
    }
    set({ modelsState: 'loading' });
    try {
      set({ models: await listModels(), modelsState: 'loaded' });
    } catch {
      set({ modelsState: 'error' });
    }
  },

  loadSkills: async (force = false) => {
    const { skillsState } = get();
    if (skillsState === 'loading' || (skillsState === 'loaded' && !force)) {
      return;
    }
    set({ skillsState: 'loading' });
    try {
      const listing = await listSkills();
      set({
        skills: listing.map(({ name, description, source, version }) => ({
          name,
          description,
          source,
          version,
        })),
        skillsState: 'loaded',
      });
    } catch {
      set({ skillsState: 'error' });
    }
  },

  // The catalogs depend on the user (custom providers), so drop them on sign-out.
  reset: () => set({ models: [], modelsState: 'idle', skills: [], skillsState: 'idle' }),
}));
