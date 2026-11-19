import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";
import { once } from "node:events";
import { adminAccount, reportedPostTitle, safetyAccounts, suspendedAccount } from "./fixtures";
import setupMysql from "../../backend/nestjs-practice/test/mysql.global-setup";

// Reuse the API suite's isolated MySQL lifecycle. Never load production .env data.
export default async function setup() {
  const backend = fileURLToPath(
    new URL("../../backend/nestjs-practice/", import.meta.url),
  );
  const frontend = fileURLToPath(new URL("../", import.meta.url));
  const stopMysql = await setupMysql();
  const children: ReturnType<typeof spawn>[] = [];
  async function stop() {
    for (const child of children.reverse()) {
      if (child.exitCode !== null || child.signalCode !== null) continue;
      const exited = once(child, "exit");
      child.kill("SIGTERM");
      await exited;
    }
    await stopMysql();
  }
  try {
    execFileSync("npm", ["run", "build"], { cwd: backend, stdio: "pipe" });
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        "const { default: db } = await import('./dist/database/migration-data-source.js'); await db.initialize(); try { await db.runMigrations(); } finally { await db.destroy(); }",
      ],
      { cwd: backend, env: process.env, stdio: "pipe" },
    );
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
      const { NestFactory } = await import('@nestjs/core');
      const { AppModule } = await import('./dist/app.module.js');
      const { UsersService } = await import('./dist/users/users.service.js');
      const { User } = await import('./dist/users/entities/user.entity.js');
      const { DataSource } = await import('typeorm');
      const { BoardsService } = await import('./dist/boards/boards.service.js');
      const { SafetyService } = await import('./dist/safety/safety.service.js');
      const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
      try {
        for (const user of ${JSON.stringify([...safetyAccounts, adminAccount, suspendedAccount])}) await app.get(UsersService).register(user);
        const accounts = app.get(DataSource).getRepository(User);
        await accounts.update({ userId: ${JSON.stringify(adminAccount.userId)} }, { role: 'admin' });
        await accounts.update({ userId: ${JSON.stringify(suspendedAccount.userId)} }, { suspendedAt: new Date(), authVersion: 1 });
        const post = await app.get(BoardsService).create(
          { title: ${JSON.stringify(reportedPostTitle)}, content: '신고로 연결된 게시판 글입니다.', type: 'general' },
          ${JSON.stringify(safetyAccounts[0]!.userId)}
        );
        const safety = app.get(SafetyService);
        const report = await safety.report(${JSON.stringify(safetyAccounts[1]!.userId)}, {
          targetType: 'post', targetId: String(post.id), reason: 'spam', description: '테스트 신고 대상 연결'
        });
        await safety.review(report.id, ${JSON.stringify(adminAccount.userId)}, {
          status: 'reviewing', resolutionReason: '신고 내용을 확인하고 있습니다.'
        });
      }
      finally { await app.close(); }
    `,
      ],
      { cwd: backend, env: process.env, stdio: "pipe" },
    );
    const reservation = createServer();
    await new Promise<void>((resolve) =>
      reservation.listen(0, "127.0.0.1", resolve),
    );
    const address = reservation.address();
    if (!address || typeof address === "string")
      throw new Error("No API test port");
    const port = address.port;
    await new Promise<void>((resolve) => reservation.close(() => resolve()));
    children.push(
      spawn(process.execPath, ["dist/main.js"], {
        cwd: backend,
        env: { ...process.env, PORT: String(port) },
        stdio: "pipe",
      }),
    );
    children.push(
      spawn(
        process.execPath,
        [
          "node_modules/vite/bin/vite.js",
          "--host",
          "127.0.0.1",
          "--port",
          "4175",
          "--strictPort",
        ],
        {
          cwd: frontend,
          env: { ...process.env, API_PROXY_TARGET: `http://127.0.0.1:${port}` },
          stdio: "pipe",
        },
      ),
    );
    for (const child of children) {
      child.stdout?.on("data", () => {});
      child.stderr?.on("data", (chunk) => process.stderr.write(chunk));
    }
    async function ready(url: string) {
      for (let attempt = 0; attempt < 150; attempt++) {
        if (
          children.some(
            (child) => child.exitCode !== null || child.signalCode !== null,
          )
        )
          throw new Error("Test server exited during startup");
        try {
          const response = await fetch(url);
          if (response.status < 500) return;
        } catch {
          /* wait for test-owned server */
        }
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      throw new Error(`Test server not ready: ${url}`);
    }
    await Promise.all([
      ready(`http://127.0.0.1:${port}/api`),
      ready("http://127.0.0.1:4175"),
    ]);
    // Smoke-test the production entry mode against this same temporary DB.
    const prodReservation = createServer();
    await new Promise<void>((resolve) =>
      prodReservation.listen(0, "127.0.0.1", resolve),
    );
    const prodAddress = prodReservation.address();
    if (!prodAddress || typeof prodAddress === "string")
      throw new Error("No production smoke port");
    await new Promise<void>((resolve) =>
      prodReservation.close(() => resolve()),
    );
    const production = spawn(process.execPath, ["dist/main.js"], {
      cwd: backend,
      env: {
        ...process.env,
        NODE_ENV: "production",
        PORT: String(prodAddress.port),
      },
      stdio: "pipe",
    });
    children.push(production);
    production.stdout?.on("data", () => {});
    production.stderr?.on("data", (chunk) => process.stderr.write(chunk));
    const prodUrl = `http://127.0.0.1:${prodAddress.port}`;
    await ready(`${prodUrl}/api/users/me`);
    const login = await fetch(`${prodUrl}/api/users/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: safetyAccounts[0]!.email,
        password: safetyAccounts[0]!.password,
      }),
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie") ?? "";
    assert.match(cookie, /; Secure/i);
    assert.match(cookie, /; HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);
    const session = (await login.json()) as { accessToken: string };
    const billing = await fetch(`${prodUrl}/api/subscriptions/dev/change`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({ plan: "PREMIUM_PLUS", days: 30 }),
    });
    assert.equal(billing.status, 403);
    const stopped = once(production, "exit");
    production.kill("SIGTERM");
    await stopped;
    console.info(
      "Production smoke: startup, Secure/HttpOnly/Strict cookie, disabled simulated billing, graceful shutdown passed.",
    );
    return stop;
  } catch (error) {
    await stop();
    throw error;
  }
}
