// Runs before application imports. Refuse accidental use of an existing database.
if (
  !/^harafu_test_[a-f0-9]+$/.test(process.env.TEST_DB_NAME ?? '') ||
  !process.env.TEST_DB_PORT ||
  process.env.TEST_DB_PORT === '3306'
) {
  throw new Error(
    'E2E requires the isolated MySQL global setup. Production database access is prohibited.',
  );
}
Object.assign(process.env, {
  DB_HOST: '127.0.0.1',
  DB_PORT: process.env.TEST_DB_PORT,
  DB_USERNAME: 'root',
  DB_PASSWORD: '',
  DB_DATABASE: process.env.TEST_DB_NAME,
});
