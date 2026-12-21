import { writeFileSync } from "node:fs";
import { render } from "@testing-library/react-native";
import { type ComponentType, Profiler } from "react";

export function measureScreenRender(name: string, Screen: ComponentType, prepare?: () => void) {
  const dir = process.env.SCREEN_PROFILE_DIR;
  if (!dir) return;
  it("화면 마운트와 부모 갱신 비용을 측정한다", () => {
    prepare?.();
    const samples = [];
    for (let i = 0; i < 35; i++) {
      const commits: number[] = [];
      const tree = () => (
        <Profiler id={name} onRender={(_, __, ms) => commits.push(ms)}>
          <Screen />
        </Profiler>
      );
      const start = process.hrtime.bigint();
      const view = render(tree());
      const mounted = process.hrtime.bigint();
      const mount = commits.splice(0);
      view.rerender(tree());
      const updated = process.hrtime.bigint();
      const update = commits.splice(0);
      view.unmount();
      if (i >= 5)
        samples.push({
          mount,
          update,
          mountMs: Number(mounted - start) / 1e6,
          updateMs: Number(updated - mounted) / 1e6,
        });
    }
    expect(samples.every(({ mount, update }) => mount.length && update.length)).toBe(true);
    writeFileSync(`${dir}/${name}.json`, JSON.stringify(samples));
  });
}
