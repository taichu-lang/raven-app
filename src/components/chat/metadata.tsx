// Turn-level message operations. Web reference: hero-next/core/chat/Metadata.tsx (copy, turn info)
// and the AnnotationSourcesAction of hero-next/blocks/chat/ChatTurn.tsx.
//
// Mobile has no hover, so — like the web's `pointer-coarse` rule — actions are always visible, and
// popovers become bottom sheets.

import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { collectMessagesText, type AnnotationEvidence, type Message, type Turn } from "@/types/chat";
import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import { BottomSheet, Button, useThemeColor } from "heroui-native";
import { Check, Copy, Info, Link } from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

function ActionButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress?: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      isIconOnly
      size="sm"
      variant="ghost"
      accessibilityLabel={label}
      onPress={onPress}
      className="h-8 w-8"
    >
      {children}
    </Button>
  );
}

export function CopyAction({ messages }: { messages: Message[] }) {
  const [muted, success] = useThemeColor(["muted", "success"]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const text = collectMessagesText(messages);
  if (!text) {
    return null;
  }

  const handleCopy = async () => {
    if (copied) {
      return;
    }
    await Clipboard.setStringAsync(text);
    setCopied(true);
  };

  return (
    <ActionButton label={copied ? "Copied" : "Copy"} onPress={handleCopy}>
      {copied ? <Check size={16} color={success} /> : <Copy size={16} color={muted} />}
    </ActionButton>
  );
}

function formatTime(seconds: number): string {
  return new Date(seconds * 1000).toLocaleString();
}

function SheetFrame({
  isOpen,
  onOpenChange,
  trigger,
  children,
  scrollable = false,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  children: ReactNode;
  scrollable?: boolean;
}) {
  return (
    <>
      {trigger}
      <BottomSheet isOpen={isOpen} onOpenChange={onOpenChange}>
        <BottomSheet.Portal>
          <BottomSheet.Overlay />
          {scrollable ? (
            <BottomSheet.Content
              snapPoints={["50%", "85%"]}
              enableDynamicSizing={false}
              enableOverDrag={false}
              contentContainerClassName="h-full"
            >
              {children}
            </BottomSheet.Content>
          ) : (
            <BottomSheet.Content>{children}</BottomSheet.Content>
          )}
        </BottomSheet.Portal>
      </BottomSheet>
    </>
  );
}

/** Basic information of the turn. Token cost, MCP usage etc. extend it once turns carry them. */
export function TurnInfoAction({ turn }: { turn: Turn }) {
  const muted = useThemeColor("muted");
  const [open, setOpen] = useState(false);

  const rows: { label: string; value: string }[] = [
    { label: "Status", value: turn.status },
    { label: "Iterations", value: String(turn.iterations ?? 0) },
    { label: "Tokens used", value: String(turn.tokens_used ?? 0) },
    { label: "Turn", value: `#${turn.turn_seq}` },
  ];
  if (turn.created_at) {
    rows.push({ label: "Start", value: formatTime(turn.created_at) });
  }
  if (turn.updated_at) {
    rows.push({ label: "End", value: formatTime(turn.updated_at) });
  }

  return (
    <SheetFrame
      isOpen={open}
      onOpenChange={setOpen}
      trigger={
        <ActionButton label="Turn information" onPress={() => setOpen(true)}>
          <Info size={16} color={muted} />
        </ActionButton>
      }
    >
      <BottomSheet.Title>Turn information</BottomSheet.Title>
      <View className="gap-2.5 pb-6 pt-4">
        {rows.map(({ label, value }) => (
          <View key={label} className="flex-row items-center justify-between gap-8">
            <Text className="text-sm text-muted">{label}</Text>
            <Text className="shrink text-right text-sm text-foreground">{value}</Text>
          </View>
        ))}
      </View>
    </SheetFrame>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function SourceItem({ url, title, content }: AnnotationEvidence) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => void WebBrowser.openBrowserAsync(url)}
      className="rounded-xl px-2 py-2 active:bg-default"
    >
      <Text className="text-xs text-muted">{hostOf(url)}</Text>
      <Text numberOfLines={2} className="mt-0.5 text-sm text-foreground">
        {title || content}
      </Text>
    </Pressable>
  );
}

/**
 * The evidence the agent collected for this turn (web search results etc.). Sources cited in the
 * reply come first, the rest under "More".
 */
export function SourcesAction({ turn, cited }: { turn: Turn; cited: Set<string> }) {
  const muted = useThemeColor("muted");
  const [open, setOpen] = useState(false);
  const annotations = turn.annotations ?? [];
  if (annotations.length === 0) {
    return null;
  }

  const citedList = annotations.filter((a) => cited.has(a.id));
  const rest = annotations.filter((a) => !cited.has(a.id));

  return (
    <SheetFrame
      scrollable
      isOpen={open}
      onOpenChange={setOpen}
      trigger={
        <Button
          size="sm"
          variant="ghost"
          accessibilityLabel="Sources"
          onPress={() => setOpen(true)}
          className="h-8 flex-row items-center gap-1 px-2"
        >
          <Link size={14} color={muted} />
          <Text className="text-xs text-muted">{annotations.length}</Text>
        </Button>
      }
    >
      <BottomSheet.Title>Sources</BottomSheet.Title>
      <BottomSheetScrollView contentContainerStyle={{ paddingBottom: 32, paddingTop: 8 }}>
        {citedList.map((a) => (
          <SourceItem key={a.id} {...a} />
        ))}
        {rest.length > 0 && citedList.length > 0 && (
          <Text className="mb-1 mt-4 px-2 text-xs text-muted">More</Text>
        )}
        {rest.map((a) => (
          <SourceItem key={a.id} {...a} />
        ))}
      </BottomSheetScrollView>
    </SheetFrame>
  );
}
