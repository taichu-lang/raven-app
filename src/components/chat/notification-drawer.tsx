import { ChatComposerDrawer } from "@/components/composer/chat-composer";
import { useChat } from "@/store/chat-store";
import { Chip, Spinner } from "heroui-native";
import { Text } from "react-native";
import { ConfirmationPanel } from "./confirmation-panel";

/**
 * The composer drawer of a conversation (web reference: NotificationDrawer in
 * base-ui/core/chat/Composer.tsx): the agent's questions while a turn waits for the user,
 * otherwise a one-line progress hint while the turn runs.
 */
export function NotificationDrawer({
  onAnswer,
}: {
  /** Resume the paused turn with the answers to the question tool call. */
  onAnswer: (call: { id: string; name: string }, answers: Record<string, string>) => void;
}) {
  const status = useChat((s) => s.status);
  const runningToolCalls = useChat((s) => s.runningToolCalls);
  const confirmation = useChat((s) => s.confirmation);
  const loading = useChat((s) => s.loading);

  // Human-in-the-loop. The backend resumes one tool call per request, so answer them in order.
  const pending = confirmation[0];
  if (status === "approval" && pending) {
    return (
      <ChatComposerDrawer className="pt-1">
        <ConfirmationPanel
          key={pending.id}
          confirmation={pending}
          onSubmit={(answers) => onAnswer(pending, answers)}
        />
      </ChatComposerDrawer>
    );
  }

  let label: string | null = null;
  if (loading) {
    label = "Loading conversation…";
  } else if (runningToolCalls > 0) {
    label = "Running tools…";
  } else if (status === "sending") {
    label = "Starting the agent…";
  } else if (status === "reasoning") {
    label = "Thinking…";
  } else if (status === "streaming") {
    label = "Generating…";
  }

  if (!label) {
    return null;
  }

  return (
    <ChatComposerDrawer>
      <Spinner size="sm" />
      {runningToolCalls > 0 && (
        <Chip size="sm" variant="soft">
          <Chip.Label>{runningToolCalls}</Chip.Label>
        </Chip>
      )}
      <Text className="text-xs text-muted">{label}</Text>
    </ChatComposerDrawer>
  );
}
