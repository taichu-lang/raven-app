import {
  ApiCode,
  type ApiResponse,
  type Balance,
  type Conversation,
  type ConversationView,
  type LoginRequest,
  type ModelCatalog,
  type SkillListing,
  type User,
  type UserAuth,
} from '@/types/chat';

import { API_URL } from './config';
import { tokenStore } from './token';

/**
 * REST client of raven-agents-pro (docs/rest-api.en.mdx). Ports of raven-ai base-ui's fetch helpers,
 * plus the bearer token the web version gets from its HttpOnly cookie proxy.
 *
 * Unlike the web helpers these let network errors throw so callers can toast.
 */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

// Registered by the auth store: an expired/invalid token signs the user out. Kept as a hook rather
// than an import so this module does not depend on the store.
let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: () => void) {
  unauthorizedHandler = handler;
}

/** Headers for an authenticated request; the SSE client uses it too. */
export function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = tokenStore.current();
  return { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra };
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: authHeaders(init.headers as Record<string, string> | undefined),
  });
  if (response.status === 401 && tokenStore.current()) {
    unauthorizedHandler?.();
  }
  return response;
}

/** Fetch an enveloped endpoint and unwrap `data`; a non-zero `code` throws ApiError. */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await apiFetch(path, init);
  let body: ApiResponse<T> | null = null;
  try {
    body = (await response.json()) as ApiResponse<T>;
  } catch {
    // Empty or non-JSON body (ex: 403 from the admin middleware).
  }
  if (!body) {
    throw new ApiError(response.status, ApiCode.System, `HTTP ${response.status}`);
  }
  if (body.code !== ApiCode.OK) {
    const message =
      body.message || (typeof body.data === 'string' ? body.data : `HTTP ${response.status}`);
    throw new ApiError(response.status, body.code, message);
  }
  return body.data;
}

function json(body: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function page(from: number, limit: number): string {
  const params = new URLSearchParams();
  params.set('from', from.toString());
  params.set('limit', limit.toString());
  return params.toString();
}

// {@ Auth
export const login = (req: LoginRequest) => request<UserAuth>('/api/v1/auth/login', json(req));

export const sendOtp = (email: string) => request<unknown>('/api/v1/auth/otp/send', json({ email }));

export const getMe = () => request<User>('/api/v1/auth/me');
// @}

/** The model catalog is returned as a bare array, without the response envelope. */
export async function listModels(signal?: AbortSignal): Promise<ModelCatalog[]> {
  const response = await apiFetch('/api/v1/models', { signal });
  if (!response.ok) {
    throw new ApiError(response.status, ApiCode.System, `HTTP ${response.status}`);
  }
  const models = (await response.json()) as ModelCatalog[] | null;
  return models ?? [];
}

export const listSkills = async (from = 0, limit = 100) =>
  (await request<SkillListing[] | null>(`/api/v1/skills?${page(from, limit)}`)) ?? [];

/** `from` is the `id` of the last conversation of the previous page; 0 starts from the newest. */
export const listConversations = async (from = 0, limit = 20, signal?: AbortSignal) =>
  (await request<Conversation[] | null>(`/api/v1/conversations?${page(from, limit)}`, { signal })) ??
  [];

/** Returns null when the conversation does not exist (yet). */
export async function getConversation(conversationId: string): Promise<ConversationView | null> {
  try {
    return await request<ConversationView>(
      `/api/v1/conversations/${encodeURIComponent(conversationId)}`,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export const getBalance = () => request<Balance>('/api/v1/billing/balance');

export function chatUrl(conversationId: string, providerId?: number): string {
  const query = providerId ? `?provider_id=${providerId}` : '';
  return `${API_URL}/api/v1/chat/${encodeURIComponent(conversationId)}${query}`;
}
