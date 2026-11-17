# STEP 15 구현과 검증

기존 Vue 레이아웃, 공통 컴포넌트, TypeScript API 클라이언트, Pinia 상태 관리를 재사용했습니다. 누락된 라우트 화면을 추가하고 이전 JavaScript 인증 방식으로 작성된 화면을 현재 API 계약에 맞췄습니다. `main.ts`는 TypeScript 라우터를 명시적으로 가져와 기존 `router/index.js`가 대신 로드되는 문제를 피합니다.

## 15개 화면 및 주요 UI 영역

| 번호 | UI | 경로 / 구성 | 실제 API 및 이벤트 |
| --- | --- | --- | --- |
| 1 | 로그인 | `/login` | POST `/users/login`, Refresh 쿠키로 세션 복구 |
| 2 | 회원가입 | `/register` | POST `/users/register`, 비밀번호 확인 |
| 3 | 홈·게시판 | `/`, `/boards/anonymous`, `/boards/general` | GET `/boards`, 받은 감정 요약, 검색·페이지 이동 |
| 4 | 게시글 상세 | `/posts/:id` | GET `/boards/:id`, 댓글 CRUD, 신고·공개 작성자 차단 |
| 5 | 게시글 작성·수정 | `PostEditor` 대화상자 | POST/PATCH `/boards`, 서버의 `isMine`에 따라 수정 표시 |
| 6 | 감정 작성 | `/emotion` | 실제 `/subscriptions/me`, 발신자 공개 설정, 감정·제목·본문 작성 |
| 7 | 대상·전송 결과 | `/emotion` 우측 결과 영역 | POST `/emotions/fire`, GET `/emotions/dispatches/:id`, 등급별 인원·쿨다운·부분 성공 |
| 8 | 실시간 수신 팝업 | 모든 인증 화면의 `EmotionPopup` | Socket `receiveEmotion`, 중복 eventId 제거, 알림 설정 반영 |
| 9 | 받은 감정 | `/emotion-list` 받은 마음 탭 | GET `/emotions/received`, 읽음·따로 보관·내 목록에서 삭제 |
| 10 | 보낸 감정 | `/emotion-list?direction=sent` | GET `/emotions/sent`, 따로 보관·내 목록에서 삭제 |
| 11 | 상세·토론 | `/emotions/:id` | 상세·읽음·댓글·답글·공감/위로/응원, 수신자 권한은 서버에서 검증 |
| 12 | 1:1 신청·수락 | 토론 댓글, `/chats`, `/chats/:id` | 대화 신청, 대상자 수락/거절, 신청자 취소, Socket 상태 변경 |
| 13 | 실시간 채팅 | `/chats/:id` | 실제 HTTP 전송 + Socket 메시지/읽음 수신, 재접속 시 재조회, 이전 메시지, 종료 후 기록 조회 |
| 14 | 마이페이지·온도 | `/me` | 계정 정보 수정, 구독 정보, 비공개 온도 조회·저장 |
| 15 | 설정·차단·신고 | `/settings`, 공통 신고 대화상자 | 수신 빈도·알림·공개 설정, 차단/해제, 내 신고 처리 상태, 탈퇴 |

크림·세이지·피치 색상을 사용하고 모바일 하단 메뉴와 데스크톱 사이드바를 제공합니다. 실시간 팝업에는 등장·편지 애니메이션이 있으며, `prefers-reduced-motion`을 따릅니다. 공통 상태 패널, 페이지 이동, 신고·확인 대화상자, 게시글 편집기, 댓글 UI를 재사용합니다.

## 연결과 인증

- API 응답 타입은 `src/api/types.ts`, 실제 호출은 `src/api/index.ts`에 모았습니다. HTTP는 기존 `fetch` 클라이언트를 사용합니다.
- Access Token은 메모리에 유지하고, HttpOnly Refresh 쿠키로 새로고침 시 복구합니다. 이전 프론트엔드의 `localStorage.accessToken`은 제거합니다.
- 만료된 인증 요청은 하나의 Refresh 요청을 공유합니다. 갱신 도중 새 로그인 상태가 생기면 오래된 응답이 덮어쓰지 않게 합니다.
- Socket은 로그인 상태에 맞춰 연결·해제하며 하트비트, 자동 재접속, 인증 갱신, 이벤트 중복 제거를 처리합니다. 재연결 시 보관함·대화를 다시 불러옵니다.
- 감정과 메시지 전송 실패 후 재시도에는 같은 requestId를 사용합니다. 발사 대기 편지는 화면을 나갔다 돌아와도 같은 탭의 메모리에서 유지하며 로그아웃 시 지웁니다. 탭을 닫거나 새로고침한 뒤의 미완료 발사 본문 복구는 지원하지 않습니다.
- API의 로딩·오류·빈 데이터 상태와 재시도 버튼을 공통 처리합니다. 작성자·수신자·대화 참가자 권한 판정은 백엔드가 최종 검증합니다.

## 추가·수정한 백엔드

감정 온도 API가 없어 `GET/PATCH /api/users/temperature`를 추가했습니다. `{ value: 0..100 정수 }`를 현재 로그인 계정에만 저장하며 타인 ID 입력, null, 문자열, 범위 밖 값은 거부합니다. 온도는 본인이 느끼는 감정의 강도를 기록하는 값이며 자동 진단·평가 점수가 아닙니다. 공개 프로필 응답에 포함되지 않습니다.

`1800000000000-AddEmotionTemperature.ts`는 `users`에 nullable tinyint 컬럼 하나를 추가합니다. 데이터 삭제·초기화는 하지 않습니다. 테스트에서는 임시 DB에만 적용했고 기존 DB에는 적용하지 않았습니다.

실제 Node로 빌드된 백엔드를 실행하자 엔티티 순환 참조가 데코레이터 metadata에서 평가되어 `Cannot access 'Conversation' before initialization`이 발생했습니다. 객체 관계 타입을 TypeORM `Relation<T>`로 바꾸어 실제 서버·마이그레이션 실행을 고쳤습니다.

## 실행 결과

2026-11-17 환경: Node 26, MySQL 8, Playwright Chromium, 1280px 데스크톱과 390px 모바일 뷰포트.

| 명령 | 결과 |
| --- | --- |
| 프론트 `npm run build` | 통과 · TypeScript 검사 및 Vite production bundle |
| 프론트 `npm run lint` | 통과 |
| 프론트 `npm test` | 9개 통과 · 인증 갱신/오류/새 로그인 경쟁, 발사 멱등 재시도/초기화 |
| 프론트 `npm run test:e2e` | 5개 시나리오 모두 통과 · 실제 API/MySQL/Socket 연결 |
| 백엔드 `npm run build` | 통과 · 브라우저 준비 단계에서 실제 빌드·실행 |
| 백엔드 `npm run lint` | 통과 |
| 백엔드 `npx tsc --noEmit` | 통과 |
| 백엔드 `npm test` | 64개 통과 |
| 백엔드 `npm run test:e2e` | 40개 통과 · 기존 39개 + 비공개 온도/입력/권한 검증 |

브라우저 시나리오는 API를 모의 응답으로 바꾸지 않습니다. 실제 두 계정·두 브라우저 컨텍스트가 감정과 대화를 주고받습니다.

1. 회원가입 → 로그인 → 새로고침 인증 복구 → 로그아웃 → 보호 경로 차단.
2. 익명/일반 게시판 각각 생성 → 수정 → 댓글 → 삭제.
3. 감정 발사 → 상대 팝업 → 토론 댓글 → 대화 신청 → 수락 → 양방향 실시간 채팅 → 재접속 기록 복구 → 대화 종료 후 읽기 → 양쪽 보관함.
4. 모바일 닉네임·발신 공개 설정 → 온도 저장·새로고침 유지 → 주요 경로와 가로 넘침 확인.
5. 빈 목록 → 신고 → 공개 작성자 차단 → 내 신고/차단 목록 → 차단 해제 → 존재하지 않는 감정 오류 화면.

첫 실행에서 드러난 테스트 환경 문제도 수정했습니다. Node의 localStorage 노출 차이는 API/Pinia 테스트를 Node 환경의 명시적 Storage 대체로 검증하도록 해결했습니다. 회원가입 속도 제한에 걸린 안전 기능 시나리오는 전용 DB 준비 단계에 계정 두 개를 만들고, 준비용 API 로그인 쿠키는 화면 로그인 전에 제거합니다. 서비스의 요청 제한은 완화하지 않았습니다. Vue 화면 전환 경고는 전환 대상에 실제 DOM 루트를 주어 없앴습니다. 기존 Vue CLI 의존성과 Vite 설정 사이 설치 충돌은 잠금 파일을 현재 manifest 기준으로 다시 생성해 해결했습니다.

브라우저 새로고침·연결 정리 중 개발 프록시에서 `ECONNRESET` 로그가 발생했지만 모든 시나리오의 메시지 전달·재조회 검증은 통과했습니다. 백엔드 장애 복구 테스트의 의도된 500 로그도 정상 시나리오입니다.

## 스크린샷

브라우저 테스트가 생성한 실제 화면입니다. 계정과 게시물은 테스트 전용 데이터입니다.

- [모바일 홈](screenshots/home-mobile.png)
- [익명 게시글 상세](screenshots/board-anonymous-desktop.png)
- [일반 게시글 상세](screenshots/board-general-desktop.png)
- [감정 수신 팝업](screenshots/emotion-popup-desktop.png)
- [실시간 채팅](screenshots/chat-desktop.png)
- [모바일 마이페이지](screenshots/my-page-mobile.png)

## 검증 범위와 남은 사항

- 결제 API는 개발용 시뮬레이션만 있어 구독 화면은 실제 구독 정보와 등급 정책을 보여줍니다. 실제 결제 버튼을 노출하지 않습니다.
- 프로필 이미지는 기존 API가 지원하는 HTTPS URL 입력을 사용합니다. 파일 업로드는 추가하지 않았습니다.
- 댓글 알림 선호는 서버 설정으로 저장하지만 백엔드에 댓글 실시간 알림 이벤트가 없어 댓글 푸시 알림은 제공하지 않습니다.
- 대화 거절·재신청 제한·타인 접근은 백엔드 통합 테스트로 검증합니다. 브라우저 자동 테스트는 수락 흐름을 중심으로 검사합니다.
- Chromium에서 검사했으며 Safari/Firefox, 실제 휴대전화, 다중 서버 Redis 및 대규모 부하는 별도 확인이 필요합니다.
- 원격 배포는 수행하지 않았습니다.
