# 인증 API

Base path는 `/api/users`입니다. JSON 요청에는 `Content-Type: application/json`을 사용합니다. 보호된 API는 `Authorization: Bearer <accessToken>` 헤더를 요구합니다. Access Token은 API 응답으로 전달되고, Refresh Token은 `HttpOnly`, `SameSite=Strict` 쿠키(`refresh_token`)로만 전달됩니다. 운영 환경에서는 쿠키에 `Secure`가 설정됩니다.

## 회원가입과 이메일 확인

`POST /register`

```json
{
  "userId": "harafu",
  "email": "user@example.com",
  "phone_number": "+821012345678",
  "password": "a-long-password"
}
```

성공 시 비밀번호나 토큰 없이 공개 사용자 정보를 반환합니다. 이메일은 소문자로 정규화하며 DB unique 제약으로 중복 등록 경쟁도 막습니다.

`GET /email-availability?email=user%40example.com`은 `{ "email": "user@example.com", "available": true }` 형식으로 확인 결과를 반환합니다.

## 로그인, 갱신, 로그아웃

`POST /login` 요청은 `identifier`(아이디 또는 이메일)와 `password`를 받습니다.

```json
{ "identifier": "harafu", "password": "a-long-password" }
```

이메일도 같은 필드로 보낼 수 있습니다.

```json
{ "identifier": "user@example.com", "password": "a-long-password" }
```

앞뒤 공백은 제거하며 이메일은 소문자로 정규화해 조회합니다. 아이디는 기존 기본 키로, 이메일은 기존 고유 인덱스로 조회합니다. 이전 클라이언트의 `{ "email": "user@example.com", "password": "..." }` 요청도 유지합니다. `identifier`와 `email`을 함께 보내거나 로그인 정보를 생략하면 400입니다. 잘못된 로그인 정보나 비밀번호는 동일한 401 응답을 반환합니다.

 응답 본문에는 `accessToken`, `tokenType`, `expiresIn`, `user`가 포함되고 Refresh Token은 쿠키에만 설정됩니다. 기본 Access Token 수명은 15분, Refresh Token 수명은 7일입니다.

`POST /refresh`는 Refresh 쿠키를 검증하고 토큰을 회전합니다. 이전 Refresh Token이 다시 제출되면 해당 사용자의 Refresh 세션과 Access Token 버전을 폐기하므로 다시 로그인해야 합니다. 각 계정에는 현재 Refresh 세션 하나만 유지합니다.

`POST /logout`은 Access Token 인증이 필요합니다. 현재 Refresh 세션을 지우고 사용자 인증 버전을 올려 기존 Access Token도 즉시 무효화합니다.

## 내 정보와 계정 종료

- `GET /me`: 인증한 사용자의 `userId`, 이메일, 전화번호, 생성·수정 시각을 반환합니다.
- `PATCH /me`: `{ "email": "new@example.com" }`, `{ "phone_number": "+821055512345" }` 중 하나 이상을 받아 정보를 수정합니다. 중복 값은 거부됩니다.
- `DELETE /me`: `{ "password": "current-password" }`로 재인증합니다. 기존 콘텐츠의 작성자 참조를 보존하기 위해 계정을 비활성화하고 이메일·전화번호·비밀번호를 대체값으로 치환합니다. 닉네임과 프로필 이미지도 삭제하고 공개 프로필과 감정 수신을 끕니다. 응답에는 토큰이나 비밀번호가 없습니다.

## 사용자 설정

`GET /settings`는 현재 로그인한 사용자의 설정을 반환하고, `PATCH /settings`는 전달한 항목만 저장합니다. 두 API 모두 Access Token이 필요합니다. 요청 예시는 다음과 같습니다.

```json
{
  "nickname": "바람",
  "profile_image_url": "https://example.com/avatar.jpg",
  "sender_public": true,
  "receive_enabled": true,
  "receive_level": "normal",
  "notifications_enabled": true,
  "notify_emotion_received": true,
  "notify_comments": true,
  "notify_conversations": true,
  "account_public": true
}
```

`receive_level`은 `low`, `normal`, `high` 중 하나이며 최근 30분간 각각 최대 1개, 3개, 5개의 감정을 받습니다. 서버가 온라인 사용자, 차단 관계, 수신 허용 여부와 발신 권한을 확인한 뒤 대상자를 고릅니다. `receive_enabled: false` 저장 후에는 대상자 선택에서 제외됩니다. 발신자 닉네임은 `sender_public`이 켜진 경우에만 감정 기록에 공개되며, 꺼져 있으면 계정 식별자 없이 ‘익명 사용자’로 표시됩니다.

프로필 이미지는 업로드 기능 없이 HTTPS URL만 저장합니다. 알림 항목은 사용자 선호 설정으로 저장되며, 실제 푸시/이메일 발송 연동은 별도 기능입니다.

`GET /:userId/public-profile`은 공개 계정의 닉네임과 프로필 이미지 주소만 반환합니다. 계정이 비공개이거나 탈퇴했거나 존재하지 않으면 같은 404 응답을 반환하며, 이메일·전화번호·계정 ID는 결과에 포함하지 않습니다. 이 조회는 IP별 분당 60회로 제한됩니다.

JWT 서명에는 서로 다른 `JWT_SECRET`과 `JWT_REFRESH_SECRET`을 설정해야 하며 각각 32바이트 이상이어야 합니다. 선택 설정 `JWT_ACCESS_TTL_SECONDS`, `JWT_REFRESH_TTL_SECONDS`는 양의 정수 초 단위입니다.

회원가입은 IP별 분당 5회, 로그인 10회, Refresh 30회, 이메일 확인 20회로 제한됩니다. 이 제한은 프로세스 내 메모리에 저장되므로 다중 인스턴스 배포에서는 프록시/API Gateway 수준의 공유 제한도 설정해야 합니다.

내 정보와 설정 수정은 전달된 필드만 갱신하므로 동시에 발생한 로그아웃이나 토큰 회전을 되돌리지 않습니다. 이메일과 전화번호에 `null`을 전달하면 400 응답을 반환합니다.

### 설정 검증과 적용 시점

`sender_public`은 발신자가 닉네임 공개 여부를 선택하는 값입니다. 공개 시에도 수신 이벤트에는 닉네임만 포함되며, 발신자 계정 ID·이메일·전화번호는 포함되지 않습니다. 비공개 감정은 ‘익명 사용자’로 전달하고 보관함과 토론 조회에서도 식별자를 제외합니다. 닉네임 공개 여부는 발송 시점의 값으로 기록됩니다. `account_public`은 별도로 공개 프로필 조회를 허용하는 설정입니다.

`receive_enabled`와 공개·알림 설정은 JSON boolean만 허용합니다. 문자열 `"false"`, 숫자, `null`은 400으로 거부합니다. `receive_level`은 `low`, `normal`, `high`만 허용합니다. 닉네임과 이미지 주소는 `null`로 삭제할 수 있습니다.

수신 제한은 고정 구간이 아닌 최근 30분의 DB 수신 기록으로 계산합니다. 빈도 변경이나 재접속으로 기존 수신 횟수는 초기화되지 않습니다. 발사마다 DB의 최신 수신 설정을 조회하며, 사용자 행 잠금과 트랜잭션으로 동시 발사의 한도 초과를 방지합니다. 수신 OFF 저장 완료 뒤 대상자를 선정하는 발사는 해당 사용자를 제외합니다. OFF 저장 전에 이미 발송이 확정된 감정은 취소되지 않습니다.
