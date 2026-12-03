// Ported from raven-ai base-ui/core/hooks/useEventSource.tsx, as a plain function taking the chat
// store api so it stays React-free; toasts happen in the screen.

import type { StoreApi } from 'zustand';

import type { ChatStoreValue } from '@/store/chat-store';
import { useConversationsStore } from '@/store/conversations-store';
import { useSettingsStore } from '@/store/settings-store';
import {
  parseQuestionCall,
  pendingQuestions,
  type Conversation,
  type HumanConfirmation,
  type Message,
  type Skill,
  type ToolCallContent,
  type ToolResultContent,
  type Turn,
} from '@/types/chat';

import { authHeaders, chatUrl } from './api';
import { fetchEventSource } from './sse';

const EventType = {
  ConversationStart: 'conversation.start',
  TurnStart: 'turn.start',
  ReasoningDelta: 'llm.reasoning.delta',
  Delta: 'llm.delta',
  IterationDone: 'llm.complete',
  ToolCall: 'tool.call',
  ToolResult: 'tool.result',
  TurnEnd: 'turn.end',
  HumanInLoop: 'runtime.hitl',
} as const;

/** The user's answers to a pending question tool call. */
export interface Resumption {
  /** The id and name of the tool call that asked the questions. */
  id: string;
  name: string;
  /** question id -> the selected option label. */
  answers: Record<string, string>;
}

/** A request either starts a new turn (text) or resumes a turn paused by human-in-the-loop. */
export interface ChatRequest {
  text?: string;
  metadata?: { skills?: Skill[] };
  resume?: Resumption;
}

interface TurnStartEventData {
  turn_seq: number;
  messages: Message[] | null;
}

export interface SendChatMessageOptions {
  conversationId: string;
  request: ChatRequest;
  store: StoreApi<ChatStoreValue>;
  onTurnStarted?: (messageId: string) => void;
  /** The conversation title is ready (conversation.start). */
  onConversationCreated?: (conversation: Conversation) => void;
  /** The request failed (not called when the user cancelled it). */
  onError?: (error: unknown) => void;
}

function parse<T>(data: string): T | null {
  try {
    return JSON.parse(data) as T;
  } catch {
    return null;
  }
}

// Message flow on the stream. A turn (one user message) spans one or more iterations; each
// iteration is one model call, optionally preceded by the tool calls that feed it:
//
//   conversation.start      once per conversation; no strict ordering with turn.start.
//   turn.start
//   |  iteration 1
//   |    tool.call           only when tools are involved; tools run in parallel, so
//   |    tool.result         tool.call and tool.result interleave.
//   |    llm.reasoning.delta
//   |    llm.delta           the first llm.delta means the tool calls are done.
//   |    llm.complete        ends the iteration, not the turn.
//   |  iteration 2..n        when the previous reply requests more tools.
//   |  runtime.hitl          the model asked the user a question; the turn pauses.
//   turn.end                 after the final iteration (also sent when paused for approval).
//
// A resume request (answers to runtime.hitl) streams turn.start again with the same turn_seq and
// the tool result message, and the turn continues.
export async function sendChatMessage({
  conversationId,
  request,
  store,
  onTurnStarted,
  onConversationCreated,
  onError,
}: SendChatMessageOptions): Promise<void> {
  const {
    beginRequest,
    endRequest,
    failTurn,
    startTurn,
    endTurn,
    onStream,
    onReasoningStream,
    onStreamDone,
    onToolCall,
    onToolResult,
    onConfirmation,
  } = store.getState().actions;
  const preference = useSettingsStore.getState().model;

  const handlers: Record<string, (data: string) => void> = {
    [EventType.ConversationStart]: (data) => {
      const conversation = parse<Conversation>(data);
      if (conversation) {
        useConversationsStore.getState().upsert(conversation);
        onConversationCreated?.(conversation);
      }
    },

    [EventType.TurnStart]: (data) => {
      const meta = parse<TurnStartEventData>(data);
      if (!meta) {
        return;
      }
      const messages = meta.messages ?? [];
      // A resumed turn carries the tool result, not a new user message; the store keeps the open
      // turn so the resumed stream continues it.
      startTurn(meta.turn_seq, messages);
      const first = messages[0];
      if (first?.role === 'user') {
        onTurnStarted?.(first.id);
      }
    },

    [EventType.ReasoningDelta]: (data) => {
      const message = parse<Message>(data);
      for (const content of message?.contents ?? []) {
        if (content.type === 'text') {
          onReasoningStream(message!.id, content.text);
        }
      }
    },

    [EventType.Delta]: (data) => {
      const message = parse<Message>(data);
      for (const content of message?.contents ?? []) {
        if (content.type === 'text') {
          onStream(message!.id, content.text);
        }
      }
    },

    [EventType.IterationDone]: (data) => {
      const message = parse<Message>(data);
      if (message) {
        onStreamDone(message);
      }
    },

    [EventType.ToolCall]: () => onToolCall(),

    // Attach results to the matching ToolCallContent so the tool card can show the outcome.
    [EventType.ToolResult]: (data) => {
      const message = parse<Message>(data);
      onToolResult(
        (message?.contents ?? []).filter(
          (content): content is ToolResultContent => content.type === 'tool_result',
        ),
      );
    },

    [EventType.HumanInLoop]: (data) => {
      const payload = parse<ToolCallContent[] | { scope?: string; data?: unknown }>(data);
      let confirmation: HumanConfirmation[] = [];
      if (Array.isArray(payload)) {
        // The pending tool calls the agent paused on.
        confirmation = payload.flatMap((call) => {
          const parsed = parseQuestionCall(call);
          return parsed ? [parsed] : [];
        });
      } else {
        // `{ scope, data }` form: no tool call id in the payload, so find the unanswered question
        // call in the turn (it landed with llm.complete).
        const turn = store.getState().turn;
        confirmation = turn ? pendingQuestions(turn) : [];
      }
      if (confirmation.length > 0) {
        onConfirmation(confirmation);
      }
    },

    [EventType.TurnEnd]: (data) => {
      // The agent sends turn.end even if an approval is pending, to release the resources bound
      // to the turn; endTurn keeps the turn open in that case and settles it otherwise.
      endTurn(parse<Partial<Turn>>(data) ?? undefined);
    },
  };

  // The controller lives in the chat store, not in the caller: its lifetime follows the request
  // (which for the first turn spans the new-chat -> conversation navigation). beginRequest also
  // aborts any previous request and dismisses a pending confirmation, which a resume answers.
  const abort = beginRequest();
  let failed = false;
  try {
    await fetchEventSource(chatUrl(conversationId, preference?.providerId), {
      method: 'POST',
      headers: authHeaders({
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      }),
      body: JSON.stringify({ ...request, model: preference?.model ?? '' }),
      signal: abort.signal,
      onmessage(ev) {
        if (ev.event === 'error') {
          console.error('chat stream error: ', ev.data);
          failed = true;
          failTurn(abort);
          onError?.(new Error(ev.data));
          return;
        }
        const handler = handlers[ev.event];
        if (handler) {
          handler(ev.data);
        } else {
          console.log('chat stream: unhandled event ', ev.event);
        }
      },
    });

    // The stream closed without turn.end (ex: the server dropped the connection mid-turn).
    const { turn, confirmation, abortController } = store.getState();
    if (!failed && abortController === abort && turn && confirmation.length === 0) {
      failTurn(abort);
      onError?.(new Error('The connection closed before the turn finished.'));
    }
  } catch (err) {
    // Network/HTTP errors and user aborts (an aborted read() rejects).
    if (!abort.signal.aborted) {
      console.error('chat stream error: ', err);
      failTurn(abort);
      onError?.(err);
    }
  } finally {
    // Unregister the controller; a no-op if a newer request has already superseded this one.
    endRequest(abort);
  }
}
