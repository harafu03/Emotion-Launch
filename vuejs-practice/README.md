# 하라후 · Vue 3 프론트엔드

Vue 3 + TypeScript + Vue Router + Pinia + Vite + Tailwind CSS로 구성한 감정발사 클라이언트입니다. 실제 NestJS HTTP API와 Socket.IO에 연결하며, 화면용 Mock 데이터는 사용하지 않습니다.

```bash
npm ci
npm run serve
```

기본 주소는 `http://localhost:8080`입니다. 백엔드는 별도 터미널에서 실행합니다.

```bash
cd ../backend/nestjs-practice
npm run start:dev
```

기존 DB를 초기화하지 마세요. 백엔드 환경 설정과 검토된 마이그레이션이 준비되어 있어야 합니다. 이번 작업에는 `1800000000000-AddEmotionTemperature` 마이그레이션이 추가되었습니다. 기존 DB에는 적용하지 않았으며, 실제 환경에서 적용하기 전에 변경 내용을 검토하세요.

개발 프록시는 `/api`와 `/socket.io`를 기본 `http://127.0.0.1:3000`으로 전달합니다. 다른 주소는 `.env.local`의 `API_PROXY_TARGET`으로 지정하세요. 브라우저용 `VITE_` 변수에 DB 비밀번호나 JWT 비밀키를 넣지 마세요. 배포 시에도 API/Socket을 같은 origin으로 프록시하고 SPA 경로를 `index.html`로 연결해야 합니다.

```bash
npm run lint
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

브라우저 테스트는 **별도의 MySQL 프로세스와 임시 DB**를 자동 생성하고 실제 백엔드를 빌드·실행합니다. MySQL 8의 `mysqld`, 백엔드 의존성, Chromium 실행에 필요한 OS 라이브러리가 필요합니다. 테스트가 끝나면 테스트 서버와 임시 DB만 정리합니다. 기존 DB나 실행 중인 개발 서버는 사용하지 않습니다. 테스트용 프론트 포트 `4175`가 비어 있어야 합니다.

화면 구성, 검증 결과와 스크린샷은 [STEP 15 구현 기록](docs/step15.md)을 참고하세요.

운영 전 점검 결과와 남은 제약은 [STEP 16 최종 점검](../backend/nestjs-practice/docs/step16-final-review.md)을 확인하세요.
