const fs = require("node:fs");
const path = require("node:path");
const { withAppDelegate, withMainApplication } = require("@expo/config-plugins");

function injectSentry(source, language, environment, dsn) {
  // prebuild를 반복하거나 개발 환경으로 돌아갈 때 이전 DSN과 초기화를 남기지 않는다.
  const clean = source.replace(
    /\/\/ safemedi-sentry:start\n[\s\S]*?\/\/ safemedi-sentry:end\n/g,
    "",
  );
  if (!["preview", "production"].includes(environment) || !dsn) return clean;
  if (!/^https:\/\/[a-zA-Z0-9_-]+@[a-zA-Z0-9.-]+(?::\d+)?\/(?:[\w.-]+\/)*\d+$/.test(dsn)) {
    throw new Error("Invalid EXPO_PUBLIC_SENTRY_DSN");
  }

  const ios = language === "swift";
  const anchor = ios ? "let delegate = ReactNativeDelegate()" : "super.onCreate()";
  if ((!ios && language !== "kt") || clean.split(`${anchor}\n`).length !== 2) {
    throw new Error("Cannot safely install Sentry privacy filters in the Expo entry point");
  }
  const template = fs.readFileSync(
    path.join(__dirname, "sentry", ios ? "ios.swift" : "android.kt"),
    "utf8",
  );
  const call = ios
    ? `startSafeMediSentry(dsn: "${dsn}", environment: "${environment}")`
    : `startSafeMediSentry(this, "${dsn}", "${environment}")`;
  const block = (code) => `// safemedi-sentry:start\n${code}\n// safemedi-sentry:end\n`;
  return clean.replace(`${anchor}\n`, `${anchor}\n${block(`    ${call}`)}`) + block(template);
}

function withSentryPrivacy(config) {
  function applyFilter(mod) {
    const entry = mod.modResults;
    entry.contents = injectSentry(
      entry.contents,
      entry.language,
      process.env.EXPO_PUBLIC_APP_ENV,
      process.env.EXPO_PUBLIC_SENTRY_DSN,
    );
    return mod;
  }
  return withMainApplication(withAppDelegate(config, applyFilter), applyFilter);
}

module.exports = withSentryPrivacy;
module.exports.injectSentry = injectSentry;
