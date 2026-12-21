import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";

const screens = {
  MedicationCalendarTab: "manage/medication-calendar",
  MedicationManagementTab: "manage/medication-management",
  PrescriptionScanResultScreen: "scan/prescription-scan-result",
  ProfileScreen: "profile/view",
  FamilyTodayMedicationsScreen: "family/today-medications",
  MedicationHistoryScreen: "dashboard/medication-history",
  LoginScreen: "auth",
  DashboardScreen: "dashboard/home",
  NotificationsScreen: "notification/list",
};
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const scratch = mkdtempSync(join(tmpdir(), "safemedi-"));
const run = (bin, args, env) =>
  execFileSync(`node_modules/.bin/${bin}`, args, {
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
function summarize(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  if (sorted.length !== 30) throw Error("Expected 30 samples");
  return { median: (sorted[14] + sorted[15]) / 2, p95: sorted[28] };
}
try {
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const isDirty =
    execFileSync("git", ["status", "--porcelain", "--untracked-files=normal"]).length > 0;
  const output = process.argv[2] ?? join(scratch, "android");
  if (!process.argv[2])
    run("expo", ["export", "--platform", "android", "--max-workers", "2", "--output-dir", output], {
      NODE_ENV: "production",
      EXPO_NO_TELEMETRY: "1",
    });
  const bundle = read(join(output, "metadata.json")).fileMetadata.android.bundle;
  const bundleSha256 = createHash("sha256")
    .update(readFileSync(join(output, bundle)))
    .digest("hex");
  const metrics = {
    bundleBytes: statSync(join(output, bundle)).size,
    assetBytes: readdirSync(join(output, "assets")).reduce(
      (n, file) => n + statSync(join(output, "assets", file)).size,
      0,
    ),
  };
  const samples = {};
  for (const [name, path] of Object.entries(screens)) {
    run(
      "jest",
      [
        "--runInBand",
        "--runTestsByPath",
        `features/${path}/__tests__/${name}.test.tsx`,
        "-t",
        "화면 마운트와",
      ],
      { SCREEN_PROFILE_DIR: scratch, NODE_ENV: "test" },
    );
    samples[name] = read(join(scratch, `${name}.json`));
    for (const phase of ["mount", "update"]) {
      for (const [key, get] of Object.entries({
        ms: (s) => s[`${phase}Ms`],
        commits: (s) => s[phase].length,
      })) {
        const stats = summarize(samples[name].map(get));
        for (const [stat, value] of Object.entries(stats))
          metrics[[name, phase, key, stat].join(".")] = value;
      }
    }
  }
  const report = {
    commit,
    isDirty,
    bundleSha256,
    reusedExport: Boolean(process.argv[2]),
    node: process.version,
    cpu: cpus()[0].model,
    react: read("node_modules/react/package.json").version,
    bundle,
    metrics,
    samples,
  };
  writeFileSync("performance/latest.json", `${JSON.stringify(report, null, 2)}\n`);
  const baseline = "performance/baseline.json";
  const prev = existsSync(baseline) ? read(baseline).metrics : {};
  console.table(
    Object.fromEntries(
      Object.entries(metrics).map(([k, current]) => [
        k,
        { baseline: prev[k], current, delta: prev[k] === undefined ? null : current - prev[k] },
      ]),
    ),
  );
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
