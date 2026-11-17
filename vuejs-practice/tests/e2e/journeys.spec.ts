import { expect, test, type Page } from "@playwright/test";
import { safetyAccounts } from "../fixtures";
const password = "secure-password";
let serial = 0;
async function capture(page: Page, path: string) {
  await page.evaluate(() => {
    (document.activeElement as HTMLElement)?.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path, fullPage: true, animations: "disabled" });
}
function account() {
  const key = `${Date.now()}${++serial}`;
  return {
    userId: `ui_${key}`,
    email: `ui_${key}@example.com`,
    phone_number: `010${key.slice(-8)}`,
    password,
  };
}
async function register(page: Page) {
  const user = account();
  const response = await page.request.post("/api/users/register", {
    data: user,
  });
  expect(response.status()).toBe(201);
  return user;
}
async function login(
  page: Page,
  user: ReturnType<typeof account>,
  byId = false,
) {
  await page.goto("/login");
  await page.getByLabel("아이디 또는 이메일", { exact: true }).waitFor({ state: "visible" });
  if (byId) await capture(page, "artifacts/login-id-or-email.png");
  await page
    .getByLabel("아이디 또는 이메일", { exact: true })
    .fill(byId ? user.userId : user.email);
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("heading", { name: /오늘은 어떤 하루/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: /명과 함께/ }),
  ).toBeVisible();
}

test("회원가입, 로그인, 새로고침 인증 복구와 보호 경로", async ({ page }) => {
  const user = account();
  await page.goto("/register");
  await page.getByLabel("아이디", { exact: true }).fill(user.userId);
  await page.getByLabel("이메일", { exact: true }).fill(user.email);
  await page.getByLabel("전화번호", { exact: true }).fill(user.phone_number);
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
  await page.getByLabel("비밀번호 확인", { exact: true }).fill(password);
  await page.getByRole("button", { name: "함께 시작하기" }).click();
  await expect(page).toHaveURL("/login");
  await login(page, user, true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: /오늘은 어떤 하루/ }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("accessToken")),
  ).toBeNull();
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "로그아웃", exact: true })
    .click();
  await expect(page).toHaveURL("/login");
  await page.goto("/me");
  await expect(page).toHaveURL(/\/login\?redirect=/);
});

test("익명과 일반 게시판 작성·수정·댓글·삭제", async ({ page }) => {
  await login(page, await register(page));
  for (const type of ["anonymous", "general"]) {
    await page.goto(`/boards/${type}`);
    await page.getByRole("button", { name: "이야기 쓰기" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("제목", { exact: true }).fill(`테스트 ${type}`);
    await dialog.getByLabel("내용", { exact: true }).fill("테스트 본문");
    await dialog.getByRole("button", { name: "이야기 저장" }).click();
    await expect(
      page.getByRole("heading", { name: `테스트 ${type}`, exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "수정", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByLabel("제목", { exact: true })
      .fill(`수정 ${type}`);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "이야기 저장" })
      .click();
    await expect(
      page.getByRole("heading", { name: `수정 ${type}`, exact: true }),
    ).toBeVisible();
    await page.getByLabel("다정한 한마디").fill("따뜻한 댓글");
    await page.getByRole("button", { name: "댓글 남기기" }).click();
    await expect(page.getByText("따뜻한 댓글", { exact: true })).toBeVisible();
    await capture(page, `artifacts/board-${type}-desktop.png`);
    await page
      .getByRole("button", { name: "삭제", exact: true })
      .first()
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "삭제", exact: true })
      .click();
    await expect(page).toHaveURL(`/boards/${type}`);
  }
});

test("실제 Socket 수신, 보관함, 토론, 대화 신청과 실시간 채팅", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const a = await browser.newContext();
  const b = await browser.newContext();
  const sender = await a.newPage();
  const receiver = await b.newPage();
  try {
    await login(sender, await register(sender));
    await login(receiver, await register(receiver));
    await sender.goto("/emotion");
    await sender.getByLabel("편지 제목").fill("오늘의 진짜 마음");
    await sender
      .getByLabel("나누고 싶은 이야기")
      .fill("함께 이야기하고 싶어요.");
    await sender.getByRole("button", { name: "마음 발사하기" }).click();
    await expect(
      sender.getByRole("heading", { name: "마음이 닿았어요", exact: true }),
    ).toBeVisible();
    await expect(receiver.getByRole("dialog")).toContainText(
      "오늘의 진짜 마음",
    );
    await capture(receiver, "artifacts/emotion-popup-desktop.png");
    await receiver.getByRole("button", { name: "마음 열어보기" }).click();
    await receiver
      .getByLabel("다정한 한마디")
      .fill("제가 이야기 들어드릴게요.");
    await receiver.getByRole("button", { name: "댓글 남기기" }).click();
    await expect(
      receiver.getByText("제가 이야기 들어드릴게요.", { exact: true }),
    ).toBeVisible();
    await sender.getByRole("link", { name: "편지와 토론 보기" }).click();
    await sender
      .getByRole("button", { name: "1:1 대화 신청", exact: true })
      .click();
    await sender
      .getByRole("dialog")
      .getByRole("button", { name: "대화 신청", exact: true })
      .click();
    await expect(sender).toHaveURL(/\/chats\/\d+/);
    const room = new URL(sender.url()).pathname;
    await receiver.goto(room);
    await receiver.getByRole("button", { name: "수락", exact: true }).click();
    await receiver
      .getByRole("dialog")
      .getByRole("button", { name: "확인", exact: true })
      .click();
    await expect(sender.getByLabel("메시지", { exact: true })).toBeVisible();
    await sender
      .getByLabel("메시지", { exact: true })
      .fill("실시간으로 반가워요!");
    await sender
      .getByRole("button", { name: "메시지 보내기", exact: true })
      .click();
    await expect(receiver.getByRole("log")).toContainText(
      "실시간으로 반가워요!",
    );
    await receiver.getByLabel("메시지", { exact: true }).fill("저도 반가워요.");
    await receiver
      .getByRole("button", { name: "메시지 보내기", exact: true })
      .click();
    await expect(sender.getByRole("log")).toContainText("저도 반가워요.");
    await receiver.reload();
    await expect(receiver.getByRole("log")).toContainText(
      "실시간으로 반가워요!",
    );
    await capture(sender, "artifacts/chat-desktop.png");
    await sender
      .getByRole("button", { name: "대화 마치기", exact: true })
      .click();
    await sender
      .getByRole("dialog")
      .getByRole("button", { name: "확인", exact: true })
      .click();
    await expect(
      receiver.getByText("마친 대화입니다.", { exact: false }),
    ).toBeVisible();
    await expect(receiver.getByRole("log")).toContainText(
      "실시간으로 반가워요!",
    );
    await expect(receiver.getByLabel("메시지", { exact: true })).toHaveCount(0);

    await receiver.goto("/emotion-list");
    await expect(
      receiver.getByRole("heading", { name: "[기쁨] 오늘의 진짜 마음" }),
    ).toBeVisible();
    await sender.goto("/emotion-list?direction=sent");
    await expect(
      sender.getByRole("heading", { name: "[기쁨] 오늘의 진짜 마음" }),
    ).toBeVisible();
  } finally {
    await a.close();
    await b.close();
  }
});

test("모바일 설정, 비공개 감정 온도 저장과 주요 화면 탐색", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, await register(page));
  await capture(page, "artifacts/home-mobile.png");
  await page.goto("/settings");
  await page.getByLabel("닉네임", { exact: true }).fill("따뜻한 여행자");
  await page.getByLabel("감정을 보낼 때 닉네임 공개", { exact: true }).check();
  await page.getByRole("button", { name: "설정 저장", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "설정을 저장했어요." }),
  ).toBeVisible();
  await page.goto("/me");
  await expect(
    page.getByRole("heading", { name: "따뜻한 여행자", exact: true }),
  ).toBeVisible();
  await page.getByLabel("지금 느끼는 감정의 온도").fill("72");
  await page.getByRole("button", { name: "온도 저장", exact: true }).click();
  await expect(
    page.getByText("마지막으로 저장한 온도 72°", { exact: false }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("마지막으로 저장한 온도 72°", { exact: false }),
  ).toBeVisible();
  await capture(page, "artifacts/my-page-mobile.png");
  for (const path of [
    "/emotion",
    "/emotion-list",
    "/chats",
    "/settings",
    "/subscriptions",
    "/boards/anonymous",
    "/boards/general",
  ]) {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
  }
});

test("신고 접수, 공개 작성자 차단·해제와 빈 목록·오류 상태", async ({
  page,
}) => {
  const author = safetyAccounts[0]!;
  const reader = safetyAccounts[1]!;
  const loginResponse = await page.request.post("/api/users/login", {
    data: { email: author.email, password },
  });
  const token = (await loginResponse.json()).accessToken;
  const postResponse = await page.request.post("/api/boards", {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      type: "general",
      title: "신고와 차단 검증",
      content: "검증용 본문",
    },
  });
  const post = await postResponse.json();
  expect(postResponse.status()).toBe(201);
  await page.context().clearCookies();
  await login(page, reader);
  await page.goto("/emotion-list");
  await expect(
    page.getByText("아직 도착한 이야기가 없어요.", { exact: true }),
  ).toBeVisible();
  await page.goto(`/posts/${post.id}`);
  await page.getByRole("button", { name: "신고", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "신고 접수하기", exact: true })
    .click();
  await expect(
    page.getByText("신고가 접수되었어요. 꼼꼼히 확인할게요."),
  ).toBeVisible();
  await page.getByRole("button", { name: "작성자 차단", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "차단", exact: true })
    .click();
  await expect(page).toHaveURL("/boards/general");
  await expect(
    page.getByRole("heading", { name: "신고와 차단 검증", exact: true }),
  ).toHaveCount(0);
  await page.goto("/settings");
  await expect(page.getByText(author.userId, { exact: true })).toBeVisible();
  await expect(
    page.getByText("괴롭힘 · 모욕적인 내용", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "차단 해제", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "해제", exact: true })
    .click();
  await expect(
    page.getByText("차단한 사용자가 없어요.", { exact: true }),
  ).toBeVisible();
  await page.goto("/emotions/9999999");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "다시 시도", exact: true }),
  ).toBeVisible();
});
