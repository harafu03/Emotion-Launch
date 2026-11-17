import { MigrationInterface, QueryRunner } from 'typeorm';

/** Additive only: preserves all existing content and participant references. */
export class AddCommunityFeatures1790000000000 implements MigrationInterface {
  name = 'AddCommunityFeatures1790000000000';
  async up(q: QueryRunner): Promise<void> {
    if (!(await q.hasTable('boards')))
      await q.query(`CREATE TABLE boards (
      id int NOT NULL AUTO_INCREMENT PRIMARY KEY, title varchar(200) NOT NULL, content text NOT NULL,
      author varchar(64) NOT NULL, createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)
    ) ENGINE=InnoDB`);
    const columns: [string, string, string][] = [
      ['users', 'role', "varchar(16) NOT NULL DEFAULT 'user'"],
      ['boards', 'type', "varchar(16) NOT NULL DEFAULT 'anonymous'"],
      ['reports', 'resolution_reason', 'text NULL'],
      ['reports', 'reviewed_by', 'varchar(64) NULL'],
      ['emotions', 'sender_public_at_send', 'boolean NOT NULL DEFAULT false'],
      ['emotions', 'sender_archived_at', 'datetime NULL'],
      ['emotions', 'sender_deleted_at', 'datetime NULL'],
      ['emotion_recipients', 'history_id', 'int NULL'],
      ['emotion_recipients', 'read_at', 'datetime NULL'],
      ['emotion_recipients', 'archived_at', 'datetime NULL'],
      ['emotion_recipients', 'deleted_at', 'datetime NULL'],
      ['emotion_comments', 'parent_id', 'int unsigned NULL'],
      ['emotion_comments', 'deleted_at', 'datetime NULL'],
      ['conversations', 'status', "varchar(16) NOT NULL DEFAULT 'pending'"],
      ['conversations', 'responded_at', 'datetime NULL'],
      ['conversations', 'retry_after', 'datetime NULL'],
      ['conversations', 'source_comment_id', 'int unsigned NULL'],
      ['conversation_messages', 'request_id', 'varchar(64) NULL'],
      ['conversation_messages', 'read_at', 'datetime NULL'],
      ['emotion_histories', 'hidden_at', 'datetime NULL'],
    ];
    for (const [table, column, definition] of columns) {
      if (!(await q.hasColumn(table, column)))
        await q.query(
          `ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`,
        );
    }
    // Existing conversations require consent again; no old messages are erased.
    // New status defaults to pending rather than silently granting consent.
    if (!(await q.hasTable('board_comments')))
      await q.query(`CREATE TABLE board_comments (
      id int NOT NULL AUTO_INCREMENT PRIMARY KEY, board_id int NOT NULL, author_id varchar(64) NOT NULL,
      content text NOT NULL, createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      KEY idx_board_comments_board_id (board_id, id),
      CONSTRAINT fk_board_comment_board FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);
    if (!(await q.hasTable('emotion_dispatches')))
      await q.query(`CREATE TABLE emotion_dispatches (
      id int unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY, sender_id varchar(64) NOT NULL,
      request_id varchar(64) NOT NULL, payload_hash char(64) NOT NULL, emotion_id int unsigned NULL,
      requested_count int unsigned NOT NULL, status varchar(16) NOT NULL DEFAULT 'processing',
      cooldown_seconds int unsigned NOT NULL, next_available_at datetime NULL, failure_reason varchar(64) NULL,
      created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      UNIQUE KEY uq_dispatch_sender_request (sender_id, request_id),
      KEY idx_dispatch_sender_created (sender_id, created_at), KEY idx_dispatch_status_created (status, created_at),
      CONSTRAINT fk_dispatch_sender FOREIGN KEY(sender_id) REFERENCES users(userId) ON DELETE RESTRICT,
      CONSTRAINT fk_dispatch_emotion FOREIGN KEY(emotion_id) REFERENCES emotions(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB`);
    if (!(await q.hasTable('payment_history')))
      await q.query(`CREATE TABLE payment_history (
      id int unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY, user_id varchar(64) NOT NULL,
      plan_code varchar(32) NOT NULL, status varchar(16) NOT NULL, amount int NOT NULL DEFAULT 0,
      provider varchar(16) NOT NULL DEFAULT 'development', period_start datetime NOT NULL, period_end datetime NOT NULL,
      created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), KEY idx_payment_user_id (user_id, id),
      CONSTRAINT fk_payment_user FOREIGN KEY(user_id) REFERENCES users(userId) ON DELETE RESTRICT
    ) ENGINE=InnoDB`);
    const indices: [string, string, string][] = [
      ['boards', 'idx_boards_type_created', '(type, createdAt, id)'],
      [
        'conversations',
        'idx_conversations_author_updated',
        '(emotion_author_id, updated_at, id)',
      ],
      [
        'conversation_messages',
        'uq_message_request',
        '(conversation_id, sender_id, request_id)',
      ],
      [
        'subscriptions',
        'idx_subscriptions_status_end',
        '(status, current_period_end)',
      ],
    ];
    for (const [table, name, cols] of indices) {
      if (!(await q.getTable(table))?.indices.some((i) => i.name === name)) {
        await q.query(
          `CREATE ${name.startsWith('uq_') ? 'UNIQUE ' : ''}INDEX ${name} ON ${table} ${cols}`,
        );
      }
    }
  }
  async down(): Promise<void> {
    throw new Error(
      'This migration preserves user content. Prepare and review a data-preserving rollback explicitly.',
    );
  }
}
