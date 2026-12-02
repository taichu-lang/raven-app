// Ported from raven-ai hero-next/core/chat/type.ts and base-ui/core/types/{chat,api}.ts

export type Role = 'user' | 'assistant';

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

export type MessageContent = TextContent | UsageContent;

export interface BaseMessage {
  id: string;
  role: Role;
  contents: MessageContent[];
}

export interface Message extends BaseMessage {
  interrupted?: boolean;
  hasError?: boolean;
}

// Key fields:
// npx skills add <source> --skill <name>
export type Skill = {
  name: string;
  description: string;
  source: string;
  version?: string;
  installation?: string;
};

export function collectMessageContents(message: BaseMessage): string {
  return message.contents
    .filter((content) => content.type === 'text')
    .map((content) => content.text)
    .join('');
}

export interface Conversation {
  id: number;
  conversation_id: string;
  title: string;
  metadata: Record<string, string>;
  created_at: number;
}

export interface ConversationView extends Conversation {
  messages: Message[];
}

/** code === 0 means success. */
export interface ApiResponse<T> {
  code: number;
  message?: string;
  data: T;
}
