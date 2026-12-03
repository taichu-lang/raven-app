import type { AnnotationEvidence } from "@/types/chat";

function parseAttributes(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const match of raw.matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)) {
    attrs[match[1]] = match[2].replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  }
  return attrs;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** Escape text for use inside a markdown link label. */
const linkLabel = (text: string) => text.replace(/[[\]]/g, "\\$&");

/**
 * Rewrite the custom tags the web renderer (streamdown) handles as components into plain
 * markdown, since react-native-marked does not render HTML:
 * - `<skill name source></skill>` (user input, see serializeSkill) -> a link to the skill source;
 * - `<source id></source>` (assistant citations) -> a link to the turn's annotation evidence, or
 *   nothing when the evidence is unknown.
 */
export function preprocessMarkdown(
  text: string,
  annotations?: AnnotationEvidence[] | null,
): string {
  return text
    .replace(/<skill\b([^>]*?)\/?>(?:\s*<\/skill>)?/g, (_, raw: string) => {
      const { name = "skill", source } = parseAttributes(raw);
      return source ? `[⚒ ${linkLabel(name)}](${source})` : `⚒ ${name}`;
    })
    .replace(/<source\b([^>]*?)\/?>(?:\s*<\/source>)?/g, (_, raw: string) => {
      const { id } = parseAttributes(raw);
      const evidence = annotations?.find((a) => a.id === id);
      if (!evidence) {
        return "";
      }
      return ` [${linkLabel(evidence.title || hostOf(evidence.url))}](${evidence.url})`;
    });
}
