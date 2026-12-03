// Ported from raven-ai hero-next/core/chat/type.ts and base-ui/core/types/{chat,api,models,profile}.ts.

// user: message from user input.
// assistant: message from llm, ex: text, reasoning, tool call.
// tool: tool result.
export type Role = 'user' | 'assistant' | 'tool';

export interface TextContent {
  type: 'text';
  text: string;
}

export interface UsageContent {
  type: 'usage';
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
}

export interface ToolCallContent {
  type: 'tool_call';
  id: string;
  name: string;
  arguments: string;
  /** Assigned when the corresponding ToolResultContent is received. */
  result?: string;
}

export interface ToolResultContent {
  type: 'tool_result';
  /** Maps to ToolCallContent.id. */
  tool_call_id: string;
  name: string;
  result: string;
}

/**
 * The reasoning summary of the model. While streaming, `summary` grows with each
 * llm.reasoning.delta; llm.complete delivers the full summary.
 */
export interface ReasoningContent {
  type: 'reasoning';
  id: string;
  summary: string;
}

export type MessageContent =
  | TextContent
  | UsageContent
  | ToolCallContent
  | ToolResultContent
  | ReasoningContent;

export interface Message {
  id: string;
  role: Role;
  contents: MessageContent[];
}

// Key fields:
// npx skills add <source> --skill <name>
export interface Skill {
  name: string;
  description: string;
  source: string;
  version?: string;
  installation?: string;
}

export function collectMessageContents(message: Message): string {
  return message.contents
    .filter((content): content is TextContent => content.type === 'text')
    .map((content) => content.text)
    .join('');
}

/** The text of the messages, in order, ex: what the copy action puts on the clipboard. */
export function collectMessagesText(messages: Message[]): string {
  return messages.map(collectMessageContents).filter(Boolean).join('\n\n');
}

/**
 * Backend turn status. `waiting_approval` is a turn paused on a human-in-the-loop question; the
 * client keeps such a turn open (see the chat store) instead of settling it.
 */
export type TurnStatus =
  | 'idle'
  | 'running'
  | 'done'
  | 'failed'
  | 'waiting_approval'
  | 'interrupted';

export interface AnnotationEvidence {
  id: string;
  url: string;
  title: string;
  content: string;
}

/**
 * One turn is everything the agent produced for one user input: the user message(s) plus every
 * assistant message of all iterations (reasoning, tool calls, text). The message list renders turns.
 */
export interface Turn {
  conversation_id: string;
  turn_seq: number;
  status: TurnStatus;
  tokens_used: number;
  iterations: number;
  created_at: number;
  updated_at: number;
  messages: Message[];
  annotations: AnnotationEvidence[] | null;
}

export function getTurnKey(turn: Turn): string {
  return `${turn.conversation_id}-${turn.turn_seq}`;
}

// {@ Arguments of the question tool
export interface QuestionOption {
  label: string;
  description: string;
}

export interface Question {
  id: string;
  header: string;
  question: string;
  options: QuestionOption[];
}

export interface QuestionToolArgs {
  questions: Question[];
}
// @}

export const QUESTION_TOOL_NAME = 'question';

/** A tool call the agent paused on, waiting for the user's answer (human-in-the-loop). */
export interface HumanConfirmation {
  id: string;
  name: string;
  arguments: QuestionToolArgs;
}

/**
 * Decode the arguments of a question tool call. The arguments may double-encode `questions` as a
 * JSON string instead of an array, so normalize it. Returns null when the arguments are malformed.
 */
export function parseQuestionCall(call: {
  id: string;
  name: string;
  arguments: string;
}): HumanConfirmation | null {
  try {
    const args = JSON.parse(call.arguments) as { questions?: Question[] | string };
    const questions =
      typeof args.questions === 'string'
        ? (JSON.parse(args.questions) as Question[])
        : args.questions;
    if (!Array.isArray(questions) || questions.length === 0) {
      return null;
    }
    return { id: call.id, name: call.name, arguments: { questions } };
  } catch {
    return null;
  }
}

// A tool call card renders a call and its result together, but the protocol delivers them as
// separate contents: ToolCallContent on an assistant message, ToolResultContent on a later tool
// message. These helpers attach each result to the call with the matching id.

/**
 * Attach every ToolResultContent to the ToolCallContent with the matching id, and drop the merged
 * tool-result contents — along with any message left empty — from the list. A result without a
 * matching call is kept as-is.
 */
export function mergeToolCallResults(messages: Message[]): Message[] {
  const calls = new Set<string>();
  const results = new Map<string, string>();
  for (const message of messages) {
    for (const content of message.contents) {
      if (content.type === 'tool_call') {
        calls.add(content.id);
      } else if (content.type === 'tool_result' && !results.has(content.tool_call_id)) {
        results.set(content.tool_call_id, content.result);
      }
    }
  }

  if (results.size === 0) {
    return messages;
  }

  return messages.flatMap((message): Message[] => {
    const contents = message.contents.flatMap((content): MessageContent[] => {
      if (content.type === 'tool_call') {
        const result = results.get(content.id);
        return result === undefined || content.result !== undefined
          ? [content]
          : [{ ...content, result }];
      }
      // Drop the result only when its call is in the list and therefore carries it now.
      if (content.type === 'tool_result' && calls.has(content.tool_call_id)) {
        return [];
      }
      return [content];
    });

    return contents.length === 0 ? [] : [{ ...message, contents }];
  });
}

/**
 * The streaming variant of mergeToolCallResults: attach newly arrived results to the matching
 * calls already in the list. Returns null when no call matched, so the caller can skip the update.
 */
export function applyToolCallResults(
  messages: Message[],
  results: ToolResultContent[],
): Message[] | null {
  if (results.length === 0) {
    return null;
  }

  const pending = new Map(results.map((content) => [content.tool_call_id, content.result]));

  let changed = false;
  const next = messages.map((message) => {
    // Keep the identity of untouched messages, so memoized rows do not re-render.
    if (
      !message.contents.some((content) => content.type === 'tool_call' && pending.has(content.id))
    ) {
      return message;
    }

    return {
      ...message,
      contents: message.contents.map((content) => {
        if (content.type === 'tool_call' && content.result === undefined) {
          const result = pending.get(content.id);
          if (result !== undefined) {
            changed = true;
            return { ...content, result };
          }
        }
        return content;
      }),
    };
  });

  return changed ? next : null;
}

/**
 * The question calls of a turn that are still unanswered, i.e. what a `waiting_approval` turn is
 * paused on. Used to restore the confirmation panel when a paused conversation is reopened.
 */
export function pendingQuestions(turn: Turn): HumanConfirmation[] {
  const answered = new Set<string>();
  for (const message of turn.messages) {
    for (const content of message.contents) {
      if (content.type === 'tool_result') {
        answered.add(content.tool_call_id);
      }
    }
  }

  const pending: HumanConfirmation[] = [];
  for (const message of turn.messages) {
    for (const content of message.contents) {
      if (
        content.type === 'tool_call' &&
        content.name === QUESTION_TOOL_NAME &&
        content.result === undefined &&
        !answered.has(content.id)
      ) {
        const confirmation = parseQuestionCall(content);
        if (confirmation) {
          pending.push(confirmation);
        }
      }
    }
  }
  return pending;
}

// Conversation is the brief summary of a conversation.
export interface Conversation {
  id: number;
  conversation_id: string;
  title: string;
  metadata: Record<string, string> | null;
  created_at: number;
}

// ConversationView is the full conversation view, including all turns.
export interface ConversationView extends Conversation {
  turns: Turn[] | null;
}

/** code === 0 means success. */
export interface ApiResponse<T> {
  code: number;
  message?: string;
  data: T;
}

export const ApiCode = {
  OK: 0,
  Input: 1,
  UserAbsent: 10,
  Credential: 11,
  TooManyRequest: 12,
  AuthAbsent: 13,
  Conflict: 14,
  NotFound: 15,
  System: 99,
} as const;

// {@ Model catalog
export interface ModelCatalog {
  id: string;
  name: string;
  description?: string;
  family?: string;
  reasoning?: boolean;
  tool_call?: boolean;
  publisher?: string;
  /** Present when the entry comes from one of the user's custom providers. */
  provider_id?: number;
}

/** Group models by family, keeping the catalog order. */
export function groupModelsByFamily(models: ModelCatalog[]): [string, ModelCatalog[]][] {
  const groups = new Map<string, ModelCatalog[]>();
  for (const m of models) {
    const family = m.family || 'other';
    groups.set(family, [...(groups.get(family) ?? []), m]);
  }
  return [...groups];
}
// @}

/** A skill marketplace entry of GET /api/v1/skills. */
export interface SkillListing {
  id: number;
  name: string;
  description: string;
  source: string;
  version?: string;
  icon?: string;
  provider?: string;
}

// {@ Auth
export type LoginMethod = 'password' | 'otp';

export interface LoginRequest {
  method: LoginMethod;
  credential: { email: string; password: string } | { email: string; code: string };
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: string;
}

export interface UserAuth extends User {
  token: string;
  /** Unix timestamp in seconds. */
  expires_at: number;
}

export function getUserName(u: User): string {
  return u.name || u.email.split('@')[0] || 'User';
}
// @}

export interface Balance {
  user_id: number;
  /** Decimal string, ex: "123.450000000000". */
  balance: string;
}
