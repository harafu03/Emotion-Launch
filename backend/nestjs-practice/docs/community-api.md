# 커뮤니티 REST API와 실시간 기능

모든 경로는 `/api` 아래에 있습니다. 아래 API는 `Authorization: Bearer <accessToken>`이 필요합니다. 사용자 ID와 등급을 요청 본문으로 지정할 수 없습니다. 목록은 기본 `page=1&limit=20`, 최대 `limit=100`을 사용하며 `{items,total,page,limit,totalPages}`를 반환합니다. 요청 본문은 JSON입니다. 잘못된 입력 400, 인증 실패 401, 권한 위반 403, 보이지 않는 리소스 404, 상태 충돌 409, 요청·쿨다운 제한 429를 반환합니다.

## 게시판

- `POST /boards`: `{ "type": "anonymous", "title": "제목", "content": "본문" }`. `type`은 `anonymous` 또는 `general`이며 기본값은 익명입니다.
- `GET /boards?type=anonymous&search=검색어&page=1&limit=20`
- `GET /boards/:id`
- `PATCH /boards/:id`: `title`, `content` 중 하나 이상. 작성자만 수정할 수 있으며 게시판 종류·작성자는 바꿀 수 없습니다.
- `DELETE /boards/:id`: 작성자만 삭제합니다. 게시글 삭제 시 해당 게시글 댓글도 삭제됩니다.
- `GET/POST /boards/:id/comments`: 댓글 목록/작성. 작성 본문 `{ "content": "댓글" }`.
- `PATCH/DELETE /boards/:id/comments/:commentId`: 댓글 작성자만 수정/삭제합니다.
- `POST /boards/:id/reports`: `{ "reason": "spam", "description": "사유" }`.

익명 게시글과 그 댓글에는 계정 ID가 없으며 본인 여부는 `isMine`으로만 표시합니다. 일반 게시글은 작성자 계정 ID를 표시합니다. 양방향 차단 관계의 게시글·댓글은 목록에서 제외하고 직접 접근과 댓글 작성을 차단합니다. 검색은 바인딩한 SQL 파라미터를 사용하고 `%`, `_`, `!`를 이스케이프해 문자 그대로 검색합니다. 제목 최대 200자, 본문·댓글 최대 10,000자입니다.

## 등급과 개발용 결제

| 서버 등급 | 최대 발사 인원 | 성공 후 쿨다운 |
| --- | ---: | ---: |
| FREE | 10 | 15분 |
| PREMIUM | 25 | 5분 |
| PREMIUM_PLUS | 50 | 2분 |

- `GET /subscriptions/me`: 현재 유효 등급, 구독 상태·시작·종료 시각, 발사 한도를 반환합니다.
- `GET /subscriptions/payments`: 본인 결제 이력. 개발용 기록은 `simulated`, 금액 `0`, 공급자 `development`입니다.
- `POST /subscriptions/dev/change`: `{ "plan": "PREMIUM", "days": 30 }`. 본인의 개발용 구독만 변경합니다. `ENABLE_DEV_SUBSCRIPTIONS=true`이고 `NODE_ENV`가 `production`이 아닐 때만 가능합니다. 기본 설정은 비활성화입니다.

유효한 등급은 DB의 활성 상태와 `start <= now < end` 조건으로 판단합니다. 만료 직후부터 FREE 한도를 적용하고, 조회 및 1분 주기 작업에서 저장 상태를 `expired`로 갱신합니다. 결제사 API, 실제 금전 거래, 클라이언트 등급 신뢰는 구현하지 않습니다. 구독을 바꿔도 이미 발생한 발사 쿨다운은 사라지지 않습니다. 운영에서는 개발용 변경을 사용할 수 없고 실제 결제 연동도 없습니다.

## 실시간 접속

Socket.IO 기본 namespace와 `/socket.io/` 경로를 사용합니다. `auth: { token: accessToken }`으로 연결합니다. 핸드셰이크에서 JWT를 검증하며, 연결 후 이벤트와 주기 검사에서 DB의 계정 활성 상태·인증 버전도 확인합니다.

- 서버 `presenceState`: `{online:true,heartbeatIntervalMs:20000,timeoutMs:60000}`.
- 클라이언트 `heartbeat`: 약 20초마다 전송합니다. ACK `{ok:true,data:{online:true,serverTime}}`.
- 클라이언트 `getOnlineCount`: 인증된 고유 사용자 수를 조회합니다. 서버 `onlineCount`도 연결/해제 시 갱신합니다. 공개 이벤트에는 사용자 ID나 접속자 목록이 없습니다.
- 60초간 앱 하트비트가 없으면 오프라인 처리하며 10초 주기로 정리합니다. Socket.IO transport ping도 25초/20초 설정으로 사용합니다.
- 사용자별 여러 소켓을 유지합니다. 기기·탭은 각 소켓 ID로 구분하며 마지막 유효 연결이 사라질 때 사용자가 오프라인이 됩니다. 여러 기기가 있어도 발사 대상은 사용자당 한 번만 선정합니다.
- `PresenceStore` 추상 계약과 `MemoryPresenceStore`를 분리했습니다. 현재는 단일 프로세스 서버용입니다. 다중 서버 전환에는 Redis 저장소 구현뿐 아니라 Socket.IO Redis adapter와 노드별 전달·하트비트 TTL 처리가 필요합니다. 현재 코드를 Redis 환경에서 그대로 실행하면 전역 접속 상태를 보장하지 않습니다.

## 감정 발사

`POST /emotions/fire` 또는 Socket.IO `fireEmotion`에 다음 본문을 보냅니다.

```json
{
  "requestId": "c1682df2-860b-4a27-a367-620570d7d931",
  "recipientCount": 10,
  "title": "오늘의 마음",
  "content": "누군가에게 나누고 싶어요."
}
```

UUID v4인 `requestId`는 발신자별로 고유합니다. 응답을 잃었으면 **같은 ID와 같은 내용으로** 재요청합니다. 이미 처리한 발사는 같은 결과를 반환하며, 같은 ID의 내용을 바꾸면 409입니다. 새로운 ID를 매번 생성해 재시도하지 마세요.

```json
{
  "dispatchId": 1,
  "emotionId": 1,
  "status": "completed",
  "requestedCount": 10,
  "deliveredCount": 3,
  "failedCount": 7,
  "pendingCount": 0,
  "failureReasons": ["INSUFFICIENT_ELIGIBLE_RECIPIENTS"],
  "nextAvailableAt": "2026-11-15T12:15:00.000Z"
}
```

`GET /emotions/dispatches/:id`는 발신자만 조회합니다. 진행 중 요청은 `processing`, 잔여 대상은 `pendingCount`로 표시합니다. 대상 부족은 가능한 사용자에게만 보내며, 아무도 받지 못하면 쿨다운이 없습니다. 등급·계정·수신 설정·최근 30분 수신 기록·양방향 차단·접속 상태는 서버에서 검사합니다. 수신 한도는 low 1, normal 3, high 5입니다. 발신자 본인은 제외됩니다.

DB 사용자 행을 ID 순서로 잠가 발사·차단 변경을 직렬화하고, 발사 준비와 수신 빈도 예약을 트랜잭션에서 저장합니다. 발신자별 처리 중 발사가 있으면 다른 새 요청은 409이며, 성공 쿨다운 중에는 429와 `nextAvailableAt`을 반환합니다. 유료 등급도 수신자 설정을 우회하지 못합니다. 선택 후 전달 직전에 OFF·차단·접속·수신 빈도를 다시 확인합니다. 발사 시 현재 접속 사용자 행을 잠그는 방식은 단일 Codespace의 정확성을 우선한 설계로, 대규모 환경에서는 잠금 범위를 줄이는 추가 설계가 필요합니다.

실제 전달된 사용자의 기기에만 `receiveEmotion` 이벤트를 보냅니다. 여러 기기에도 전달 인원은 한 명으로 계산합니다. 이벤트에는 `emotionId`, 보관함 수신 레코드 ID, 안정적인 `eventId`, 제목·본문·닉네임·시각만 포함합니다. 발신자 계정 ID·이메일·전화번호는 포함하지 않습니다. 발신자 비공개일 때는 ‘익명 사용자’입니다. 공개 여부와 닉네임은 발송 당시 값으로 기록합니다.

**전달 의미와 복구:** 전달 수는 유효한 Socket에 서버가 이벤트를 보낸 사용자 수입니다. 사용자의 읽음 또는 네트워크 수신 ACK를 보장하는 수가 아닙니다. DB 트랜잭션과 소켓 네트워크는 원자적이지 않습니다. 서버 중단·DB 커밋 실패 직전의 전송은 복구 시 재전달될 수 있습니다. DB의 감정·대상은 고유 키로 중복 생성하지 않고, 클라이언트는 `eventId`로 중복 표시를 제거해야 합니다. 브라우저 예제에도 중복 제거가 있습니다. 정확히 한 번의 네트워크 전달을 보장한다고 가정하면 안 됩니다. `processing` 로그는 10초 주기 또는 동일 요청 재시도로 복구하며, 실패 대상은 실패 상태로 남깁니다.

## 감정 보관함

- `GET /emotions/sent`, `GET /emotions/received`: 본인 보관함만 조회합니다. `folder=all|active|archived`와 페이지네이션을 지원합니다.
- `GET /emotions/:id`: 발신자 또는 실제 `sent/read` 수신자만 조회합니다. 발신자는 익명 수신 레코드별 전달·실패·읽음 시각을 확인할 수 있습니다. 다른 수신자의 계정 ID는 제공하지 않습니다. 수신자에게 다른 수신자 목록은 제공하지 않습니다.
- `POST /emotions/:id/read`: 본인의 수신 레코드만 읽음 처리합니다.
- `PATCH /emotions/sent/:id/archive`, `PATCH /emotions/received/:id/archive`: `{ "archived": true }`.
- `DELETE /emotions/sent/:id`, `DELETE /emotions/received/:id`: 해당 사용자의 보관함에서만 숨깁니다. 원문·다른 수신자 기록·토론·대화는 유지합니다. 이후 토론 참여 권한도 유지합니다. 보관함 삭제와 원문 영구 삭제는 다릅니다.

기존 `/emotion-history` 경로는 호환용 1:1 수신 기록입니다. 목록은 `page/limit`로 제한하며 삭제는 숨김 처리합니다. 새 다중 수신 감정의 공통 토론·보관함은 `/emotions` 경로를 사용합니다. 기존 감정·토론 데이터를 삭제하거나 임의로 공통 토론에 합치지 않습니다.

## 감정 토론

- `GET /emotions/:id/discussion` 또는 `GET /emotions/:id/comments`: 권한 검사 후 댓글 목록과 페이지네이션을 반환합니다.
- `POST /emotions/:id/comments`: `{ "content": "댓글", "parentId": 123 }`. `parentId`는 같은 감정 댓글에 답글을 달 때만 지정합니다.
- `PATCH/DELETE /emotions/:id/comments/:commentId`: 댓글 작성자만 가능합니다. 감정 작성자도 다른 사람의 댓글을 수정할 수 없습니다. 삭제는 본문 제거와 tombstone 처리로 답글의 부모 참조를 보존합니다.
- `GET/POST/DELETE /emotions/:id/reactions`: POST `{ "reactionType": "comfort" }`. `empathy`, `comfort`, `support` 중 하나이며 사용자당 하나입니다. 조회는 집계와 본인 반응만 반환합니다.

감정 작성자와 실제로 전달 성공한 수신자만 읽고 쓸 수 있습니다. 예정/실패 수신자는 참여자가 아닙니다. 댓글 응답은 계정 ID 없이 `isMine`과 익명 표시를 사용합니다. 차단된 댓글은 목록에서 제외하고, 차단된 감정 작성자와 토론 상호작용은 차단합니다. 신고는 아래 안전 API를 사용합니다.

## 1대1 대화

- `POST /conversations/emotion/:emotionId`: `{ "commentId": 123 }`. 감정 작성자만 해당 감정에 댓글을 쓴 실제 수신자에게 신청할 수 있습니다.
- `GET /conversations`, `GET /conversations/:id`: 본인 신청·대화만 조회합니다.
- `PATCH /conversations/:id`: `{ "action": "accept" }`, `reject`, `cancel`, `close`.
- `GET/POST /conversations/:id/messages`: 목록/메시지. POST `{ "requestId": "UUID-v4", "content": "안녕하세요" }`. 메시지 중복 요청도 같은 ID로 재시도하며 내용 변경은 409입니다.
- `POST /conversations/:id/read`: 상대방 메시지를 읽음 처리합니다.

상태는 `pending → accepted/rejected/canceled`, `accepted → closed`입니다. 수락·거절은 대상 댓글 작성자만, 취소는 신청자만 가능합니다. 종료는 수락된 대화의 양쪽 참여자 모두 가능합니다. 거절 후 24시간이 지나면 같은 쌍의 신청을 다시 열 수 있습니다. 중복·취소·종료된 신청은 재생성하지 않습니다. `accepted` 상태에서만 메시지를 전송합니다. 종료 후에도 참여자는 기존 메시지를 조회할 수 있습니다. 차단 관계에서는 메시지·신청·대화 조회를 막습니다. 목록에는 접근자 본인의 신청 상태를 남겨 차단 후 상태를 확인할 수 있게 합니다.

Socket.IO 이벤트도 같은 서비스의 권한 검사를 사용합니다.

| 클라이언트 이벤트 | 요청 본문 |
| --- | --- |
| `conversationRequest` | `{emotionId,commentId}` |
| `conversationRespond` | `{conversationId,response:{action}}` |
| `conversationMessage` | `{conversationId,message:{requestId,content}}` |
| `conversationRead` | `{conversationId}` |

서버 이벤트는 `conversationRequest`, `conversationUpdated`, `conversationMessage`, `conversationRead`이며 해당 참여자 소켓에만 보냅니다. 이벤트 ACK는 `{ok:true,data}` 또는 `{ok:false,status,message}`입니다. 실시간 알림을 놓쳐도 DB의 대화 목록·메시지 목록에서 다시 조회할 수 있습니다. 계정 식별자는 상대방에게 제공하지 않습니다.

## 안전 API와 관리자 API

- `POST/DELETE /safety/blocks/:userId`, `GET /safety/blocks`: 본인 차단 설정과 목록.
- `POST /safety/reports`: `{ "targetType": "emotion", "targetId": "123", "reason": "harassment", "description": "사유" }`.
- 대상 종류: `user`, `post`, `emotion`, `comment`(감정 댓글), `board_comment`, `conversation`.
- `GET /safety/reports`: 본인 신고 상태만 조회합니다. 피신고자 ID는 응답에서 제외합니다.
- `GET /admin/reports`, `PATCH /admin/reports/:id`: 일반 경로와 분리한 관리자 API. PATCH `{ "status": "resolved", "resolutionReason": "검토 결과" }`.

신고 상태는 `pending`, `reviewing`, `resolved`, `rejected`이며 처리 사유와 관리자 ID를 저장합니다. 감정·댓글·대화 신고는 실제 참여 권한을 검사합니다. 차단 후에도 기존 참여자는 해당 감정 신고를 제출할 수 있습니다. 신고만으로 타인의 글을 자동 삭제하거나 계정을 정지시키지 않습니다. 관리자 권한은 JWT 요청값이 아닌 DB의 `users.role=admin`으로 검사합니다. 관리자 승격용 공개 API는 없으며 운영 권한 부여는 별도로 검토해야 합니다.

인증된 쓰기는 사용자별 분당 60회, Socket 이벤트는 사용자별 분당 120회로 제한합니다. 로그인·회원가입 등의 별도 제한도 유지합니다. 모든 콘텐츠는 JSON의 텍스트로 제공하며 클라이언트는 Vue 텍스트 바인딩을 사용해야 합니다. HTML 실행/`v-html`을 허용하지 않습니다. 이미지 주소는 HTTPS만 허용합니다. API는 `nosniff` 헤더를 설정합니다. 페이지와 본문 크기는 DTO로 제한합니다. 비밀번호·Refresh Token·JWT 비밀키는 사용자/관리자 데이터 응답에 포함하지 않습니다.

## DB 변경

`1790000000000-AddCommunityFeatures.ts`는 컬럼·테이블·인덱스를 추가합니다. 기존 콘텐츠를 삭제하지 않습니다. 기존 대화는 수락 동의를 다시 받도록 pending을 기본으로 사용합니다. 파괴적인 자동 down은 제공하지 않습니다. 이번 작업에서는 운영/기존 DB에 마이그레이션을 적용하지 않았습니다. 테스트는 별도 새 DB에 실제 마이그레이션을 적용합니다. 운영 적용 전 기존 마이그레이션과 이 파일을 검토하고 백업·적용 계획을 수립해야 합니다. `synchronize`는 false입니다.
