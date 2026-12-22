#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

suite=${1:-core}
case "$suite" in
  core|regression) ;;
  *) echo 'Usage: bash .maestro/run.sh [core|regression]' >&2; exit 2 ;;
esac

# Verify that persistence works repeatedly, each time starting from clearState.
persistence_runs=2
flows=(core/01-login.yaml)
for ((i=0; i<persistence_runs; i++)); do
  flows+=(core/02-persistence.yaml)
done
if [[ $suite == regression ]]; then
  flows+=(regression/*.yaml)
fi

report_failure() {
  local flow=$1 output=$2 dest=$3 exit_code=$4
  if [[ ${GITHUB_ACTIONS:-} != true ]]; then
    echo "Maestro failure: $output/console" >&2
    return
  fi
  mkdir -p "$dest"
  # Never copy raw Maestro logs. Only emit command categories and IDs from the flows.
  {
    echo "$flow"
    echo "Maestro exit code: $exit_code"
    awk '
      FILENAME != ARGV[ARGC-1] {
        if ($1 == "id:" && $2 ~ /^[a-zA-Z0-9_-]+$/) ids[$2] = 1
        next
      }
      /COMPLETED|FAILED|SKIPPED/ {
        if (!match($0, /Launch app|Stop app|Assert that|Tap on|Scroll|Wait until|Input text|Erase text|Hide [Kk]eyboard|Run/)) next
        command = substr($0,RSTART,RLENGTH)
        target = ""
        for (id in ids) if (index($0,id)) target = " id=" id
        print ++n, command target, ($0 ~ /FAILED/ ? "failed" : ($0 ~ /SKIPPED/ ? "skipped" : "passed"))
      }' common/*.yaml "$flow" "$output/console"
    if ! grep -Eio -m 5 "Couldn't hide the keyboard|Assertion is false|Element not found|Unable to find|timed out|No devices found|Not enough devices connected|Unable to launch app|No device available|Connection refused|Failed to launch|driver error" "$output/console"; then
      echo "Unclassified Maestro failure"
    fi
  } | tee "$dest/steps.log"
  # Maestro 2.14 stores failures under <flow>/screenshots/step-<number>-<command>.png.
  find "$output" -type f \( -path '*/screenshots/step-*.png' -o -name 'screenshot*.png' \) \
    -exec cp {} "$dest/failure.png" \; -quit
}

runner=(maestro)
if [[ -n ${MAESTRO_DEVICE_ID:-} ]]; then
  runner+=(--device "$MAESTRO_DEVICE_ID")
fi
maestro check-syntax common/*.yaml core/*.yaml regression/*.yaml
failures=0
total=0
for flow in "${flows[@]}"; do
  total=$((total+1))
  echo "[$total/${#flows[@]}] Running $flow"
  output=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/maestro.XXXXXXXX")
  if "${runner[@]}" test --no-ansi --test-output-dir "$output" --debug-output "$output" "$flow" >"$output/console" 2>&1; then
    echo "PASS $flow"
  else
    exit_code=$?
    echo "FAIL $flow" >&2
    failures=$((failures+1))
    report_failure "$flow" "$output" "${RUNNER_TEMP:-/tmp}/mock-failure/$total-${flow##*/}" "$exit_code"
    if [[ $suite == core ]]; then break; fi
  fi
done
echo "Maestro $suite: $total executed, $failures failed"
exit "$((failures > 0))"
