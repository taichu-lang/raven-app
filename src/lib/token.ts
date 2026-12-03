import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Persists the auth token (JWT) — the mobile counterpart of raven-ai base-ui/platform/token.ts.
 * Native keeps it in the system keychain/keystore via expo-secure-store; web (dev only) falls back
 * to localStorage, which SecureStore does not support.
 *
 * The token is also cached in memory so request helpers can read it without awaiting storage.
 */

const TOKEN_KEY = 'raven.token';
const EXPIRES_KEY = 'raven.token.expires_at';

let cached: string | null = null;

const storage = {
  get: async (key: string): Promise<string | null> =>
    Platform.OS === 'web' ? globalThis.localStorage?.getItem(key) ?? null : SecureStore.getItemAsync(key),
  set: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  },
  remove: async (key: string): Promise<void> => {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
};

export const tokenStore = {
  /** The in-memory token; call `load` once at startup to populate it. */
  current: (): string | null => cached,

  /** Load the persisted token, dropping it when expired. */
  load: async (): Promise<string | null> => {
    const [token, expiresAt] = await Promise.all([storage.get(TOKEN_KEY), storage.get(EXPIRES_KEY)]);
    if (!token || (expiresAt && Number(expiresAt) * 1000 <= Date.now())) {
      cached = null;
      return null;
    }
    cached = token;
    return token;
  },

  /** `expiresAt` is a unix timestamp in seconds. */
  set: async (token: string, expiresAt: number): Promise<void> => {
    cached = token;
    await Promise.all([storage.set(TOKEN_KEY, token), storage.set(EXPIRES_KEY, String(expiresAt))]);
  },

  clear: async (): Promise<void> => {
    cached = null;
    await Promise.all([storage.remove(TOKEN_KEY), storage.remove(EXPIRES_KEY)]);
  },
};

/** A zustand persist storage backed by the same secure storage, for small preference values. */
export const secureJSONStorage = {
  getItem: (name: string) => storage.get(name),
  setItem: (name: string, value: string) => storage.set(name, value),
  removeItem: (name: string) => storage.remove(name),
};
