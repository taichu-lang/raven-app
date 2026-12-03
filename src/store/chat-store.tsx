// Ported from raven-ai hero-next/core/chat/ChatViewContext.tsx + ActiveTurnContext.tsx.
//
// One store per conversation screen holds both halves of the web design:
//   - the chat view: the finished turns of the conversation;
//   - the active turn: the turn in flight and the request that carries it.
// The active turn is appended to `turns` once it settles, so it is never rendered in both places.

import { createContext, useContext, useState, type ReactNode } from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';

import {
  applyToolCallResults,
  collectMessageContents,
  mergeToolCallResults,
  pendingQuestions,
  type HumanConfirmation,
  type Message,
  type ToolResultContent,
  type Turn,
  type TurnStatus,
} from '@/types/chat';

export type ChatStatus = 'idle' | 'sending' | 'reasoning' | 'streaming' | 'approval';

/**
 * Life cycle of a turn here:
 *
 *   beginRequest -> startTurn -> (onReasoningStream | onStream | onStreamDone | onToolCall | onToolResult)*
 *                -> endTurn                 the turn settles into the conversation
 *                -> failTurn                the stream broke; the partial turn settles as "failed"
 *                -> cancelRequest           the user stopped it; the partial turn settles as "interrupted"
 *
 * A turn waiting for human approval stays open across turn.end: the backend sends turn.end to
 * release the turn's resources, but the turn resumes after the answer, through a new request.
 */
export interface ChatStoreValue {
  // {@ Chat view
  /** Finished turns, oldest first. */
  turns: Turn[];
  /** The history of the conversation is being fetched. */
  loading: boolean;
  // @}

  // {@ Active turn
  status: ChatStatus;
  /** The turn in flight, or null. Messages land here iteration by iteration (llm.complete). */
  turn: Turn | null;
  /**
   * The assistant message of the iteration still being generated (reasoning or text). Ephemeral:
   * onStreamDone replaces it with the complete message of llm.complete.
   */
  draft: Message | null;
  /** Tool calls requested but not finished yet. */
  runningToolCalls: number;
  /** Pending human-in-the-loop questions. */
  confirmation: HumanConfirmation[];
  /**
   * The AbortController of the in-flight request. Owned by the store rather than the composer: a
   * request can outlive the component that started it (the first turn is submitted on the new-chat
   * screen and streams into the conversation screen).
   */
  abortController: AbortController | null;
  // @}

  actions: ChatActions;
}

export interface ChatActions {
  setLoading: (loading: boolean) => void;

  /**
   * Replace the turns with the persisted history. Tool results are attached to their calls (the
   * shape the streaming path produces too). A trailing turn paused on a question is reopened as the
   * active turn so the user can answer it.
   */
  hydrate: (turns: Turn[]) => void;

  /** A new request: abort the previous one, dismiss any pending confirmation, return a controller. */
  beginRequest: () => AbortController;

  /** The request's stream closed: unregister its controller (ignored if already superseded). */
  endRequest: (controller: AbortController) => void;

  /** The user stopped the request: abort it and settle the partial turn as interrupted. */
  cancelRequest: () => void;

  /** turn.start. A resumed turn (same seq, or no user message) continues the open turn. */
  startTurn: (seq: number, messages: Message[]) => void;

  /** turn.end. Settles the turn unless it waits for approval; `latest` is the backend record. */
  endTurn: (latest?: Partial<Turn>) => void;

  /** The request broke: settle the partial turn as failed (ignored if superseded). */
  failTurn: (controller: AbortController) => void;

  /** llm.delta. */
  onStream: (id: string, chunk: string) => void;

  /** llm.reasoning.delta. */
  onReasoningStream: (id: string, chunk: string) => void;

  /** llm.complete: land the complete message of the iteration in the turn. */
  onStreamDone: (message: Message) => void;

  /** tool.call. */
  onToolCall: () => void;

  /** tool.result: attach results to the matching tool calls. */
  onToolResult: (results: ToolResultContent[]) => void;

  /** runtime.hitl: the agent asks the user, and waits. */
  onConfirmation: (confirmation: HumanConfirmation[]) => void;
}

function newTurn(seq: number, messages: Message[]): Turn {
  return {
    conversation_id: '',
    messages,
    turn_seq: seq,
    status: 'running',
    tokens_used: 0,
    iterations: 0,
    created_at: 0,
    updated_at: 0,
    annotations: [],
  };
}

export function createChatStore(): StoreApi<ChatStoreValue> {
  return createStore<ChatStoreValue>()((set, get) => {
    // Close the open turn: leave the active state first, then hand the turn over.
    const settle = (status: TurnStatus) => {
      const { turn, draft } = get();
      // Keep what was streamed so far of an unfinished iteration.
      const messages =
        turn && draft && status !== 'done' ? [...turn.messages, draft] : turn?.messages;
      set((state) => ({
        turn: null,
        draft: null,
        status: 'idle',
        runningToolCalls: 0,
        confirmation: [],
        turns: turn && messages ? [...state.turns, { ...turn, messages, status }] : state.turns,
      }));
    };

    const actions: ChatActions = {
      setLoading: (loading) => set({ loading }),

      hydrate: (history) => {
        const turns = history.map((turn) => ({
          ...turn,
          messages: mergeToolCallResults(turn.messages ?? []),
        }));
        const last = turns.at(-1);
        const confirmation = last?.status === 'waiting_approval' ? pendingQuestions(last) : [];
        if (last && confirmation.length > 0) {
          set({
            turns: turns.slice(0, -1),
            turn: { ...last, status: 'running' },
            confirmation,
            status: 'approval',
          });
          return;
        }
        set({ turns });
      },

      beginRequest: () => {
        get().abortController?.abort();
        const controller = new AbortController();
        set({ abortController: controller, status: 'sending', confirmation: [] });
        return controller;
      },

      endRequest: (controller) => {
        if (get().abortController === controller) {
          set({ abortController: null });
        }
      },

      cancelRequest: () => {
        get().abortController?.abort();
        // The aborted stream never delivers turn.end, so settle here.
        set({ abortController: null });
        if (get().turn) {
          settle('interrupted');
        } else {
          set({ status: 'idle', draft: null, runningToolCalls: 0, confirmation: [] });
        }
      },

      startTurn: (seq, messages) => {
        const { turn } = get();
        if (turn && (messages.length === 0 || turn.turn_seq === seq)) {
          set({ status: 'streaming' });
          return;
        }
        set({ turn: newTurn(seq, messages), draft: null, status: 'streaming' });
      },

      endTurn: (latest) => {
        // The messages were assembled from the stream, so keep them; take the rest (seq, token
        // usage, iterations, timestamps, annotations...) from the backend's authoritative record.
        if (latest && typeof latest === 'object') {
          const meta = { ...latest };
          delete meta.messages;
          delete meta.status;
          set(({ turn }) => (turn ? { turn: { ...turn, ...meta } } : {}));
        }
        if (get().confirmation.length > 0) {
          set({ status: 'approval', draft: null, runningToolCalls: 0 });
          return;
        }
        settle(latest?.status === 'failed' ? 'failed' : 'done');
      },

      failTurn: (controller) => {
        if (get().abortController !== controller) {
          return;
        }
        if (get().turn) {
          settle('failed');
        } else {
          // Failed before turn.start (ex: HTTP error): nothing to keep.
          set({ status: 'idle', draft: null, runningToolCalls: 0, confirmation: [] });
        }
      },

      onStream: (id, chunk) =>
        set(({ draft }) => ({
          status: 'streaming',
          // The model is called only after all tools finish, so the first chunk means none runs.
          runningToolCalls: 0,
          // Text only: this drops the streamed reasoning; the full summary comes with llm.complete.
          draft: {
            id,
            role: 'assistant',
            contents: [
              { type: 'text', text: (draft ? collectMessageContents(draft) : '') + chunk },
            ],
          },
        })),

      onReasoningStream: (id, chunk) =>
        set(({ draft }) => {
          const previous = draft?.contents.find((c) => c.type === 'reasoning');
          const summary = (previous?.type === 'reasoning' ? previous.summary : '') + chunk;
          return {
            status: 'reasoning',
            draft: { id, role: 'assistant', contents: [{ type: 'reasoning', id, summary }] },
          };
        }),

      onStreamDone: (message) =>
        set(({ turn }) =>
          turn ? { turn: { ...turn, messages: [...turn.messages, message] }, draft: null } : {},
        ),

      onToolCall: () => set((s) => ({ runningToolCalls: s.runningToolCalls + 1 })),

      onToolResult: (results) =>
        set(({ turn, runningToolCalls }) => {
          const messages = turn ? applyToolCallResults(turn.messages, results) : null;
          return {
            runningToolCalls: Math.max(0, runningToolCalls - results.length),
            ...(turn && messages ? { turn: { ...turn, messages } } : {}),
          };
        }),

      onConfirmation: (confirmation) => set({ confirmation, status: 'approval' }),
    };

    return {
      turns: [],
      loading: false,
      status: 'idle',
      turn: null,
      draft: null,
      runningToolCalls: 0,
      confirmation: [],
      abortController: null,
      actions,
    };
  });
}

const ChatContext = createContext<StoreApi<ChatStoreValue> | null>(null);

/**
 * A fresh store per Provider instance. When the key of ChatProvider changes it remounts and all
 * state resets, including the in-flight request — a pure way to clean up everything.
 */
export function ChatProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createChatStore);
  return <ChatContext.Provider value={store}>{children}</ChatContext.Provider>;
}

// Used when a consumer renders outside a ChatProvider (ex: the composer on the new-chat screen),
// so the hooks return inert defaults instead of throwing.
const fallbackStore = createChatStore();

/** The raw store api, for non-React consumers like the SSE client. */
export function useChatStoreApi(): StoreApi<ChatStoreValue> {
  return useContext(ChatContext) ?? fallbackStore;
}

export function useChat<T>(selector: (state: ChatStoreValue) => T): T {
  return useStore(useChatStoreApi(), selector);
}

export function useChatActions(): ChatActions {
  return useChat((s) => s.actions);
}
