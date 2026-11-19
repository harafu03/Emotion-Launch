import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserSuspension1810000000000 implements MigrationInterface {
  name = 'AddUserSuspension1810000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE users ADD COLUMN suspended_at datetime NULL',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE users DROP COLUMN suspended_at');
  }
}
