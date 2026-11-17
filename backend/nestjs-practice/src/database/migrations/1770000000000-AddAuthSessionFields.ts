import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAuthSessionFields1770000000000 implements MigrationInterface {
  name = 'AddAuthSessionFields1770000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('users', 'refresh_token_hash'))) {
      await queryRunner.query(
        'ALTER TABLE users ADD refresh_token_hash char(64) NULL',
      );
    }
    if (!(await queryRunner.hasColumn('users', 'refresh_token_expires_at'))) {
      await queryRunner.query(
        'ALTER TABLE users ADD refresh_token_expires_at datetime NULL',
      );
    }
    if (!(await queryRunner.hasColumn('users', 'auth_version'))) {
      await queryRunner.query(
        'ALTER TABLE users ADD auth_version int unsigned NOT NULL DEFAULT 0',
      );
    }
    if (!(await queryRunner.hasColumn('users', 'deleted_at'))) {
      await queryRunner.query('ALTER TABLE users ADD deleted_at datetime NULL');
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const column of [
      'deleted_at',
      'auth_version',
      'refresh_token_expires_at',
      'refresh_token_hash',
    ]) {
      if (await queryRunner.hasColumn('users', column)) {
        await queryRunner.query(`ALTER TABLE users DROP COLUMN ${column}`);
      }
    }
  }
}
