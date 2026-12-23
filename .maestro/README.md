# SM-6 · Maestro 실행 가이드

## 실행 전

- **데이터를 지워도 되는 전용 에뮬레이터 또는 시뮬레이터만 사용한다.** 모든 flow의 `clearState`는 E2E 앱 `com.safemedi.e2e`만 초기화한다. 이전 ID로 만든 빌드는 사용하지 않는다.
- Node 22, Yarn Classic, EAS CLI, Java 21, Maestro CLI 2.14.0을 준비한다. Android는 adb, iOS는 macOS와 Xcode가 필요하다. 여러 기기가 켜져 있으면 아래와 같이 대상 기기를 지정한다.
- EAS 프로젝트 접근 권한, preview 환경 설정과 `com.safemedi.e2e`용 Android 서명 자격 증명을 확인한다. 첫 CI 실행 전 EAS에 새 앱 ID의 서명을 준비한다. E2E는 Firebase 설정 파일과 기존 앱 링크를 사용하지 않는다. 인증 정보나 환자 자료를 저장소에 넣지 않는다.
- 아래 명령은 저장소 루트에서 실행한다. EAS 원격 빌드는 사용량이 발생한다. 이미 같은 커밋의 E2E 빌드가 있다면 해당 파일을 설치한다.

```bash
yarn install --frozen-lockfile
eas build --platform android --profile e2e
# 빌드 결과에서 APK를 내려받는다.
adb install -r /path/to/mock.apk

# iOS는 시뮬레이터용 빌드 결과의 압축을 푼다.
eas build --platform ios --profile e2e
xcrun simctl install booted /path/to/SafeMediE2E.app
```

## Mock 실행과 재현

```bash
maestro check-syntax .maestro/*/*.yaml
maestro test .maestro/core/01-login.yaml
bash .maestro/run.sh core
bash .maestro/run.sh regression
# adb devices 또는 xcrun simctl list devices booted에서 확인한 ID 사용
MAESTRO_DEVICE_ID=emulator-5562 bash .maestro/run.sh regression
# 실패한 시나리오 하나만 재현하는 예
maestro test .maestro/regression/edit-logout.yaml
```

- core는 초기화 후 로그인 화면과 E2E 전용 가입 버튼을 확인하고 회원 로그인 → 오늘 일정 0/1 → 완료 → 앱 종료·재실행 → 1/1 검증을 두 번 실행한다. 각 회차는 초기화부터 독립적으로 시작한다. `schedule-synced`와 완료 수치를 함께 확인해 저장·재조회 중 앱 종료를 방지한다. core는 첫 실패에서 중단한다.
- regression은 core와 가입·건강정보 입력 후 프로필의 생년월일·신장·몸무게 대조, 처방전 선택·분석·등록, 점심 복약 시간 추가와 로그아웃 후 재실행, 권한 거부·사진 추출 실패, 성분 분석 실패 후 재시도와 등록, 세션 만료를 실행한다. 일반 등록과 분석 재시도 후에는 복약 관리 목록에서 새로 등록한 `테스트 처방전`을 확인한다. 로그아웃 직후와 앱 재실행 후 모두 로그인 화면을 확인한다. 실패가 있어도 남은 시나리오를 실행하고 마지막에 한 건 이상 실패하면 종료 코드 1을 반환한다.
- Metro는 EAS 프로필과 앱 환경이 모두 `e2e`이고 Mock이 켜진 경우에만 테스트 세션을 연결한다. 서버 주소는 `https://maestro.invalid`다. 카카오 버튼은 기존 회원, 별도 버튼은 신규 회원(`signup`), 사진 추출 실패(`failure`), 최초 성분 분석 실패(`analysis`), 세션 만료(`expired`)를 선택한다. 운영 환경은 Mock을 차단한다.
- 갤러리는 번들 내 아이콘을 가상 이미지로 선택한다. 카메라 권한 요청은 거부 결과만 주입하고 앱의 권한 처리 코드를 실행한다. 사진 추출·성분 분석 오류는 Mock API에서 반환한다. 푸시 동기화는 생략한다. 복약 완료 기록만 Mock 서버 데이터 중 AsyncStorage에 남고 등록·수정은 프로세스 내에서만 유지된다.
- 로컬 실패 시 출력된 임시 디렉터리의 console을 확인한다. CI는 `release`, `release/**` push에서만 Android와 iOS regression을 자동 실행한다. 수동 실행은 `dev`에서 Android core, 그 외 브랜치에서 양 플랫폼 regression을 실행한다. GitHub preview 환경에 EXPO_TOKEN이 필요하다.
- EAS `e2e` 프로필에서 앱 환경이나 Mock 플래그가 잘못되면 Metro 설정 단계에서 실패한다. Android CI는 에뮬레이터 시작 전에 APK 번들에서 테스트 세션의 `maestro-local` 문자열을 검사한다. 이 반환값을 변경하면 워크플로 검사도 갱신한다.
- APK 검사 실패 시 Metro 설정을 확인하고 Actions → Maestro Mock → Run workflow에서 대상 브랜치를 선택한 뒤 `Clear EAS build cache`를 켜고 한 번 재실행한다. 검사를 통과해도 `login-signup`이 보이지 않으면 실패 화면과 로그인 화면의 테스트 세션 상태를 확인한다.
- CI의 `mock-failure-<platform>`에서 실행 순번과 YAML 파일명별로 `steps.log`와 실패 화면을 확인한다. 로그에는 Maestro 종료 코드, 단계 번호, 명령 종류, 콘솔에서 식별된 YAML testID와 허용된 오류 분류만 남긴다. 분류되지 않은 오류는 원문을 제외하고 `Unclassified Maestro failure`로 표시한다. 기기 연결 전 실패 시 스크린샷이 없을 수 있다. 전용 Mock 기기의 실패 화면과 선별 로그만 3일 보관한다. 원본 콘솔, UI 트리, 빌드 URL, 실제 사용자 화면을 첨부하지 않는다.

## 로컬 네이티브 빌드

기존 네이티브 폴더와 로컬 환경 설정을 보호하려면 별도 디렉터리에서 실행한다. 아래 예시는 커밋된 소스와 Apple Silicon의 arm64 가상 기기를 사용한다. 실행 중인 기기의 ID를 확인한 뒤 해당 플랫폼 명령만 실행한다.

```bash
work=$(mktemp -d)
git archive HEAD | tar -x -C "$work"
cd "$work"
yarn install --frozen-lockfile
export EAS_BUILD_PROFILE=e2e EXPO_PUBLIC_APP_ENV=e2e EXPO_PUBLIC_USE_MOCK_API=true
export EXPO_PUBLIC_API_BASE_URL=https://maestro.invalid SENTRY_DISABLE_AUTO_UPLOAD=true
node_modules/.bin/expo prebuild --no-install

# Android
export MAESTRO_DEVICE_ID=emulator-5562 # adb devices에서 확인한 값으로 교체
(cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a)
adb -s "${MAESTRO_DEVICE_ID:?}" install -r android/app/build/outputs/apk/release/app-release.apk

# iOS
export MAESTRO_DEVICE_ID="<부팅된 iPhone의 UDID>"
(cd ios && pod install && xcodebuild -workspace SafeMediE2E.xcworkspace \
  -scheme SafeMediE2E -configuration Release -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath ../derived ARCHS=arm64)
xcrun simctl install "${MAESTRO_DEVICE_ID:?}" derived/Build/Products/Release-iphonesimulator/SafeMediE2E.app

bash .maestro/run.sh regression
```

Android에서 Reanimated 링크 중 `libworklets.so`가 없다고 나올 때는 같은 작업 디렉터리에서 다음을 실행한다. 2026-12-22 로컬 빌드에서는 Worklets가 생성한 동일 ABI의 Release 파일이 CMake 입력 경로에 없어 이 절차로 빌드했다. 다른 버전이나 Debug 파일을 복사하지 않는다.

```bash
(
  set -e
  cd android
  ./gradlew :react-native-worklets:externalNativeBuildRelease :react-native-worklets:prefabReleasePackage -PreactNativeArchitectures=arm64-v8a
  w=../node_modules/react-native-worklets/android/build/intermediates
  target="$w/cmake/release/obj/arm64-v8a"
  mkdir -p "$target"
  cp -n "$w/prefab_package/release/prefab/modules/worklets/libs/android.arm64-v8a/libworklets.so" "$target/"
  ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
)
```

## 검증 기록

2026-12-22에 앱 소스 `d6c4e11`과 로컬 수정한 Maestro 스크립트로 검증했다. Maestro 2.14.0에서 플랫폼별로 로그인 1회, 초기화 → 인증 → 복약 완료 → 재실행 후 1/1 확인 2회, 회귀 시나리오 6개를 실행했다. 권한 거부는 주입한 응답으로 검증했다. iOS 숫자 키보드에서 `hideKeyboard`가 실패해 가입 화면 제목을 탭하도록 수정한 후 양 플랫폼 전체를 다시 실행했다.

| 대상 | 결과 | 남은 확인 |
| --- | --- | --- |
| Android Mock | Pixel 3a API 34 arm64 에뮬레이터, Release APK, 9/9 통과 | CI의 API 35 x86_64 검증 |
| iOS Mock | iPhone 17 Pro iOS 26.5 시뮬레이터, Release, 9/9 통과 | CI 시뮬레이터 검증 |
| 운영 분리 | Android 운영 JS 번들에서 테스트 인증 문자열 제외 확인 | 서명된 운영 앱에서 전용 버튼 부재와 카카오 SDK 호출 확인 |
| dev 서버 연동 | Android API 34 Release, 기존 회원의 카카오 로그인부터 복약 완료·재실행·로그아웃까지 확인 | 신규 가입·건강정보 입력 및 iOS 서버 연동은 미검증 |
| 실기기 | 이번 검증 범위에서 제외 | 아래 체크리스트는 추후 참고용 |
| CI | 로컬에서 iOS 실패 자료를 재생해 단계 로그의 입력값 제외와 `failure.png` 수집 확인 | GitHub Actions에서 EAS 빌드, 기기 부팅, 실패 자료 업로드 확인 |

## 스테이징과 실기기

### 2026-12-22 dev 서버 검증 결과

앱 소스 `d6c4e11`, Android 전용 에뮬레이터, `EXPO_PUBLIC_API_BASE_URL=https://dev-api.safemedi.store`, `EXPO_PUBLIC_USE_MOCK_API=false`로 확인했다. 카카오 인증은 사용자가 직접 진행했고 이후 결과는 앱 화면과 재실행 후 재조회로 확인했다. DB는 직접 조회하지 않았다.

- 인증 전 내 정보·처방전 목록·오늘 일정 조회는 모두 HTTP 401이었다. 로그인 후 재실행 시 대시보드와 오늘 일정 0/0을 확인했다.
- 갤러리에서 합성 이미지 선택 → 약품 1개와 기간 추출 → 성분 분석 → 등록 후 0/1을 확인했다. 복약 관리에서 점심 시간을 추가하고 재실행 후 변경된 두 시간을 확인했다.
- 지난 아침 일정은 미복용으로 표시돼 완료 버튼이 없었다. 테스트 처방전을 삭제하고 같은 이미지로 다시 등록할 때 약물 수정의 추가 복용 시간에 현재 시각을 입력했다. 0/1 → 복약 완료 → 1/1 → 강제 종료·재실행 후 1/1을 확인했다.
- 고유한 테스트 제목을 대조해 이번에 등록한 처방전만 삭제했다. 재실행 후 오늘 일정이 0/0으로 복원됐고 로그아웃 후 재실행 시 로그인 화면이 표시됐다.

### 후속 검증 절차

1. 스테이징 호스트, 테스트 전용 계정, 합성 처방전, 계정별 초기화 담당자 및 승인된 초기화 절차를 확보한다. 로그인 전 신규 상태와 기존 회원의 오늘 미복약 일정 한 건을 각각 준비한다.
2. Mock이 꺼진 스테이징 빌드의 대상 서버를 확인한다. Mock 전용 실행 스크립트는 사용하지 않는다. 실제 인증으로 가입·처방전 등록·일정·복약 완료·재실행·수정·로그아웃을 확인하고 서버 상태와 대조한다.
3. 전용 계정만 초기화하고 같은 일정이 다시 미복약인지 확인한다. 실제 이름, 토큰, 원본 사진과 건강정보를 결과에 남기지 않는다.

- [ ] Android와 iOS 각각 카카오 앱 설치·미설치, 인증 취소, 로그인 복귀와 로그아웃
- [ ] 카메라 최초 허용·거부·설정 변경, 갤러리 취소·제한 접근, JPEG/HEIC 방향과 업로드
- [ ] 합성 이미지 분석 성공·실패와 재시도, 푸시 권한, 앱 강제 종료 후 세션·복약 상태

기록 양식은 `커밋 | 플랫폼·OS | Mock/스테이징/실기기 | 케이스 | 기대 결과 | 실제 결과 | 초기화 여부 | CI 실행 링크`를 사용한다.
