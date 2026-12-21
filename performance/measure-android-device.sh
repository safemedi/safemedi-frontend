#!/usr/bin/env bash
set -euo pipefail
package=com.safemedi
command -v adb >/dev/null || { echo "Android platform-tools의 adb가 필요합니다." >&2; exit 1; }
adb get-state >/dev/null
adb shell pm path "$package" | grep -q '^package:'
out=$(mktemp -d performance/device-XXXXXXXX)
echo "$out"
adb shell getprop ro.product.model > "$out/model.txt"
adb shell getprop ro.build.version.sdk > "$out/sdk.txt"
adb shell dumpsys package "$package" | grep -E 'versionCode=|versionName=' > "$out/version.txt"
for i in 1 2 3 4 5; do
  adb shell am force-stop "$package"
  adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p "$package" > "$out/start-$i.txt"
  grep -E '^Status: ok' "$out/start-$i.txt"
  grep '^TotalTime:' "$out/start-$i.txt"
  sleep 5
done
read -r -p '테스트 계정으로 대시보드를 열고 Enter를 누르세요. '
adb shell dumpsys meminfo "$package" > "$out/before.txt"
adb shell dumpsys gfxinfo "$package" reset >/dev/null
read -r -p '알림 진입과 뒤로 가기를 10회 반복한 뒤 Enter를 누르세요. '
adb shell dumpsys gfxinfo "$package" framestats > "$out/frames.txt"
adb shell dumpsys meminfo "$package" > "$out/after.txt"
grep -E 'Total frames rendered|Janky frames|95th percentile' "$out/frames.txt" || echo "프레임 통계를 직접 확인하세요."
