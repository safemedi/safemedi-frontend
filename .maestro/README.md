# SM-6 · Maestro 실행 가이드

## 실행 전

- **데이터를 지워도 되는 전용 에뮬레이터 또는 시뮬레이터만 사용한다.** 모든 flow의 `clearState`는 E2E 앱 `com.safemedi.e2e`만 초기화한다. 이전 ID로 만든 빌드는 사용하지 않는다.
- Node 22, Yarn Classic, EAS CLI, Java 21, Maestro CLI 2.14.0을 준비한다. Android는 adb, iOS는 macOS와 Xcode가 필요하다. 대상 기기 한 대만 부팅한다.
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
# 실패한 시나리오 하나만 재현하는 예
maestro test .maestro/regression/edit-logout.yaml
```

- core는 초기화 후 로그인 화면과 E2E 전용 가입 버튼을 확인하고 회원 로그인 → 오늘 일정 0/1 → 완료 → 앱 종료·재실행 → 1/1 검증을 두 번 실행한다. 각 회차는 초기화부터 독립적으로 시작한다. `schedule-synced`와 완료 수치를 함께 확인해 저장·재조회 중 앱 종료를 방지한다. core는 첫 실패에서 중단한다.
- regression은 core와 가입·건강정보 입력 후 프로필의 생년월일·신장·몸무게 대조, 처방전 선택·분석·등록, 점심 복약 시간 추가와 로그아웃, 권한 거부·사진 추출 실패, 성분 분석 실패 후 재시도와 등록, 세션 만료를 실행한다. 실패가 있어도 남은 시나리오를 실행하고 마지막에 한 건 이상 실패하면 종료 코드 1을 반환한다.
- Metro는 EAS 프로필과 앱 환경이 모두 `e2e`이고 Mock이 켜진 경우에만 테스트 세션을 연결한다. 서버 주소는 `https://maestro.invalid`다. 카카오 버튼은 기존 회원, 별도 버튼은 신규 회원(`signup`), 사진 추출 실패(`failure`), 최초 성분 분석 실패(`analysis`), 세션 만료(`expired`)를 선택한다. 운영 환경은 Mock을 차단한다.
- 갤러리는 번들 내 아이콘을 가상 이미지로 선택한다. 카메라 권한 요청은 거부 결과만 주입하고 앱의 권한 처리 코드를 실행한다. 사진 추출·성분 분석 오류는 Mock API에서 반환한다. 푸시 동기화는 생략한다. 복약 완료 기록만 Mock 서버 데이터 중 AsyncStorage에 남고 등록·수정은 프로세스 내에서만 유지된다.
- 로컬 실패 시 출력된 임시 디렉터리의 console을 확인한다. CI는 dev push에서 Android core, release 및 release/** push에서 양 플랫폼 regression을 실행한다. 수동 실행도 선택한 브랜치 기준이다. GitHub preview 환경에 EXPO_TOKEN이 필요하다.
- CI의 `mock-failure-<platform>`에서 실행 순번과 YAML 파일명별로 `steps.log`와 실패 화면을 확인한다. 로그에는 단계 번호, 명령 종류, 콘솔에서 식별된 YAML testID와 허용된 오류 분류만 남긴다. 기기 연결 전 실패 시 스크린샷이 없을 수 있다. 전용 Mock 기기의 실패 화면과 선별 로그만 3일 보관한다. 원본 콘솔, UI 트리, 빌드 URL, 실제 사용자 화면을 첨부하지 않는다.

## 검증 기록

| 대상 | 결과 | 남은 확인 |
| --- | --- | --- |
| Android Mock | Expo prebuild 및 JS 번들 생성 성공. 연결 기기 0대로 첫 flow 실행 중단 | APK 설치 후 core 연속 통과, regression |
| iOS Mock | Expo prebuild 및 JS 번들 생성 성공. 시뮬레이터 미실행 | macOS에서 regression |
| 운영 분리 | Android 운영 JS 번들에서 테스트 인증 문자열 제외 확인 | 서명된 운영 앱에서 전용 버튼 부재와 카카오 SDK 호출 확인 |
| 스테이징 | 미실행. 전용 계정 및 초기화 절차 미확인 | 아래 절차에 따른 별도 검증 |
| 실기기 | 미실행 | 아래 체크리스트 기록 |
| CI | 워크플로 정적 검사 통과. 원격 실행 전 | 빌드, 기기 부팅, 실패 자료 확인 |

## 스테이징과 실기기

1. 스테이징 호스트, 테스트 전용 계정, 합성 처방전, 계정별 초기화 담당자 및 승인된 초기화 절차를 확보한다. 로그인 전 신규 상태와 기존 회원의 오늘 미복약 일정 한 건을 각각 준비한다.
2. Mock이 꺼진 스테이징 빌드의 대상 서버를 확인한다. Mock 전용 실행 스크립트는 사용하지 않는다. 실제 인증으로 가입·처방전 등록·일정·복약 완료·재실행·수정·로그아웃을 확인하고 서버 상태와 대조한다.
3. 전용 계정만 초기화하고 같은 일정이 다시 미복약인지 확인한다. 실제 이름, 토큰, 원본 사진과 건강정보를 결과에 남기지 않는다.

- [ ] Android와 iOS 각각 카카오 앱 설치·미설치, 인증 취소, 로그인 복귀와 로그아웃
- [ ] 카메라 최초 허용·거부·설정 변경, 갤러리 취소·제한 접근, JPEG/HEIC 방향과 업로드
- [ ] 합성 이미지 분석 성공·실패와 재시도, 푸시 권한, 앱 강제 종료 후 세션·복약 상태

기록 양식은 `커밋 | 플랫폼·OS | Mock/스테이징/실기기 | 케이스 | 기대 결과 | 실제 결과 | 초기화 여부 | CI 실행 링크`를 사용한다.
