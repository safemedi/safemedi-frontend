const { withXcodeProject } = require("@expo/config-plugins");

const PHASE_NAME = "Check Apple Sign In signing";
const SCRIPT = [
  'if [ "$PLATFORM_NAME" = "iphonesimulator" ] && [ "$CODE_SIGNING_ALLOWED" = "NO" ] &&',
  '  [ "$PRODUCT_BUNDLE_IDENTIFIER" != "com.safemedi.e2e" ]; then',
  '  echo "warning: This unsigned simulator build cannot test Sign in with Apple."',
  "fi",
].join("\n");

function withIosAppleSignInSigningCheck(config) {
  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const { uuid, target } = project.getTarget("com.apple.product-type.application");
    if (!target.buildPhases.some(({ comment }) => comment === PHASE_NAME)) {
      const options = {
        shellPath: "/bin/sh",
        shellScript: SCRIPT,
      };
      const { buildPhase } = project.addBuildPhase(
        [],
        "PBXShellScriptBuildPhase",
        PHASE_NAME,
        uuid,
        options,
      );
      buildPhase.alwaysOutOfDate = 1;
      buildPhase.showEnvVarsInLog = 0;
    }
    return config;
  });
}

module.exports = withIosAppleSignInSigningCheck;
