import { Accordion, Spinner, useThemeColor } from "heroui-native";
import { Brain } from "lucide-react-native";
import { Text, View } from "react-native";
import { MarkdownText } from "./markdown-text";

// Web reference: hero-next/core/chat/ChatReasoning.tsx.

/**
 * While the model is reasoning: expanded by default. The body is a max-height, non-scrollable
 * window that always shows the newest part of the streamed summary — content is bottom-aligned,
 * so overflow is clipped at the top.
 */
export function ReasoningStream({ summary }: { summary: string }) {
  return (
    <Accordion selectionMode="single" defaultValue="reasoning" hideSeparator>
      <Accordion.Item value="reasoning">
        <Accordion.Trigger className="flex-row items-center gap-2 px-0 py-1.5">
          <Spinner size="sm" />
          <Text className="flex-1 text-xs text-muted">Thinking…</Text>
          <Accordion.Indicator />
        </Accordion.Trigger>
        <Accordion.Content className="px-0">
          <View className="border-l-2 border-border pl-3">
            <View className="max-h-32 justify-end overflow-hidden">
              <MarkdownText text={summary} variant="muted" />
            </View>
          </View>
        </Accordion.Content>
      </Accordion.Item>
    </Accordion>
  );
}

/** The finished reasoning summary, collapsed by default. */
export function Reasoning({ summary }: { summary: string }) {
  const muted = useThemeColor("muted");
  if (!summary.trim()) {
    return null;
  }

  return (
    <Accordion selectionMode="single" hideSeparator>
      <Accordion.Item value="reasoning">
        <Accordion.Trigger className="flex-row items-center gap-2 px-0 py-1.5">
          <Brain size={14} color={muted} />
          <Text className="flex-1 text-xs text-muted">Thought</Text>
          <Accordion.Indicator />
        </Accordion.Trigger>
        <Accordion.Content className="px-0">
          <View className="border-l-2 border-border pl-3">
            <MarkdownText text={summary} variant="muted" />
          </View>
        </Accordion.Content>
      </Accordion.Item>
    </Accordion>
  );
}
