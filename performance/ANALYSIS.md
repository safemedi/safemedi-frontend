# Phase 2 · 병목 후보와 검증 순서

앱 코드 a6be41b에 최적화를 적용하기 전의 기록이다. 저장소 루트에서 `yarn perf:diagnose`로 [쿼리 실험](dashboard-refetch.probe.tsx)과 [목록 실험](list-card-renders.probe.tsx)을 재현한다. 전자는 실제 TanStack Query 및 앱 훅에 모의 엔드포인트를 연결했고, 후자는 화면의 카드 컴포넌트를 호출 카운터로 대체했다. 횟수는 해당 입력에서 관찰한 값이다. 실제 기기 지연이나 절감 가능한 시간은 아직 알 수 없다.

## 1. 대시보드 재진입과 데이터 최신성

[화면 포커스](../features/dashboard/home/DashboardScreen.tsx#L28)마다 [오늘 일정과 처방 목록](../features/dashboard/home/useDashboardViewModel.ts#L248)을 병렬 재조회한다. 두 쿼리의 staleTime은 60초다. 캐시를 채우고 ViewModel만 마운트하면 호출은 각각 0회였다. 이어서 포커스에서 사용하는 refetch를 순차적으로 10번 완료하자 각각 10회, 총 20회였다. 실제 화면 이동 10회나 동시 요청 중복을 측정한 값은 아니다.

가장 먼저 실제 짧은 탭 왕복의 요청 수와 응답 내용 변경 빈도를 확인한다. 최신성이 필요한 복약 변경, 외부 수정, 날짜 경계에서의 재조회는 유지해야 한다. 변경 전후에 동일한 탭 이동으로 요청 수, 화면 반영 지연, 오래된 상태 노출 여부를 함께 비교한다.

### 복약 처리와 캐시 대조 실험

[복약 완료](../api/queries/dashboard.ts#L56)는 이미 낙관적 갱신과 실패 복구를 사용한다. [쓰기 종료 후 무효화](../api/queries/invalidateTodaySchedules.ts)는 오늘 일정과 medications 하위 키를 대상으로 한다.

| 모의 입력 | 본인+가족 일정 누적 | 일별 기록 누적 | 월 통계 누적 |
| --- | ---: | ---: | ---: |
| 본인과 가족 1, 5월 1일 | 2 | 1 | 1 |
| 가족 2, 5월 2일 | 3 | 2 | 1 |
| 가족 1, 5월 1일 복귀 | 3 | 2 | 1 |
| 복약 쓰기 성공 후 | 4 | 3 | 2 |

두 가족과 날짜를 함께 바꿨다. 같은 키로 복귀할 때 캐시는 재사용됐다. 빈 일정에서 모의 쓰기 1회 후 활성 읽기 3회가 추가됐다. 실제 일정을 완료한 UI 지연이나 비활성 탭의 요청 수는 이 실험으로 판단할 수 없다. 통계와 기록의 일관성이 필요하므로 일괄 무효화 제거는 보류한다.

## 2. 복약 관리 입력 시 갱신 범위

[ScrollView](../features/manage/components/MedicationReportTabContent.tsx#L17) 안에서 [전체 그룹에 제목 초안과 콜백을 전달](../features/manage/medication-management/MedicationManagementTab.tsx#L49)한다. 처방전 50개 중 첫 제목의 초안만 한 글자 변경하고 부모를 다시 렌더링했다. 모의 카드 호출은 최초 50회, 갱신 50회였다. 우선 실제 카드로 입력 지연과 커밋 비용을 확인한다. 편집 대상에만 초안을 전달하는 실험과 가상화 실험을 각각 분리한다. 스크롤 위치, 편집 중 내용 보존 및 저장 실패 복구가 검증 조건이다.

## 3. 처방전 스캔 결과 폼 초기화

약 1건의 합성 초안으로 마운트 30회 모두 3커밋이 관측됐다. 테스트 렌더러 중앙값 7.39ms, p95 23.76ms다. [폼 초기화](../features/scan/prescription-scan-result/usePrescriptionScanResultViewModel.ts#L150)에서 defaultValues와 effect의 reset에 같은 초기값을 사용한다. 추가 커밋의 원인은 아직 분리되지 않았다. React Hook Form 자체 구독과 reset을 나눠 검증하고 초안 교체·재스캔·수동 입력이 유지되는지 확인한다.

## 4. 알림 목록

[FlatList](../features/notification/list/NotificationsScreen.tsx#L31)에 복사한 배열과 새 renderItem을 전달한다. 동일한 20건에서 헤더의 미확인 수만 바꾸자 최초 10개, 갱신 10개의 모의 카드가 호출됐다. 전체 20개가 호출되지는 않았다. 이후 실제 읽음 처리에서 변경되지 않은 카드의 비용과 배지 일관성을 확인한다. 초기 실험과 정식 측정에서 2건 마운트 중앙값이 각각 6.06ms와 4.17ms로 달라 단일 실행의 시간 차이를 개선 효과로 해석하지 않는다.

## 5. 앱 시작과 자산

Expo export의 metadata.json에서 확장자 ttf인 19개 파일은 4,076,840바이트로 전체 assets의 93.3%다. 가장 큰 폰트는 1,307,660바이트다. [튜토리얼](../features/tutorial/TutorialScreen.tsx) 등에서 아이콘 패키지 루트 import를 사용한다. 직접 경로 import 전후에 포함 글꼴 목록과 번들 크기, 아이콘 누락을 비교한다. 전체 파일이 제거 가능하다는 근거는 없다. [인증 분기](../hooks/useAuthRouteState.ts#L56)에서 세션 복원과 프로필 상태도 확인하므로 앱 시작은 실기기에서 구간별로 계측한다.

## 검증 기록

일반 Jest 147개 스위트 771개 테스트, 별도 진단 4개, 화면 계측 9개 통과. TypeScript 전체 검사 오류 13건은 변경 전 dev 파일만 따로 추출해 같은 환경에서 대조했으며 오류 출력이 동일했다. Phase 3에서는 한 번에 한 가설을 변경하고 동일 기기와 입력으로 비교한다. 현재 단계에서 앱 코드 변경과 운영 데이터 접근은 없었다.
