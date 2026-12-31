# SafeMedi 💊

> 처방전 등록부터 매일의 복약 기록까지, 나와 가족의 복약 관리를 한곳에서.

![프로젝트 사진](./assets/docs/intro.png)

## 📋 프로젝트 정보

| 항목 | 내용 |
| --- | --- |
| 프로젝트명 | SafeMedi |
| 프로젝트 설명 | 처방전 스캔과 성분 분석을 통한 병용금기 예방, 복약 기록, 가족 건강 정보 공유를 지원하는 모바일 앱 |
| 플랫폼 | Android · iOS |
| 개발 기간 | 2026.04 ~ 현재 |
| 배포 주소 | 추후 추가 |
| Frontend | [safemedi-frontend](https://github.com/safemedi/safemedi-frontend) |
| Backend | [safemedi-backend](https://github.com/safemedi/safemedi-backend) |

## 👥 팀 소개

팀원 이름과 담당 업무를 아래 표에 추가해주세요.

| 이름 | 역할 |
| --- | --- |
| 조건희 | 팀장, Frontend, Backend |
| 정민성 | Backend, Infra |
| 김민호 | Backend |

## 🎯 프로젝트 소개

SafeMedi는 처방전과 복약 정보를 정리하고, 매일의 복용 여부를 기록할 수 있는 서비스입니다.
처방전을 촬영하거나 앨범에서 불러와 약물 정보를 확인하고, 개인의 상태와 복약중인 약에 따른 병용금기를 예방하고 복약 관리에 활용할 수 있습니다.

개인의 복약 기록뿐 아니라 연결된 가족의 복약 현황과 건강 정보도 확인할 수 있으며,

### 주요 기능

- **처방전 스캔**: 카메라 촬영·앨범 선택을 통한 처방전 이미지 등록 및 인식 결과 확인
- **성분 분석**: 스캔한 약물의 성분 분석 결과와 병용금기 주의 정보 확인
- **오늘의 복약**: 복약 일정 조회, 복용 여부 기록 및 복약 이력 확인
- **복약 리포트**: 캘린더, 복약 통계, 처방전·복용 정보 관리
- **가족 연결**: 초대 링크를 통한 가족 연결 및 가족의 복약·건강 정보 조회
- **주변 의료시설**: 현재 위치 기반 지도와 카테고리·키워드 검색
- **사용자·알림 관리**: 카카오 로그인, 프로필·건강 정보 관리, 알림 목록 및 푸시 알림 연동

## 🚀 시작 가이드

### 요구 사항

- **Node.js 22.14.0**: 저장소의 EAS 빌드 환경 기준
- **Yarn 1.22.22**: `package.json`의 `packageManager` 기준
- **Android**: Android Studio, Android SDK, 에뮬레이터 또는 실기기
- **iOS**: macOS, Xcode, CocoaPods, 시뮬레이터 또는 실기기
- API 서버 주소, Kakao 앱 설정, 플랫폼별 Firebase 설정 파일

카카오 로그인과 Firebase 등 네이티브 모듈을 사용하므로 **개발 빌드(Development Build)를** 사용합니다.
Expo Go만으로는 전체 기능을 실행할 수 없습니다.

### 1. 설치

```bash
# 저장소 클론 및 이동
git clone https://github.com/safemedi/safemedi-frontend.git
cd safemedi-frontend

# 의존성 설치
yarn install --frozen-lockfile
```

### 2. 환경 변수 설정

프로젝트 루트에 `.env.local` 파일을 만들고 아래 값을 실제 개발 환경에 맞게 입력합니다.
현재 저장소에는 `.env.example` 파일이 없습니다.

```dotenv
EXPO_PUBLIC_APP_ENV=development
EXPO_PUBLIC_API_BASE_URL=https://api.example.com
EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY=your-kakao-native-app-key
EXPO_PUBLIC_KAKAO_MAP_JS_KEY=your-kakao-javascript-key
EXPO_PUBLIC_USE_MOCK_API=false

# 빌드할 플랫폼에 해당하는 Firebase 설정 파일 경로
GOOGLE_SERVICES_JSON=./google-services.json
GOOGLE_SERVICES_PLIST=./GoogleService-Info.plist

# Google 로그인용 OAuth Client ID
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=your-ios-client-id.apps.googleusercontent.com
```

Firebase 설정 파일은 팀에서 전달받아 해당 경로에 배치합니다. Kakao·Firebase의 앱 등록 정보도 빌드 대상과 일치해야 합니다.
실기기에서 실행할 때는 기기에서 접근할 수 있는 API 주소를 사용합니다.

`EXPO_PUBLIC_*` 값은 앱 번들에 포함되므로 서버 비밀 키나 인증 토큰을 넣지 않습니다.
환경 변수 파일과 Firebase 설정 파일은 Git에 커밋하지 않습니다.

### 3. 개발 빌드 및 실행

최초 실행 시 대상 플랫폼의 개발 앱을 빌드하고 설치합니다. 아래 명령은 Metro 개발 서버도 함께 실행합니다.

```bash
# Android
yarn android

# iOS (macOS)
yarn ios
```

개발 앱이 설치된 이후에는 Metro만 실행하고 앱을 연결할 수 있습니다.

```bash
yarn dev
```

네이티브 의존성이나 네이티브 앱 설정을 변경한 경우 개발 앱을 다시 빌드합니다.

Apple 로그인을 확인하려면 `com.safemedi` App ID에 Sign in with Apple을 활성화하고 같은 Bundle ID를 백엔드의 `APPLE_CLIENT_ID`로 설정합니다.

기존 `ios/` 디렉터리가 있으면 `yarn expo prebuild --platform ios`를 먼저 실행해 Apple 로그인 entitlement를 반영합니다. `ios/`가 없는 최초 빌드에서는 `yarn ios --device`가 prebuild를 자동으로 실행합니다.

시뮬레이터에서 Apple 로그인을 확인할 때는 기존 개발 서명이 설정된 Xcode의 `safeMedi` 스킴으로 개발 앱을 빌드합니다. `CODE_SIGNING_ALLOWED=NO`로 빌드하면 프로젝트 파일에 entitlement가 있어도 설치한 앱 서명에서 빠질 수 있습니다. 빌드한 앱을 설치하기 전에 서명에 해당 항목이 있는지 확인합니다.

```bash
codesign -d --entitlements - --xml "/path/to/SafeMedi.app" 2>/dev/null |
  grep -q '<key>com.apple.developer.applesignin</key>'
```

`yarn ios --device`로 개발 앱을 빌드한 뒤 iPhone에서 첫 로그인, 로그아웃 후 재로그인, 회원 탈퇴 후 Apple 연결 해제를 확인합니다.

Google 로그인에서는 앱의 Web Client ID와 백엔드의 `GOOGLE_OAUTH_CLIENT_ID`에 동일한 Web Client ID를 사용합니다. iOS Client ID는 iOS 앱의 Bundle ID에 대응하는 별도 값입니다. 로그인 요청이 `503/AUTH_004`로 실패하면 백엔드 로그에서 Client ID 누락과 Google 공개키 또는 서명 검증 오류를 구분합니다.

iOS에서 `sdk-error code=-2 domain=com.google.GIDSignIn`이 찍히면 Google SDK가 인증 상태를 키체인에 저장하지 못한 것입니다. 시뮬레이터 앱을 기존 개발 서명으로 빌드한 뒤, 앱 서명에 기본 키체인 그룹을 위한 앱 식별자가 있는지 확인합니다.

```bash
codesign -d --entitlements - --xml "/path/to/SafeMedi.app" 2>/dev/null |
  grep -Eq '<key>(com\.apple\.)?application-identifier</key>'
```

### 주요 명령어

| 작업 | 명령어 |
| --- | --- |
| Expo 개발 서버 | `yarn start` |
| 개발 클라이언트용 서버 | `yarn dev` |
| Android 빌드·실행 | `yarn android` |
| iOS 빌드·실행 | `yarn ios` |
| Metro 없이 네이티브 앱 빌드·실행 | `yarn android:dev` / `yarn ios:dev` |
| 린트 | `yarn lint` |
| 린트 자동 수정 | `yarn lint:fix` |
| 전체 테스트 | `yarn test` |
| 단위 테스트 | `yarn test:unit` |
| 통합 테스트 | `yarn test:integration` |
| 커버리지 | `yarn test --coverage` |

## 🛠 기술 스택

| 영역 | 기술 |
| --- | --- |
| 앱 프레임워크 | Expo SDK 54 · React Native 0.81 · React 19 |
| 언어 | TypeScript 5.9 |
| 라우팅 | Expo Router 6 |
| UI·스타일 | Tamagui · 공통 디자인 토큰 |
| 애니메이션 | React Native Reanimated |
| 서버 상태 | TanStack Query 5 |
| 세션·전역 상태 | Zustand 5 |
| HTTP 클라이언트 | ky |
| 폼·검증 | React Hook Form · Zod |
| 로그인 | Kakao Native SDK |
| 지도·위치 | Kakao Maps · React Native WebView · Expo Location |
| 이미지 입력 | Expo Image Picker · Expo Image Manipulator |
| 알림 | React Native Firebase Messaging · Expo Notifications |
| 오류 모니터링 | Sentry |
| 테스트·품질 | Jest · jest-expo · React Native Testing Library · Biome |
| 빌드·자동화 | EAS Build · GitHub Actions · Husky · lint-staged |

## 📱 화면 구성

아래 설명에 맞는 스크린샷을 각 칸에 추가해주세요. 촬영 시 실제 개인정보가 드러나지 않는 예시 데이터를 사용합니다.

<!-- markdownlint-disable MD033 -->
| 로그인·온보딩 | 대시보드 |
| --- | --- |
| <img src="./assets/docs/tutorial.png" alt="튜토리얼" width="200" /> | <img src="./assets/docs/dashboard.png" alt="대시보드" width="200" /> |
| **처방전 스캔·결과** | **성분 분석** |
| <img src="./assets/docs/photo_after.png" alt="처방전스캔" width="200" /> | <img src="./assets/docs/persicetence.png" alt="성분분석" width="200" /> |
| **복약 캘린더·통계** | **처방전 관리** |
| <img src="./assets/docs/report_weekly.png" alt="주간통계" width="200" /> | <img src="./assets/docs/edit_pill.png" alt="처방전관리" width="200" /> |
| **가족 관리** | **주변 의료시설** |
| **[이미지 추가]** 가족 목록과 연결된 가족의 복약 현황 화면 | **[이미지 추가]** 지도에서 주변 의료시설을 검색한 화면 |
| **프로필·건강 정보** | **알림** |
| <img src="./assets/docs/user_info.png" alt="건강정보" width="200" /> | <img src="./assets/docs/message.png" alt="알림" width="200" /> |
<!-- markdownlint-enable MD033 -->

## 🏗 아키텍처

화면은 Screen과 ViewModel, 표현용 컴포넌트로 구성하고 API 접근은 query hook과 endpoint로 분리합니다.
서버 데이터의 조회·캐싱·갱신은 TanStack Query가, 세션과 전역 UI 상태는 Zustand가 담당합니다.

```mermaid
flowchart TD
    Routes["Expo Router · app/"] --> Screen["Screen · features/"]
    Screen --> UI["표현용 컴포넌트"]
    Screen --> VM["ViewModel"]
    VM --> Queries["TanStack Query · api/queries/"]
    VM --> Stores["Zustand · stores/"]
    Queries --> Keys["api/query-keys.ts"]
    Queries --> Endpoints["api/endpoints/"]
    Endpoints --> Client["HTTP 클라이언트 · api/client.ts"]
    Client --> Backend["SafeMedi API"]
```

**[전체 시스템 아키텍처 이미지 추가 예정]**
모바일 앱, API 서버, 처방전 인식·성분 분석 서비스, 데이터 저장소와 외부 연동의 관계를 보여주는 이미지를 넣어주세요.

## 📁 디렉토리 구조

```text
safemedi-frontend/
├── app/                    # Expo Router 라우트 및 레이아웃
│   ├── (auth)/             # 로그인·튜토리얼
│   ├── (tabs)/             # 대시보드·스캔·복약 관리·지도·프로필
│   └── (detail)/           # 기능별 상세 화면
├── features/               # 도메인별 Screen·ViewModel·컴포넌트·테스트
│   ├── auth/               # 카카오 로그인
│   ├── dashboard/          # 오늘의 복약·복약 이력
│   ├── family/             # 가족 초대·복약·건강 정보
│   ├── manage/             # 복약 캘린더·통계·처방전 관리
│   ├── map/                # 주변 의료시설 지도
│   ├── notification/       # 알림 목록
│   ├── profile/            # 프로필·건강 정보
│   ├── scan/               # 처방전 스캔·결과·성분 분석
│   └── tutorial/           # 온보딩
├── api/
│   ├── endpoints/          # API 요청 함수
│   ├── queries/            # TanStack Query hooks
│   ├── types/              # 요청·응답 타입
│   ├── normalize/          # 응답 데이터 정규화
│   ├── mock/               # 테스트·로컬용 mock
│   ├── client.ts           # 공통 HTTP 클라이언트
│   └── query-keys.ts       # query key 정의
├── assets/                 # 이미지·앱 아이콘
├── components/             # 공통 컴포넌트
├── constants/              # 디자인 토큰·API 설정
├── hooks/                  # 공통 hooks
├── lib/                    # 공통 라이브러리 연동
├── stores/                 # Zustand 상태 관리
├── utils/                  # 공통 유틸리티
├── plugins/                # Expo 네이티브 설정 플러그인
├── patches/                # 의존성 패치
├── tests/                  # 공통 설정·통합 관련 테스트
├── .github/workflows/      # CI·EAS 빌드 자동화
├── app.config.ts           # 환경 변수 기반 Expo 설정
├── app.json                # Expo 기본 앱 설정
├── eas.json                # 플랫폼별 빌드 프로필
└── package.json            # 의존성·실행 명령
```

## 📦 빌드

EAS CLI와 프로젝트 접근 권한, 빌드 환경 변수 및 플랫폼별 서명 설정이 필요합니다.
빌드 프로필은 `eas.json`에서 관리합니다.

| 목적 | Android | iOS |
| --- | --- | --- |
| 개발 클라이언트 | `yarn eas:android:dev` | `yarn eas:ios:dev` |
| 내부 배포 | `yarn eas:android:preview` | `yarn eas:ios:preview` |
| 스토어 배포용 빌드 | `yarn eas:android:production` | `yarn eas:ios:production` |
| 시뮬레이터 개발 빌드 | — | `yarn eas:ios:simulator` |

Android 내부 배포는 APK, 스토어 배포용 빌드는 AAB를 생성합니다.
스토어 제출·심사는 빌드 이후 별도로 진행합니다.

## 🧪 테스트 및 협업 규칙

- PR·머지 전 `yarn lint`와 `yarn test`를 실행합니다.
- 테스트는 대상 코드 옆의 `__tests__/` 또는 `*.test.ts(x)`에 작성합니다.
- 화면부터 HTTP 요청까지 검증하는 파일은 `*.integration.test.ts(x)`로 명명합니다. 나머지 Jest 파일은 단위 테스트 명령에 포함됩니다. 기존에 쿼리나 ViewModel을 모킹한 화면 테스트도 이 그룹에 속합니다.
- [대시보드 예제](features/dashboard/home/__tests__/DashboardScreen.integration.test.tsx)만 실행하려면 `yarn test:integration DashboardScreen`을 사용합니다. 같은 화면의 단위 테스트는 `yarn test:unit DashboardScreen`으로 실행합니다.

통합 테스트에서는 `tests/test-utils/integration`의 도우미를 사용합니다.

1. `createFixtures()`로 새 데이터를 만들고 필요한 사용자와 토큰을 실제 Zustand 저장소에 설정합니다.
2. `respond("GET", "/api/v1/prescriptions", { body: { prescriptions: [] }, delayMs: 30 })`처럼 화면이 요청하는 모든 경로를 등록합니다. 메서드와 쿼리 문자열까지 일치해야 합니다. 기본 상태는 200이며 오류는 `status: 400` 등으로 지정합니다. 5xx에서는 ky 자체 재시도가 발생할 수 있습니다.
3. `renderWithProviders(<DashboardScreen />)`로 렌더링하고 비동기 결과를 `findByText` 등으로 확인합니다. 렌더마다 새 QueryClient를 사용하고 Query와 Mutation의 자동 재시도를 끕니다.
4. ViewModel을 직접 검증하려면 `renderViewModel(useDashboardViewModel)`을 사용합니다. 여러 화면이 같은 캐시를 사용해야 할 때는 첫 렌더의 `client`를 두 번째 인자로 전달합니다. 낙관적 변경은 `deferredReply(reply)`의 `handler`를 응답으로 등록하고, 중간 상태를 확인한 뒤 `release()`로 응답을 전달합니다.

Jest가 통합 테스트에서만 앱의 fetch를 교체합니다. 미등록 요청은 외부로 보내지 않으며 앱에서 오류를 처리해도 테스트가 실패합니다. 각 테스트가 끝나면 화면을 언마운트하고 캐시, 세션, 저장소, 지연 응답, 요청 기록과 핸들러를 비운 뒤 실제 타이머로 복원합니다.

- 커버리지 기준은 lines, statements, functions, branches 각각 **60%**입니다.
- `@/`는 프로젝트 루트를 가리키는 경로 별칭입니다.
- 일반 화면 라우트는 Screen을 re-export하고, 화면 로직은 `features/`에 둡니다.
- 기본 개발 브랜치는 `dev`이며, 기능 작업 후 `dev`로 PR을 생성합니다.
- 통합 테스트 이후 `release` 브랜치에서 검증하고 PR을 통해 `main`에 반영합니다.

상세 개발 규칙은 [AGENTS.md](./AGENTS.md)를 참고합니다.
