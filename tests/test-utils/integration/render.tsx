import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, renderHook } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import { tamaguiConfig } from "@/tamagui.config";

const clients = new Set<QueryClient>();
export function clearClients() {
  for (const client of clients) client.clear();
  clients.clear();
}
function createClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  clients.add(client);
  return client;
}

export function renderViewModel<T>(hook: () => T, client = createClient()) {
  return {
    client,
    ...renderHook(hook, {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }),
  };
}

export function renderWithProviders(ui: ReactElement) {
  const client = createClient();
  return {
    ...render(ui, {
      wrapper: ({ children }) => (
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 390, height: 844 },
            insets: { top: 0, left: 0, right: 0, bottom: 0 },
          }}
        >
          <TamaguiProvider config={tamaguiConfig} defaultTheme="light">
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
          </TamaguiProvider>
        </SafeAreaProvider>
      ),
    }),
    client,
  };
}
