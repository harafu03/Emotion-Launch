import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddEmotionTemperature1800000000000 implements MigrationInterface {
  name = 'AddEmotionTemperature1800000000000';
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE users ADD COLUMN emotion_temperature tinyint unsigned NULL',
    );
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE users DROP COLUMN emotion_temperature',
    );
  }
}
