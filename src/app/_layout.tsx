import "@/global.css";

import { AnimatedSplashOverlay } from "@/components/animated-icon";
import { ChatDrawerContent } from "@/components/chat/drawer-content";
import { useAuthStore } from "@/store/auth-store";
import { useCatalogStore } from "@/store/catalog-store";
import { useConversationsStore } from "@/store/conversations-store";
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import { Drawer } from "expo-router/drawer";
import * as SplashScreen from "expo-splash-screen";
import { HeroUINativeProvider, useThemeColor } from "heroui-native";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { useUniwind } from "uniwind";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { theme } = useUniwind();
  const foreground = useThemeColor("foreground");
  const background = useThemeColor("background");
  const status = useAuthStore((s) => s.status);
  const restore = useAuthStore((s) => s.restore);
  const authenticated = status === "authenticated";

  // Verify the persisted session once; the native splash stays up until it is known.
  useEffect(() => {
    void restore();
  }, [restore]);

  // Catalogs and history belong to the signed-in user.
  useEffect(() => {
    if (!authenticated) {
      useCatalogStore.getState().reset();
      useConversationsStore.getState().reset();
    }
  }, [authenticated]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <HeroUINativeProvider>
          <ThemeProvider value={theme === "dark" ? DarkTheme : DefaultTheme}>
            {/* Hides the native splash once mounted, so mount it only after the session is known
                — otherwise the login screen would flash before a valid session is restored. */}
            {status !== "unknown" && <AnimatedSplashOverlay />}
            <Drawer
              drawerContent={(props) => <ChatDrawerContent {...props} />}
              screenOptions={{
                headerTintColor: foreground,
                // headerShadowVisible removes shadow/elevation/border; the explicit background
                // removes the color seam (header defaults to colors.card, not bg-background).
                headerShadowVisible: false,
                headerStyle: { backgroundColor: background },
                // Default drawer width is 360dp (minus 56 on narrow screens); 100% covers the
                // full window on native (getDrawerWidth converts the percentage) and web.
                // The library hardcodes right-side corner radii for a 'front' drawer; at full
                // width those notches expose the screen behind, so square the corners off.
                drawerStyle: {
                  width: "100%",
                  borderTopRightRadius: 0,
                  borderBottomRightRadius: 0,
                },
              }}
            >
              <Drawer.Protected guard={authenticated}>
                <Drawer.Screen name="index" options={{ title: "" }} />
                <Drawer.Screen name="chat/[id]" options={{ title: "" }} />
              </Drawer.Protected>
              <Drawer.Protected guard={!authenticated}>
                <Drawer.Screen
                  name="login"
                  options={{ headerShown: false, swipeEnabled: false }}
                />
              </Drawer.Protected>
            </Drawer>
          </ThemeProvider>
        </HeroUINativeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
