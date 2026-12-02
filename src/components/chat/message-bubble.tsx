import { collectMessageContents, type Message } from "@/types/chat";
import { memo } from "react";
import { Text, View } from "react-native";
import { MarkdownText } from "./markdown-text";

/**
 * A single message. Memoized: historical messages never change, so during streaming only the
 * streaming bubble re-renders.
 */
export const MessageBubble = memo(function MessageBubble({
  message,
}: {
  message: Message;
}) {
  const text = collectMessageContents(message);

  if (message.role === "user") {
    return (
      <View className="items-end px-4 py-1">
        <View className="max-w-[80%] rounded-2xl bg-default px-3.5 py-2.5">
          <Text className="text-sm text-foreground">{text}</Text>
        </View>
      </View>
    );
  }

  return (
    <View className="px-4 py-1">
      <MarkdownText text={text} />
      {message.interrupted && (
        <Text className="mt-1 text-xs text-muted">Interrupted</Text>
      )}
      {message.hasError && (
        <Text className="mt-1 text-xs text-danger">Something went wrong</Text>
      )}
    </View>
  );
});
