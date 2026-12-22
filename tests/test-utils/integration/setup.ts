import AsyncStorage from "@react-native-async-storage/async-storage";
import { cleanup } from "@testing-library/react-native";
import { queryClient } from "@/api/query-client";
import { useIngredientAnalysisStore } from "@/features/scan/ingredient-analysis/useIngredientAnalysisStore";
import { usePrescriptionDraftStore } from "@/features/scan/prescription-scan/usePrescriptionDraftStore";
import { useInvitationNavigationStore } from "@/stores/invitationNavigationStore";
import { useSessionStore } from "@/stores/sessionStore";
import { useUserStore } from "@/stores/userStore";
import { resetHttp } from "./http";
import { clearClients } from "./render";

jest.mock("@/constants/api-config", () => ({
  apiConfig: {
    baseUrl: require("./http").baseUrl,
    useMock: false,
    useXhrFetch: false,
    timeoutMs: 30000,
  },
}));
jest.mock("@sentry/react-native", () => ({ captureException: jest.fn() }));
jest.mock("expo-router", () => ({
  useNavigation: () => ({ dispatch: jest.fn() }),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
}));
jest.mock("@react-navigation/native", () => ({
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
  useFocusEffect: (effect: () => void) => require("react").useEffect(effect, [effect]),
}));

afterEach(async () => {
  cleanup();
  clearClients();
  queryClient.clear();
  useSessionStore.setState(useSessionStore.getInitialState(), true);
  useUserStore.setState(useUserStore.getInitialState(), true);
  useInvitationNavigationStore.setState(useInvitationNavigationStore.getInitialState(), true);
  usePrescriptionDraftStore.setState(usePrescriptionDraftStore.getInitialState(), true);
  useIngredientAnalysisStore.setState(useIngredientAnalysisStore.getInitialState(), true);
  await AsyncStorage.clear();
  jest.useRealTimers();
  jest.clearAllMocks();
  resetHttp();
});
