// RN port of raven-ai hero-next/core/chat/ChatComposer.tsx + ChatComposerInput.tsx.
// Slot-based composition (drawer / headerActions / headerContext / footActions / status) plus a
// context provider so any slot can reach the input state through useChatComposer().
//
// RN difference from the web version: TextInput cannot host inline atom views, so skills live in a
// removable chips row above the TextInput instead of inside the text; the `markdown` serialization
// appends skill references at the end of the text.

import type { Skill } from "@/types/chat";
import { Button, useThemeColor, type ButtonRootProps } from "heroui-native";
import { ArrowUp, CircleX, Square, TriangleAlert } from "lucide-react-native";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Text, View } from "react-native";
import { ChatComposerInput } from "./composer-input";

export interface ChatComposerValue {
  /** Plain text of the input; skills are not included. */
  text: string;
  /** Text with each skill appended as `[name](file://installation)`, ready to render as markdown. */
  markdown: string;
  /** Skills in the input, in selection order. */
  skills: Skill[];
  /** True when there is no text (whitespace only counts as empty); skills are ignored. */
  isEmpty: boolean;
}

export interface ChatComposerContextValue {
  text: string;
  setText: (text: string) => void;
  skills: Skill[];
  isEmpty: boolean;
  disabled: boolean;
  placeholder?: string;
  /** Read the latest value on demand without subscribing to every keystroke. */
  getValue: () => ChatComposerValue;
  addSkill: (skill: Skill) => void;
  removeSkill: (name: string) => void;
  setSkills: (skills: Skill[]) => void;
  clear: () => void;
  /** Submit the current value (no-op if empty or disabled), then clear the input. */
  submit: () => void;
}

const ChatComposerContext = createContext<ChatComposerContextValue | null>(
  null,
);

export function useChatComposer(): ChatComposerContextValue {
  const ctx = useContext(ChatComposerContext);
  if (!ctx) {
    throw new Error("useChatComposer must be used within <ChatComposer>");
  }
  return ctx;
}

interface ComposerStatus {
  type: "error" | "warning";
  message: string;
}

export interface ChatComposerProps {
  /**
   * The drawer content, such as the uploaded files, manual confirmation, etc.
   */
  drawer?: ReactNode;

  /**
   * Slot: left-aligned header actions (attach, mention buttons). Icon-only buttons are preferred.
   */
  headerActions?: ReactNode;

  /**
   * Slot: right-aligned contextual info in the header (context window usage, progress bar).
   */
  headerContext?: ReactNode;

  /**
   * Slot: left-aligned footer actions (model selector, skills selector, etc).
   * Note that the right area has the send button by default.
   */
  footActions?: ReactNode;

  disabled?: boolean;

  /** While streaming, the send button becomes a stop button. */
  streaming?: boolean;

  onStop?: () => void;

  status?: ComposerStatus;

  input?: { placeholder?: string };

  onSubmit: (value: ChatComposerValue) => void;
}

interface ChatComposerProviderProps {
  disabled: boolean;
  placeholder?: string;
  onSubmit: (value: ChatComposerValue) => void;
  children: ReactNode;
}

function ChatComposerProvider({
  disabled,
  placeholder,
  onSubmit,
  children,
}: ChatComposerProviderProps) {
  const [text, setText] = useState("");
  const [skills, setSkills] = useState<Skill[]>([]);

  // Keep the latest callback in a ref so `submit` never goes stale.
  // Sync after commit; writing a ref during render is unsafe under concurrent rendering
  // (and rejected by React Compiler).
  const onSubmitRef = useRef(onSubmit);
  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  const isEmpty = text.trim() === "";

  const getValue = (): ChatComposerValue => {
    const markdown =
      text +
      skills
        .map((s) =>
          s.installation
            ? ` [${s.name}](file://${s.installation})`
            : ` ${s.name}`,
        )
        .join("");
    return { text, markdown, skills, isEmpty };
  };

  const addSkill = (skill: Skill) => {
    setSkills((prev) =>
      prev.some((s) => s.name === skill.name) ? prev : [...prev, skill],
    );
  };

  const removeSkill = (name: string) => {
    setSkills((prev) => prev.filter((s) => s.name !== name));
  };

  const clear = () => {
    setText("");
    setSkills([]);
  };

  const submit = () => {
    const value = getValue();
    if (value.isEmpty || disabled) {
      return;
    }
    onSubmitRef.current(value);
    clear();
  };

  return (
    <ChatComposerContext.Provider
      value={{
        text,
        setText,
        skills,
        isEmpty,
        disabled,
        placeholder,
        getValue,
        addSkill,
        removeSkill,
        setSkills,
        clear,
        submit,
      }}
    >
      {children}
    </ChatComposerContext.Provider>
  );
}

function ChatComposerDrawer({ children }: { children: ReactNode }) {
  return (
    <View className="px-4 py-3">
      <View className="h-5 w-full items-center justify-center">
        <View className="h-0.5 w-4 rounded-full bg-background-inverse/80" />
      </View>
      <View className="flex-row flex-wrap gap-1.5">{children}</View>
    </View>
  );
}

function ChatComposerStatus({ type, message }: ComposerStatus) {
  const [warningSoftForeground, dangerSoftForeground] = useThemeColor([
    "warning-soft-foreground",
    "danger-soft-foreground",
  ]);
  const warning = type === "warning";

  return (
    <View
      className={`-mt-7 flex-row items-center gap-2 rounded-b-3xl px-4 pb-3 pt-10 ${
        warning ? "bg-warning-soft" : "bg-danger-soft"
      }`}
    >
      {warning ? (
        <TriangleAlert size={16} color={warningSoftForeground} />
      ) : (
        <CircleX size={16} color={dangerSoftForeground} />
      )}
      <Text
        className={`flex-1 text-xs ${
          warning
            ? "text-warning-soft-foreground"
            : "text-danger-soft-foreground"
        }`}
      >
        {message}
      </Text>
    </View>
  );
}

function ChatComposerLayout({
  drawer,
  headerActions,
  headerContext,
  footActions,
  status,
  streaming,
  onStop,
  disabled,
}: Omit<ChatComposerProps, "input" | "onSubmit">) {
  const { isEmpty, submit } = useChatComposer();
  const accentForeground = useThemeColor("accent-foreground");

  return (
    <View className="w-full flex-col rounded-3xl bg-background-secondary">
      {drawer && <ChatComposerDrawer>{drawer}</ChatComposerDrawer>}
      {/* zIndex keeps the body painted above the status banner, which tucks under it via -mt-7
          (on the web this falls out of the CSS paint order; RN paints later siblings on top). */}
      <View className="flex-col gap-2 rounded-3xl p-3" style={{ zIndex: 1 }}>
        {(headerActions || headerContext) && (
          <View className="min-h-0 flex-row items-center">
            {headerActions}
            <View className="flex-1" />
            {headerContext}
          </View>
        )}
        <ChatComposerInput />
        <View className="min-h-0 flex-row items-center">
          {footActions}
          <View className="flex-1" />
          {streaming ? (
            <ChatComposeButton variant="primary" onPress={onStop}>
              <Square
                size={14}
                color={accentForeground}
                fill={accentForeground}
              />
            </ChatComposeButton>
          ) : (
            <ChatComposeButton
              variant="primary"
              isDisabled={isEmpty || disabled}
              onPress={submit}
            >
              <ArrowUp size={16} color={accentForeground} />
            </ChatComposeButton>
          )}
        </View>
      </View>
      {status && <ChatComposerStatus {...status} />}
    </View>
  );
}

export function ChatComposer({
  disabled = false,
  input,
  onSubmit,
  ...props
}: ChatComposerProps) {
  return (
    <ChatComposerProvider
      disabled={disabled}
      placeholder={input?.placeholder}
      onSubmit={onSubmit}
    >
      <ChatComposerLayout disabled={disabled} {...props} />
    </ChatComposerProvider>
  );
}

/** Omit that distributes over the Button props union (a plain Omit would collapse it). */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

/**
 * ChatComposeButton declares the preferred button for actions in ChatComposer.
 */
export function ChatComposeButton({
  variant = "ghost",
  ...props
}: DistributiveOmit<ButtonRootProps, "size">) {
  return (
    <Button
      isIconOnly
      size="sm"
      variant={variant}
      {...props}
      className="w-6 h-6"
    />
  );
}
