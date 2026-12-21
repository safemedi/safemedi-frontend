import { fireEvent, render } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import { EmojiCard } from "@/components/ui/EmojiCard";
import config from "@/tamagui.config";

it("카드를 누르면 선택을 요청하고 변경된 선택 상태를 안내한다", () => {
  const props = { emoji: "🍎", label: "사과", onPress: jest.fn() };
  const { getByRole, rerender } = render(<EmojiCard {...props} selected={false} />, {
    wrapper: ({ children }) => (
      <TamaguiProvider config={config} defaultTheme="light">
        {children}
      </TamaguiProvider>
    ),
  });
  fireEvent.press(getByRole("button", { name: "사과, 선택 안 됨", selected: false }));
  expect(props.onPress).toHaveBeenCalledTimes(1);
  rerender(<EmojiCard {...props} selected />);
  expect(getByRole("button", { name: "사과, 선택됨", selected: true })).toBeTruthy();
});
