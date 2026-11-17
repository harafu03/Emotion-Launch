import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    globalSetup: ['./test/mysql.global-setup.ts'],
    setupFiles: ['./test/test-env.ts'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
    root: './',
    include: ['**/*.e2e-spec.ts'],
  },
});
