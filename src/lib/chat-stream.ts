// Ported from raven-ai base-ui/core/hooks/useEventSource.tsx, as a plain function taking the
// chat store api so it stays React-free; toasts happen in the screen.

import type { StoreApi } from 'zustand';

import { useConversationsStore } from '@/store/conversations-store';
import type { ChatStoreValue } from '@/store/chat-store';
import type { BaseMessage, Conversation, Skill } from '@/types/chat';

import { API_URL } from './config';
import { fetchEventSource } from './sse';

// One turn represents one conversation round, begin with a user message.
// One turn is consists of one or more iterations, ex: llm -> function -> llm.
// So one user input might receive multiple assistant messages.
const EventType = {
  ConversationStart: 'conversation.start',
  TurnStart: 'turn.start',
  Delta: 'llm.delta',
  IterationDone: 'llm.complete',
  TurnEnd: 'turn.end',
} as const;

interface ChatRequestMeta {
  skills?: Skill[];
}

export interface ChatRequest {
  text: string;
  model: string;
  metadata: ChatRequestMeta;
}

interface TurnStartEventData {
  input: BaseMessage[];
}

export interface SendChatMessageOptions {
  conversationId: string;
  request: ChatRequest;
  store: StoreApi<ChatStoreValue>;
  /** AbortController of this turn; aborting marks the stream interrupted. */
  signal?: AbortSignal;
  onConversationCreated?: (conversation: Conversation) => void;
  onTurnStarted?: (messageId: string) => void;
}

// event: llm.delta, data: {"id":"msg_0362…","role":"assistant","contents":[{"text":"Hello","type":"text"}]}
// event: llm.complete, data: {"id":"resp_0362…","role":"assistant","contents":[{"text":"Hello! 😊","type":"text"}]}
// event: turn.end, data: [DONE]
export async function sendChatMessage({
  conversationId,
  request,
  store,
  signal,
  onConversationCreated,
  onTurnStarted,
}: SendChatMessageOptions): Promise<void> {
  const { setStatus, addUserMessage, onStream, stopStreaming } = store.getState();

  const onConversationStart = (data: string) => {
    const c = JSON.parse(data) as Conversation;
    onConversationCreated?.(c);
    // A brand-new conversation just appeared on the server; refresh the drawer recents.
    void useConversationsStore.getState().refresh();
  };

  // Before agent execution, a metadata event will be accepted, which belongs to each turn.
  const onTurnStart = (data: string) => {
    // The 'assistant_id' returns from the server, and is immutable, then the message list will not
    // be re-rendered.
    const meta = JSON.parse(data) as TurnStartEventData;
    const message = meta.input[0];
    addUserMessage(message);
    onTurnStarted?.(message.id);
  };

  const onDelta = (data: string) => {
    const message = JSON.parse(data) as BaseMessage;
    for (const content of message.contents) {
      if (content.type === 'text') {
        onStream(message.id, content.text);
      }
    }
  };

  const onAssistantComplete = (data: string) => {
    const message = JSON.parse(data) as BaseMessage;
    stopStreaming('done', message);
  };

  try {
    setStatus('sending');
    await fetchEventSource(`${API_URL}/api/v1/chat/${conversationId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify(request),
      signal,
      onmessage(ev) {
        switch (ev.event) {
          case 'error':
            console.error('on error: ', ev.data);
            stopStreaming('error');
            setStatus('idle');
            break;

          case EventType.ConversationStart:
            onConversationStart(ev.data);
            break;

          case EventType.TurnStart:
            onTurnStart(ev.data);
            break;

          case EventType.Delta:
            onDelta(ev.data);
            break;

          case EventType.IterationDone:
            onAssistantComplete(ev.data);
            break;

          case EventType.TurnEnd:
            setStatus('idle');
            break;

          default:
            console.log('on message: ', ev.event, ev.data);
            break;
        }
      },
      onclose() {
        // The server closed the stream; make sure nothing keeps spinning if turn.end was missed.
        setStatus('idle');
      },
    });
  } catch (err) {
    // Handles network/HTTP errors and user aborts (aborted read() rejects).
    if (signal?.aborted) {
      stopStreaming('interrupted');
    } else {
      console.error('on error: ', err);
      stopStreaming('error');
    }
    setStatus('idle');
  }
}
