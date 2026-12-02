// Ported from raven-ai hero-next/blocks/chat/ChatContext.tsx.
// DOM-specific state (scrollElement) and pagination mutations (append/prepend) are dropped.

import { createContext, useContext, useState, type ReactNode } from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';

import { collectMessageContents, type Message } from '@/types/chat';

export type ChatStatus = 'loading' | 'idle' | 'sending' | 'streaming';
export type StopReason = 'interrupted' | 'error' | 'done';

export interface ChatStoreValue {
  status: ChatStatus;

  /** Historical messages that have been completed. */
  messages: Message[];

  /** The current streaming assistant message. */
  streamingMessage: Message | null;

  setStatus: (status: ChatStatus) => void;

  addUserMessage: (message: Message) => void;

  onStream: (id: string, chunk: string) => void;

  // The streaming might be stopped in three cases:
  //
  // - User interrupted. In this case, `message` is null.
  // - This turn is completed, `message` is the completed message of this turn.
  // - Something error, ex: the connection is closed.
  stopStreaming: (reason?: StopReason, message?: Message) => void;

  /** Hydrate the chat store with historical messages. */
  hydrate: (messages: Message[]) => void;
}

const createChatStore = () =>
  createStore<ChatStoreValue>()((set, get) => ({
    status: 'idle',
    messages: [],
    streamingMessage: null,

    setStatus: (status) => {
      set({ status });
    },

    addUserMessage: (message: Message) => {
      if (get().status !== 'sending') {
        throw new Error('invalid message order, chat store should be sending.');
      }

      set((state) => ({
        messages: [...state.messages, message],
        status: 'streaming',
      }));
    },

    onStream: (id: string, chunk: string) =>
      set((state) => {
        const lastMessage = state.streamingMessage || {
          contents: [{ type: 'text' as const, text: '' }],
          id: '',
          role: 'assistant' as const,
        };

        return {
          streamingMessage: {
            ...lastMessage,
            id,
            contents: [{ type: 'text' as const, text: collectMessageContents(lastMessage) + chunk }],
          },
        };
      }),

    // Client uses AbortController to interrupt the streaming. Once aborted, the client drops the
    // connection and receives no more data; the server may keep the provider connection open for a
    // while, so usage balance is only reconciled on the next turn.
    stopStreaming: (reason?: StopReason, message?: Message) =>
      set((state) => {
        const streamingMessage = state.streamingMessage;
        if (!streamingMessage) {
          return {};
        }

        switch (reason) {
          case 'interrupted':
            streamingMessage.interrupted = true;
            break;

          case 'error':
            streamingMessage.hasError = true;
            break;

          default:
            break;
        }

        return {
          messages: [...state.messages, message || { ...streamingMessage }],
          streamingMessage: null,
        };
      }),

    hydrate: (messages) => set({ messages }),
  }));

const ChatContext = createContext<StoreApi<ChatStoreValue> | null>(null);

export function ChatProvider({ children }: { children: ReactNode }) {
  // A fresh store per Provider instance. When the key of ChatProvider changes it remounts and all
  // state resets, including the network connection. It's a pure way to clean up all the state.
  const [store] = useState(createChatStore);

  return <ChatContext.Provider value={store}>{children}</ChatContext.Provider>;
}

/** The raw store api, for non-React consumers like the SSE client. */
export function useChatStoreApi(): StoreApi<ChatStoreValue> {
  const store = useContext(ChatContext);
  if (!store) {
    throw new Error('useChatStoreApi must be used within a ChatProvider');
  }
  return store;
}

export function useChat(): ChatStoreValue {
  return useStore(useChatStoreApi());
}
