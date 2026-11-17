import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import mysql from 'mysql2/promise';

// Starts an independent MySQL process. Never reads .env or connects to port 3306.
export default async function setup() {
  const directory = await mkdtemp(join(tmpdir(), 'harafu-test-'));
  const datadir = join(directory, 'data');
  const initialized = spawnSync('mysqld', [
    '--no-defaults',
    '--initialize-insecure',
    `--datadir=${datadir}`,
    `--log-error=${join(directory, 'init.log')}`,
  ]);
  if (initialized.error || initialized.status !== 0)
    throw new Error(
      `Test MySQL initialization failed: ${initialized.error?.message ?? (await readFile(join(directory, 'init.log'), 'utf8'))}`,
    );
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No test port');
  const port = address.port;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  const child = spawn(
    'mysqld',
    [
      '--no-defaults',
      `--datadir=${datadir}`,
      `--socket=${join(directory, 'mysql.sock')}`,
      `--port=${port}`,
      '--bind-address=127.0.0.1',
      '--mysqlx=OFF',
      `--pid-file=${join(directory, 'mysql.pid')}`,
      `--log-error=${join(directory, 'mysql.log')}`,
      '--innodb-buffer-pool-size=64M',
      '--max-connections=100',
    ],
    { stdio: 'ignore' },
  );
  async function stop() {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');
      await new Promise<void>((resolve) => child.once('exit', () => resolve()));
    }
    await rm(directory, { recursive: true, force: true });
  }
  try {
    let connected = false;
    const name = `harafu_test_${randomBytes(6).toString('hex')}`;
    for (let i = 0; i < 100; i++) {
      try {
        const connection = await mysql.createConnection({
          host: '127.0.0.1',
          port,
          user: 'root',
          password: '',
        });
        await connection.query(
          `CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
        );
        await connection.end();
        connected = true;
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    if (!connected)
      throw new Error(
        `Test MySQL startup failed: ${await readFile(join(directory, 'mysql.log'), 'utf8')}`,
      );
    Object.assign(process.env, {
      TEST_DB_NAME: name,
      TEST_DB_PORT: String(port),
      NODE_ENV: 'test',
      DB_HOST: '127.0.0.1',
      DB_PORT: String(port),
      DB_USERNAME: 'root',
      DB_PASSWORD: '',
      DB_DATABASE: name,
      JWT_SECRET: randomBytes(48).toString('hex'),
      JWT_REFRESH_SECRET: randomBytes(48).toString('hex'),
      ENABLE_DEV_SUBSCRIPTIONS: 'true',
    });
  } catch (error) {
    await stop();
    throw error;
  }
  return stop;
}
