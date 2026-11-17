import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserSettings1780000000000 implements MigrationInterface {
  name = 'AddUserSettings1780000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const userColumns = [
      ['nickname', 'varchar(64) NULL'],
      ['profile_image_url', 'varchar(2048) NULL'],
      ['sender_public', 'boolean NOT NULL DEFAULT false'],
      ['receive_enabled', 'boolean NOT NULL DEFAULT true'],
      ["receive_level", "varchar(16) NOT NULL DEFAULT 'normal'"],
      ['notifications_enabled', 'boolean NOT NULL DEFAULT true'],
      ['notify_emotion_received', 'boolean NOT NULL DEFAULT true'],
      ['notify_comments', 'boolean NOT NULL DEFAULT true'],
      ['notify_conversations', 'boolean NOT NULL DEFAULT true'],
      ['account_public', 'boolean NOT NULL DEFAULT false'],
    ];

    for (const [column, definition] of userColumns) {
      if (!(await queryRunner.hasColumn('users', column))) {
        await queryRunner.query(
          `ALTER TABLE users ADD COLUMN ${column} ${definition}`,
        );
      }
    }

    // Nicknames may be up to 64 characters, so both stored display-name
    // snapshots must accept the same size before names are copied into them.
    if (await queryRunner.hasTable('emotions')) {
      await queryRunner.query(
        'ALTER TABLE emotions MODIFY anonymous_name varchar(64) NOT NULL',
      );
    }
    if (await queryRunner.hasTable('emotion_histories')) {
      await queryRunner.query(
        'ALTER TABLE emotion_histories MODIFY anonymousName varchar(64) NOT NULL',
      );
    }

    if (!(await queryRunner.hasColumn('emotion_histories', 'sender_public_at_send'))) {
      await queryRunner.query(`
        ALTER TABLE emotion_histories
        ADD COLUMN sender_public_at_send boolean NOT NULL DEFAULT false
      `);
    }
    const historyTable = await queryRunner.getTable('emotion_histories');
    if (
      !historyTable?.indices.some(
        (index) => index.name === 'idx_emotion_histories_receiver_created',
      )
    ) {
      await queryRunner.query(`
        CREATE INDEX idx_emotion_histories_receiver_created
        ON emotion_histories (receiverId, createdAt)
      `);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const historyTable = await queryRunner.getTable('emotion_histories');
    if (
      historyTable?.indices.some(
        (index) => index.name === 'idx_emotion_histories_receiver_created',
      )
    ) {
      await queryRunner.query(
        'DROP INDEX idx_emotion_histories_receiver_created ON emotion_histories',
      );
    }
    if (await queryRunner.hasColumn('emotion_histories', 'sender_public_at_send')) {
      await queryRunner.query(
        'ALTER TABLE emotion_histories DROP COLUMN sender_public_at_send',
      );
    }
    for (const column of [
      'account_public',
      'notify_conversations',
      'notify_comments',
      'notify_emotion_received',
      'notifications_enabled',
      'receive_level',
      'receive_enabled',
      'sender_public',
      'profile_image_url',
      'nickname',
    ]) {
      if (await queryRunner.hasColumn('users', column)) {
        await queryRunner.query(`ALTER TABLE users DROP COLUMN ${column}`);
      }
    }
  }
}
