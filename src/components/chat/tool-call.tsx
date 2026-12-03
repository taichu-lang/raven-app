import { QUESTION_TOOL_NAME, parseQuestionCall, type ToolCallContent } from "@/types/chat";
import { Accordion, Chip, Spinner, useThemeColor } from "heroui-native";
import {
  CircleCheckBig,
  Globe,
  Hammer,
  MessageCircleQuestion,
  Search,
  Terminal,
  Wrench,
  type LucideIcon,
} from "lucide-react-native";
import { Platform, ScrollView, Text, View } from "react-native";

// Web reference: hero-next/blocks/chat/ChatToolCalls.tsx and core/chat/{ChatToolCall,WebToolCall}.tsx.

const MONO = Platform.select({ ios: "Menlo", android: "monospace", default: undefined });

function parseArgs<T>(args: string): Partial<T> {
  try {
    return (JSON.parse(args) as Partial<T>) ?? {};
  } catch {
    return {};
  }
}

function StatusIcon({ completed }: { completed: boolean }) {
  const success = useThemeColor("success");
  return completed ? <CircleCheckBig size={14} color={success} /> : <Spinner size="sm" />;
}

function ToolChip({ name, Icon, iconColor }: { name: string; Icon: LucideIcon; iconColor?: string }) {
  const muted = useThemeColor("muted");
  return (
    <Chip size="sm" variant="soft" color="accent" className="flex-row items-center gap-1">
      <Icon size={12} color={iconColor ?? muted} />
      <Chip.Label>{name}</Chip.Label>
    </Chip>
  );
}

/** One-line tool call: status, tool chip and its main parameter. */
function InlineToolCall({
  name,
  Icon,
  iconColor,
  param,
  completed,
}: {
  name: string;
  Icon: LucideIcon;
  iconColor?: string;
  param?: string;
  completed: boolean;
}) {
  return (
    <View className="flex-row items-center gap-2 py-1">
      <StatusIcon completed={completed} />
      <ToolChip name={name} Icon={Icon} iconColor={iconColor} />
      {!!param && (
        <Text numberOfLines={1} className="flex-1 text-xs text-muted">
          {param}
        </Text>
      )}
    </View>
  );
}

/** Expandable tool call showing its input and output. */
function ExpandableToolCall({
  name,
  Icon,
  input,
  result,
}: {
  name: string;
  Icon: LucideIcon;
  input: string;
  result?: string;
}) {
  return (
    <Accordion selectionMode="single" hideSeparator>
      <Accordion.Item value="tool">
        <Accordion.Trigger className="flex-row items-center gap-2 px-0 py-1">
          <StatusIcon completed={result !== undefined} />
          <ToolChip name={name} Icon={Icon} />
          <Text numberOfLines={1} className="flex-1 text-xs text-muted">
            {input}
          </Text>
          <Accordion.Indicator />
        </Accordion.Trigger>
        <Accordion.Content className="px-0">
          <View className="mt-1 overflow-hidden rounded-lg border border-border bg-background">
            <IoRow label="IN" text={input} />
            <View className="h-px bg-border" />
            <IoRow label="OUT" text={result ?? "…"} muted />
          </View>
        </Accordion.Content>
      </Accordion.Item>
    </Accordion>
  );
}

function IoRow({ label, text, muted = false }: { label: string; text: string; muted?: boolean }) {
  return (
    <View className="flex-row gap-3 px-3 py-2">
      <Text className="w-8 text-xs text-muted" style={{ fontFamily: MONO }}>
        {label}
      </Text>
      <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled className="flex-1">
        <Text
          selectable
          className={`text-xs ${muted ? "text-muted" : "text-foreground"}`}
          style={{ fontFamily: MONO }}
        >
          {text}
        </Text>
      </ScrollView>
    </View>
  );
}

/** The model asked the user questions; once answered, show the answers. */
function QuestionToolCall(call: ToolCallContent) {
  const accent = useThemeColor("accent");
  const parsed = parseQuestionCall(call);
  const questions = parsed?.arguments.questions ?? [];
  const answers = call.result ? parseArgs<Record<string, string>>(call.result) : null;

  if (!answers) {
    return (
      <InlineToolCall
        name="question"
        Icon={MessageCircleQuestion}
        iconColor={accent}
        param={`Waiting for your answer to ${questions.length} question${questions.length === 1 ? "" : "s"}`}
        completed={false}
      />
    );
  }

  return (
    <View className="gap-1 py-1">
      <InlineToolCall name="question" Icon={MessageCircleQuestion} iconColor={accent} completed />
      <View className="gap-0.5 border-l-2 border-border pl-3">
        {questions.map((q) => (
          <Text key={q.id} className="text-xs text-muted">
            {q.header}: <Text className="text-foreground">{answers[q.id] ?? "—"}</Text>
          </Text>
        ))}
      </View>
    </View>
  );
}

export function ToolCall(call: ToolCallContent) {
  const warning = useThemeColor("warning");
  const { name, arguments: args, result } = call;
  const completed = result !== undefined;

  switch (name) {
    case "web_search":
      return (
        <InlineToolCall
          name={name}
          Icon={Search}
          param={parseArgs<{ query: string }>(args).query}
          completed={completed}
        />
      );

    case "web_fetch":
      return (
        <InlineToolCall
          name={name}
          Icon={Globe}
          param={parseArgs<{ url: string }>(args).url}
          completed={completed}
        />
      );

    case "skill":
      // The skill body is loaded synchronously by the runtime; the call is done once it shows.
      return (
        <InlineToolCall
          name={name}
          Icon={Hammer}
          iconColor={warning}
          param={parseArgs<{ name: string }>(args).name}
          completed
        />
      );

    case "exec_command":
      return (
        <ExpandableToolCall
          name={name}
          Icon={Terminal}
          input={parseArgs<{ cmd: string }>(args).cmd ?? args}
          result={result}
        />
      );

    case QUESTION_TOOL_NAME:
      return <QuestionToolCall {...call} />;

    default:
      // Any other tool (MCP servers etc.): show the raw arguments and result.
      return <ExpandableToolCall name={name} Icon={Wrench} input={args} result={result} />;
  }
}
