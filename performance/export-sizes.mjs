import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const directories = process.argv.slice(2);
if (!directories.length) throw Error("Expo export 결과 디렉터리를 지정하세요.");

for (const directory of directories) {
  const metadata = JSON.parse(readFileSync(join(directory, "metadata.json"), "utf8"));
  const size = (file) => statSync(join(directory, file)).size;
  const assetBytes = readdirSync(join(directory, "assets")).reduce(
    (sum, file) => sum + size(join("assets", file)),
    0,
  );
  for (const [platform, { bundle, assets }] of Object.entries(metadata.fileMetadata)) {
    const fonts = new Set(assets.filter((file) => file.ext === "ttf").map((file) => file.path));
    console.log(
      JSON.stringify({
        platform,
        bundle,
        bundleBytes: size(bundle),
        assetBytes,
        fonts: fonts.size,
        fontBytes: [...fonts].reduce((sum, file) => sum + size(file), 0),
      }),
    );
  }
}
