// Ported from raven-ai base-ui/core/hooks/useAuth.tsx. The token lives in the secure store
// (src/lib/token.ts); this store only holds the session state the UI renders.

import { ApiError, getMe, login as loginRequest, setUnauthorizedHandler } from '@/lib/api';
import { tokenStore } from '@/lib/token';
import { ApiCode, type LoginRequest, type User } from '@/types/chat';
import { create } from 'zustand';

/** `unknown` means the session has not been checked yet (the app has just started). */
export type AuthStatus = 'unknown' | 'authenticated' | 'anonymous';

interface AuthState {
  user: User | null;
  status: AuthStatus;

  /** Verify the persisted token with the backend. Called once at startup. */
  restore: () => Promise<void>;

  /** Returns the business code: ApiCode.OK on success. */
  login: (req: LoginRequest) => Promise<number>;

  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()((set) => {
  const signOut = () => {
    void tokenStore.clear().catch(() => {});
    set({ user: null, status: 'anonymous' });
  };

  setUnauthorizedHandler(signOut);

  return {
    user: null,
    status: 'unknown',

    restore: async () => {
      let token: string | null = null;
      try {
        token = await tokenStore.load();
      } catch {
        // Unreadable keychain entry: treat as signed out.
      }
      if (!token) {
        set({ user: null, status: 'anonymous' });
        return;
      }

      try {
        const user = await getMe();
        set({ user, status: 'authenticated' });
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.code === ApiCode.UserAbsent)) {
          signOut();
          return;
        }
        // Network or server error: keep the token, it may still be valid. Let the user in; requests
        // that fail with 401 sign them out.
        set({ status: 'authenticated' });
      }
    },

    login: async (req) => {
      try {
        const { token, expires_at, ...user } = await loginRequest(req);
        await tokenStore.set(token, expires_at);
        set({ user, status: 'authenticated' });
        return ApiCode.OK;
      } catch (err) {
        return err instanceof ApiError ? err.code : ApiCode.System;
      }
    },

    logout: async () => {
      signOut();
    },
  };
});
