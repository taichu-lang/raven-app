import type { HumanConfirmation } from "@/types/chat";
import { Button, Description, Label, Radio, RadioGroup, useThemeColor } from "heroui-native";
import { Check } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

/**
 * Renders the questions of one HumanConfirmation (the model asking the user via the question
 * tool). Web reference: base-ui/core/chat/ConfirmationPanel.tsx.
 *
 * One tab per question (titled by its header) keeps the drawer compact; each tab holds a
 * single-choice radio group. Answering records the choice and auto-advances to the next tab;
 * answered tabs show a check mark and can be revisited. Once every question is answered, submit
 * hands a map of question id -> chosen option label to `onSubmit`, which resumes the paused turn.
 */
export function ConfirmationPanel({
  confirmation,
  onSubmit,
}: {
  confirmation: HumanConfirmation;
  onSubmit: (answers: Record<string, string>) => void;
}) {
  const { questions } = confirmation.arguments;
  const [active, setActive] = useState(0);
  // Keyed by question index so each radio group restores its selection when revisited.
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [foreground, muted, success] = useThemeColor(["foreground", "muted", "success"]);

  const allAnswered = questions.every((_, index) => answers[index]);
  const question = questions[active];

  const handleAnswer = (index: number, value: string) => {
    setAnswers((prev) => ({ ...prev, [index]: value }));
    // Auto-advance to the next question; stay on the last one when finished.
    if (index + 1 < questions.length) {
      setActive(index + 1);
    }
  };

  const handleSubmit = () => {
    onSubmit(Object.fromEntries(questions.map((q, index) => [q.id, answers[index]])));
  };

  return (
    <View className="w-full gap-2">
      {questions.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row gap-1.5">
            {questions.map((q, index) => {
              const selected = index === active;
              return (
                <Pressable
                  key={q.id || index}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => setActive(index)}
                  className={`flex-row items-center gap-1 rounded-full px-3 py-1 ${
                    selected ? "bg-accent-soft" : "bg-default"
                  }`}
                >
                  {answers[index] && <Check size={12} color={success} />}
                  <Text
                    className="text-xs"
                    style={{ color: selected ? foreground : muted }}
                  >
                    {q.header}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      )}

      {question && (
        <View className="gap-2">
          <Text className="text-sm font-medium text-foreground">{question.question}</Text>
          {/* Long option lists can overflow the drawer, so keep it scrollable. */}
          <ScrollView style={{ maxHeight: 260 }} nestedScrollEnabled>
            <RadioGroup
              key={active}
              value={answers[active]}
              onValueChange={(value) => handleAnswer(active, value)}
              className="gap-2"
            >
              {question.options.map((option) => (
                <RadioGroup.Item key={option.label} value={option.label}>
                  <View className="flex-1 pr-2">
                    <Label>{option.label}</Label>
                    {!!option.description && <Description>{option.description}</Description>}
                  </View>
                  <Radio />
                </RadioGroup.Item>
              ))}
            </RadioGroup>
          </ScrollView>
        </View>
      )}

      <View className="flex-row items-center justify-end gap-2 pt-1">
        {questions.length > 1 && (
          <Text className="flex-1 text-xs text-muted">
            {Object.keys(answers).length}/{questions.length} answered
          </Text>
        )}
        <Button size="sm" isDisabled={!allAnswered} onPress={handleSubmit}>
          <Button.Label>Submit</Button.Label>
        </Button>
      </View>
    </View>
  );
}
