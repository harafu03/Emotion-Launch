import { expect, test, type Page } from "@playwright/test";
import { adminAccount, reportedPostTitle, safetyAccounts, suspendedAccount } from "../fixtures";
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
  if (byId) {
    await page.getByLabel("아이디 또는 이메일", { exact: true }).waitFor({ state: "visible" });
    await capture(page, "artifacts/login-id-or-email.png");
  }
  await submitLogin(page, byId ? user.userId : user.email);
  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("heading", { name: /오늘은 어떤 하루/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: /명과 함께/ }),
  ).toBeVisible();
}

async function submitLogin(page: Page, identifier: string) {
  await page.getByLabel("아이디 또는 이메일", { exact: true }).fill(identifier);
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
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
    await sender.getByRole("link", { name: "수신 설정" }).click();
    await sender.getByLabel("닉네임", { exact: true }).fill("푸른별");
    await sender
      .getByRole("checkbox", { name: "감정을 보낼 때 닉네임 공개" })
      .check();
    await sender.getByRole("button", { name: "저장" }).click();
    await expect(
      sender.getByRole("status").filter({ hasText: "설정을 저장했어요." }),
    ).toBeVisible();
    await sender.getByRole("link", { name: /^마음 보내기/ }).click();
    await expect(
      sender.getByText("닉네임 공개 · 푸른별 님으로 전달돼요."),
    ).toBeVisible();
    await sender.getByLabel("편지 제목").fill("오늘의 진짜 마음");
    await sender
      .getByLabel("나누고 싶은 이야기")
      .fill("함께 이야기하고 싶어요.");
    await sender.getByLabel("나누고 싶은 이야기").press("Enter");
    await expect(
      sender.getByRole("heading", { name: "마음이 닿았어요", exact: true }),
    ).toBeVisible();
    await expect(receiver.getByRole("dialog")).toContainText(
      "오늘의 진짜 마음",
    );
    await expect(receiver.getByRole("dialog")).toContainText(
      "푸른별 님이 보내온 마음",
    );
    await capture(receiver, "artifacts/emotion-popup-desktop.png");
    await receiver.getByRole("button", { name: "마음 열어보기" }).click();
    await receiver
      .getByLabel("다정한 한마디")
      .fill("제가 이야기 들어드릴게요.");
    await receiver.getByLabel("다정한 한마디").press("Enter");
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
    const message = sender.getByLabel("메시지", { exact: true });
    await message.dispatchEvent("keydown", { key: "Enter", isComposing: true });
    await expect(message).toHaveValue("실시간으로 반가워요!");
    await message.press("Shift+Enter");
    await message.press("s");
    await expect(message).toHaveValue("실시간으로 반가워요!\ns");
    await message.press("Enter");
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
    await expect(receiver.getByText(/푸른별 ·/)).toBeVisible();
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
  await page.setViewportSize({ width: 320, height: 844 });
  const blockButton = page.getByRole("button", { name: "차단", exact: true });
  await expect(blockButton).toHaveCSS("white-space", "nowrap");
  await blockButton.scrollIntoViewIfNeeded();
  await expect(blockButton).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("닉네임", { exact: true }).fill("따뜻한 여행자");
  await page.getByLabel("감정을 보낼 때 닉네임 공개", { exact: true }).check();
  await page.getByRole("button", { name: "저장", exact: true }).click();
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
  await page
    .getByRole("navigation", { name: "내 계정" })
    .getByRole("link", { name: "나의 공간", exact: true })
    .click();
  const history = page.getByRole("region", { name: "내 신고 처리 현황" });
  await expect(page).toHaveURL("/me");
  await expect(history.getByText("접수", { exact: true })).toBeVisible();
  await expect(history.getByText("검토 중", { exact: true })).toBeVisible();
  await expect(history.getByRole("heading", { name: "관리자 답변" })).toBeVisible();
  await expect(history.getByText("신고 내용을 확인하고 있습니다.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "계정 정보" })).toBeVisible();
  await capture(page, "artifacts/my-report-history-desktop.png");
  await page.goto("/emotions/9999999");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "다시 시도", exact: true }),
  ).toBeVisible();
});

test("관리자 메뉴, 보호 경로와 대시보드 항목", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("harafu:loggedOut", "1"));
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await submitLogin(page, safetyAccounts[0]!.email);
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "관리자 대시보드" })).toHaveCount(0);

  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "로그아웃", exact: true }).click();
  await expect(page).toHaveURL("/login");
  await submitLogin(page, adminAccount.email);
  await page.getByRole("link", { name: "관리자 대시보드" }).click();
  await expect(page).toHaveURL("/admin");
  await expect(page.getByRole("heading", { name: "관리자 대시보드" })).toBeVisible();
  const reportRow = page.getByRole("row").filter({ hasText: "테스트 신고 대상 연결" });
  await expect(reportRow.getByRole("cell", { name: "광고 · 반복 게시물" })).toBeVisible();
  const registeredAt = reportRow.getByRole("cell", { name: /^\d{2}\.\d{2}\.\d{2} \d{2}:\d{2}$/ });
  await expect(registeredAt).toHaveCSS("white-space", "nowrap");
  await capture(page, "artifacts/admin-reports-desktop.png");
  await reportRow.getByRole("link", { name: /신고 대상 보기/ }).click();
  await expect(page).toHaveURL(/\/admin\/reports\/\d+\/target$/);
  await expect(page.getByRole("heading", { name: reportedPostTitle })).toBeVisible();
  await expect(page.getByText("광고 · 반복 게시물", { exact: true })).toBeVisible();
  await capture(page, "artifacts/admin-report-target-desktop.png");
  await page.getByRole("link", { name: "게시판 원문 보기" }).click();
  await expect(page).toHaveURL(/\/posts\/\d+$/);
  await expect(page.getByRole("heading", { name: reportedPostTitle })).toBeVisible();
  await page.getByRole("link", { name: "관리자 대시보드" }).click();
  await page.getByRole("button", { name: "사용자 관리" }).click();
  await expect(page.getByRole("cell", { name: adminAccount.userId })).toBeVisible();
  const search = page.getByRole("search");
  await search.getByRole("searchbox").fill(adminAccount.userId);
  await search.getByRole("button", { name: "검색", exact: true }).click();
  await expect(page.getByText("총 1건", { exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "활성", exact: true })).toBeVisible();
  await search.getByRole("button", { name: "초기화" }).click();
  await expect(page.getByRole("cell", { name: safetyAccounts[0]!.userId })).toBeVisible();
  const suspendedRow = page.getByRole("row").filter({ hasText: suspendedAccount.userId });
  const accountState = suspendedRow.getByRole("combobox", { name: /계정 상태 관리/ });
  await expect(accountState).toHaveValue("suspended");
  await capture(page, "artifacts/admin-dashboard-desktop.png");
  await accountState.selectOption("active");
  await expect(suspendedRow.getByRole("cell", { name: "활성", exact: true })).toBeVisible();
  await expect(accountState).toHaveValue("active");
  const sessionEnd = suspendedRow.getByRole("button", { name: "세션 종료" });
  const selectBox = await accountState.boundingBox();
  const buttonBox = await sessionEnd.boundingBox();
  expect(selectBox).not.toBeNull();
  expect(buttonBox).not.toBeNull();
  expect(buttonBox!.y).toBeGreaterThan(selectBox!.y + selectBox!.height);
  expect(buttonBox!.width).toBeCloseTo(selectBox!.width);
  await accountState.selectOption("suspended");
  await expect(suspendedRow.getByRole("cell", { name: /^비활성\s/ })).toBeVisible();
  await expect(accountState).toHaveValue("suspended");
  await page.getByRole("button", { name: "댓글", exact: true }).click();
  await page.getByRole("button", { name: "감정 댓글", exact: true }).click();
  await expect(page.getByRole("heading", { name: "감정 댓글" })).toBeVisible();
  await page.getByRole("button", { name: "글", exact: true }).click();
  await expect(page.getByRole("heading", { name: "게시판 글" })).toBeVisible();
});
