import { collectMessageContents, type Message, type Turn } from "@/types/chat";
import { useThemeColor } from "heroui-native";
import { CircleX, OctagonX } from "lucide-react-native";
import { memo, useMemo } from "react";
import { Text, View } from "react-native";
import { MarkdownText } from "./markdown-text";
import { CopyAction, SourcesAction, TurnInfoAction } from "./metadata";
import { Reasoning, ReasoningStream } from "./reasoning";
import { ToolCall } from "./tool-call";

// Web reference: hero-next/blocks/chat/ChatTurn.tsx.

/** Ids of the `<source id>` citations in the assistant's text. */
function citedSources(messages: Message[]): Set<string> {
  const ids = new Set<string>();
  for (const message of messages) {
    for (const match of collectMessageContents(message).matchAll(/<source\b[^>]*\bid="([^"]*)"/g)) {
      ids.add(match[1]);
    }
  }
  return ids;
}

/**
 * One turn: everything the agent did for one user input.
 *
 * The user messages each get their own bubble and copy action; all the assistant messages of the
 * turn share one metadata row at the end (copy the whole reply, turn info, sources), shown once
 * the turn has settled. Memoized: settled turns never change, so while streaming only the active
 * turn re-renders.
 */
export const ChatTurn = memo(function ChatTurn({
  turn,
  draft = null,
}: {
  turn: Turn;
  /** The assistant message still being generated; only meaningful for the active turn. */
  draft?: Message | null;
}) {
  const messages = turn.messages;
  const firstAssistant = messages.findIndex((m) => m.role !== "user");
  const separator = firstAssistant === -1 ? messages.length : firstAssistant;
  const users = messages.slice(0, separator);
  const assistants = messages.slice(separator);
  const settled = turn.status !== "running" && turn.status !== "waiting_approval";
  const cited = useMemo(() => citedSources(assistants), [assistants]);

  return (
    <View className="px-4 pb-2">
      {users.map((m) => (
        <UserMessage key={m.id} message={m} />
      ))}

      {(assistants.length > 0 || draft) && (
        <View className="gap-1">
          {assistants.map((m) => (
            <AssistantContents key={m.id} message={m} turn={turn} />
          ))}
          {draft && <AssistantContents message={draft} turn={turn} streaming />}
        </View>
      )}

      {settled && (
        <View className="gap-1">
          <TurnOutcome status={turn.status} />
          <View className="-ml-2 flex-row items-center">
            <CopyAction messages={assistants} />
            <TurnInfoAction turn={turn} />
            <SourcesAction turn={turn} cited={cited} />
          </View>
        </View>
      )}
    </View>
  );
});

function TurnOutcome({ status }: { status: Turn["status"] }) {
  const [danger, muted] = useThemeColor(["danger", "muted"]);
  if (status === "failed") {
    return (
      <View className="flex-row items-center gap-1.5 pt-1">
        <CircleX size={14} color={danger} />
        <Text className="text-xs text-danger">Something went wrong. Please try again.</Text>
      </View>
    );
  }
  if (status === "interrupted") {
    return (
      <View className="flex-row items-center gap-1.5 pt-1">
        <OctagonX size={14} color={muted} />
        <Text className="text-xs text-muted">Stopped</Text>
      </View>
    );
  }
  return null;
}

function UserMessage({ message }: { message: Message }) {
  return (
    <View className="items-end pb-2 pt-1">
      <View className="max-w-[85%] rounded-2xl bg-default px-3.5 py-1">
        <MarkdownText text={collectMessageContents(message)} />
      </View>
      <View className="-mr-2">
        <CopyAction messages={[message]} />
      </View>
    </View>
  );
}

function AssistantContents({
  message,
  turn,
  streaming = false,
}: {
  message: Message;
  turn: Turn;
  streaming?: boolean;
}) {
  const { id, contents } = message;
  return contents.map((c, idx) => {
    switch (c.type) {
      case "text":
        return c.text ? (
          <MarkdownText key={`${id}-${idx}`} text={c.text} annotations={turn.annotations} />
        ) : null;

      case "reasoning":
        return streaming ? (
          <ReasoningStream key={`${id}-${idx}`} summary={c.summary} />
        ) : (
          <Reasoning key={`${id}-${idx}`} summary={c.summary} />
        );

      case "tool_call":
        return <ToolCall key={c.id} {...c} />;

      default:
        return null;
    }
  });
}
