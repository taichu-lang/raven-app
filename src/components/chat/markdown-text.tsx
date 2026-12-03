import { preprocessMarkdown } from "@/lib/markdown";
import type { AnnotationEvidence } from "@/types/chat";
import { useThemeColor } from "heroui-native";
import { Fragment, useMemo } from "react";
import { Platform, View } from "react-native";
import { useMarkdown, type MarkedStyles } from "react-native-marked";
import { useUniwind } from "uniwind";

/**
 * Streaming-friendly markdown renderer. Uses the `useMarkdown` hook (returns ReactNode[]) instead
 * of the `<Markdown>` component, which renders its own FlatList and would break inside our
 * inverted message list. Full re-parse per delta is acceptable for chat-sized texts.
 */
export function MarkdownText({
  text,
  annotations,
  variant = "default",
}: {
  text: string;
  annotations?: AnnotationEvidence[] | null;
  /** `muted`: smaller, secondary text (ex: reasoning summaries). */
  variant?: "default" | "muted";
}) {
  const { theme } = useUniwind();
  const [ink, muted, surfaceSecondary, border, link] = useThemeColor([
    "foreground",
    "muted",
    "surface-secondary",
    "border",
    "link",
  ]);

  const foreground = variant === "muted" ? muted : ink;
  const fontSize = variant === "muted" ? 13 : 15;

  const styles = useMemo<MarkedStyles>(
    () => ({
      text: { color: foreground, fontSize, lineHeight: Math.round(fontSize * 1.47) },
      h1: { color: foreground, fontSize: 22 },
      h2: { color: foreground, fontSize: 19 },
      h3: { color: foreground, fontSize: 17 },
      h4: { color: foreground },
      h5: { color: foreground },
      h6: { color: foreground },
      strong: { color: foreground },
      em: { color: foreground },
      li: { color: foreground },
      link: { color: link },
      code: {
        backgroundColor: surfaceSecondary,
        borderColor: border,
        borderWidth: 1,
        borderRadius: 10,
        padding: 12,
      },
      codeText: {
        color: foreground,
        fontFamily: Platform.select({
          ios: "Menlo",
          android: "monospace",
          default: undefined,
        }),
        fontSize: 13,
      },
      codespan: {
        color: foreground,
        backgroundColor: surfaceSecondary,
        fontFamily: Platform.select({
          ios: "Menlo",
          android: "monospace",
          default: undefined,
        }),
        fontSize: 13,
      },
      blockquote: { borderColor: border, opacity: 0.9 },
      hr: { backgroundColor: border },
      table: { borderColor: border },
      tableRow: { borderColor: border },
      tableCell: { borderColor: border },
    }),
    [foreground, fontSize, surfaceSecondary, border, link],
  );

  const elements = useMarkdown(preprocessMarkdown(text, annotations), {
    colorScheme: theme === "dark" ? "dark" : "light",
    styles,
  });

  return (
    <View>
      {elements.map((element, index) => (
        <Fragment key={index}>{element}</Fragment>
      ))}
    </View>
  );
}
