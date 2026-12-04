import { useCatalogStore } from "@/store/catalog-store";
import { useSettingsStore } from "@/store/settings-store";
import { groupModelsByFamily, type ModelCatalog } from "@/types/chat";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { Select, Separator, Skeleton, useThemeColor } from "heroui-native";
import { Box, ChevronDown } from "lucide-react-native";
import { Fragment, useEffect } from "react";
import { Text, View } from "react-native";
import { KeyboardController } from "react-native-keyboard-controller";

// Web reference: base-ui/core/chat/ModelSelector.tsx. "Auto" (no model) lets the server pick.
const AUTO = "auto";

function modelKey(
  m: { model: string; providerId?: number } | ModelCatalog,
): string {
  return "model" in m
    ? `${m.model}#${m.providerId ?? 0}`
    : `${m.id}#${m.provider_id ?? 0}`;
}

/**
 * Model picker for the composer footer, fed by GET /api/v1/models. Bottom-sheet presentation
 * (Select.Content's presentation must match the root's — the library throws otherwise).
 */
export function ModelSelect() {
  const { model, setModel } = useSettingsStore();
  const { models, modelsState, loadModels } = useCatalogStore();
  const [foreground, muted] = useThemeColor(["foreground", "muted"]);

  useEffect(() => {
    void loadModels();
  }, [loadModels]);

  const selected = model
    ? models.find((m) => modelKey(m) === modelKey(model))
    : undefined;
  const value = selected
    ? { value: modelKey(selected), label: selected.name }
    : model
      ? // Persisted preference not in the (possibly not yet loaded) catalog: show its id.
        { value: modelKey(model), label: model.model }
      : { value: AUTO, label: "Auto" };

  const handleChange = (key: string) => {
    if (key === AUTO) {
      setModel(null);
      return;
    }
    const m = models.find((item) => modelKey(item) === key);
    if (m) {
      setModel({ model: m.id, providerId: m.provider_id });
    }
  };

  return (
    <Select
      presentation="bottom-sheet"
      // Keyboard↔panel swap: opening the sheet retracts the keyboard — the two never stack,
      // otherwise the keyboard ends up covering the sheet.
      onOpenChange={(open) => {
        if (open) {
          KeyboardController.dismiss();
          // Retry a failed load when the user opens the picker.
          void loadModels(modelsState === "error");
        }
      }}
      value={value}
      onValueChange={(option) => option && handleChange(option.value)}
    >
      <Select.Trigger
        variant="unstyled"
        className="max-w-40 flex-row items-center gap-1 rounded-full bg-default px-3 py-1.5"
      >
        <Box size={14} color={muted} />
        <Select.Value
          placeholder="Model"
          numberOfLines={1}
          className="shrink text-sm text-foreground"
        />
        <ChevronDown size={14} color={foreground} />
      </Select.Trigger>
      <Select.Portal>
        <Select.Overlay />
        <Select.Content
          presentation="bottom-sheet"
          snapPoints={["50%", "85%"]}
          enableDynamicSizing={false}
          enableOverDrag={false}
          contentContainerClassName="h-full"
        >
          <Select.ListLabel className="px-1 pb-2">Model</Select.ListLabel>
          <BottomSheetScrollView contentContainerStyle={{ paddingBottom: 32 }}>
            <Select.Item value={AUTO} label="Auto">
              <View className="flex-1">
                <Select.ItemLabel />
                <Select.ItemDescription>
                  Raven picks the right model
                </Select.ItemDescription>
              </View>
              <Select.ItemIndicator />
            </Select.Item>
            {modelsState === "loading" && models.length === 0 && (
              <View className="gap-3 px-1 pt-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-4 rounded" />
                ))}
              </View>
            )}
            {modelsState === "error" && models.length === 0 && (
              <Text className="px-1 pt-4 text-sm text-danger">
                Failed to load models.
              </Text>
            )}
            {groupModelsByFamily(models).map(([family, group]) => (
              <Fragment key={family}>
                <Separator className="my-2" />
                <Text className="px-1 pb-1 pt-1 text-xs font-medium uppercase text-muted">
                  {family}
                </Text>
                {group.map((m) => (
                  <Select.Item
                    key={modelKey(m)}
                    value={modelKey(m)}
                    label={m.name}
                  >
                    <View className="flex-1">
                      <Select.ItemLabel />
                      {(m.provider_id || m.description) && (
                        <Select.ItemDescription numberOfLines={1}>
                          {m.provider_id ? "Custom provider" : m.description}
                        </Select.ItemDescription>
                      )}
                    </View>
                    <Select.ItemIndicator />
                  </Select.Item>
                ))}
              </Fragment>
            ))}
          </BottomSheetScrollView>
        </Select.Content>
      </Select.Portal>
    </Select>
  );
}
