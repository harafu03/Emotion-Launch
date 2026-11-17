import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds the service schema without deleting legacy tables. Existing board and
 * emotion-history rows are copied into the new model; legacy comments are
 * renamed and also copied into the new emotion_comments table.
 */
export class CreateServiceEntities1760000000000 implements MigrationInterface {
  name = 'CreateServiceEntities1760000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('users'))) {
      await queryRunner.query(`
        CREATE TABLE users (
          userId varchar(64) NOT NULL,
          email varchar(255) NOT NULL,
          phone_number varchar(20) NOT NULL,
          password_hash varchar(180) NOT NULL,
          createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
          updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
          PRIMARY KEY (userId),
          UNIQUE KEY uq_users_email (email),
          UNIQUE KEY uq_users_phone_number (phone_number)
        ) ENGINE=InnoDB
      `);
    } else if (!(await queryRunner.hasColumn('users', 'updated_at'))) {
      await queryRunner.query(`
        ALTER TABLE users ADD updated_at datetime(6) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)
      `);
    }

    if (
      (await queryRunner.hasTable('emotion_comments')) &&
      (await queryRunner.hasTable('emotion_history_comments'))
    ) {
      throw new Error(
        'Both legacy and new emotion comment tables exist; inspect them before migrating.',
      );
    }

    await this.validateLegacyReferences(queryRunner);
    await this.preserveLegacyEmotions(queryRunner);

    if (
      (await queryRunner.hasTable('emotion_comments')) &&
      !(await queryRunner.hasTable('emotion_history_comments'))
    ) {
      await queryRunner.renameTable(
        'emotion_comments',
        'emotion_history_comments',
      );
    }

    await this.createTable(
      queryRunner,
      'posts',
      `
      CREATE TABLE posts (
        id int unsigned NOT NULL AUTO_INCREMENT,
        author_id varchar(64) NOT NULL,
        title varchar(200) NOT NULL,
        content text NOT NULL,
        created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        KEY idx_posts_author_created (author_id, created_at),
        CONSTRAINT fk_posts_author FOREIGN KEY (author_id) REFERENCES users (userId) ON DELETE RESTRICT
      ) ENGINE=InnoDB
    `,
    );

    await this.createTable(
      queryRunner,
      'emotion_histories',
      `
      CREATE TABLE emotion_histories (
        id int NOT NULL AUTO_INCREMENT,
        senderId varchar(64) NOT NULL,
        receiverId varchar(64) NOT NULL,
        anonymousName varchar(20) NOT NULL,
        title varchar(50) NOT NULL,
        content text NOT NULL,
        note text NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id)
      ) ENGINE=InnoDB
    `,
    );

    await this.createTable(
      queryRunner,
      'emotion_history_comments',
      `
      CREATE TABLE emotion_history_comments (
        id int NOT NULL AUTO_INCREMENT,
        authorId varchar(64) NOT NULL,
        content text NOT NULL,
        historyId int NOT NULL,
        createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        KEY idx_legacy_comments_history (historyId),
        CONSTRAINT fk_legacy_comments_history FOREIGN KEY (historyId) REFERENCES emotion_histories (id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `,
    );

    await this.createTable(
      queryRunner,
      'emotions',
      `
      CREATE TABLE emotions (
        id int unsigned NOT NULL AUTO_INCREMENT,
        author_id varchar(64) NOT NULL,
        anonymous_name varchar(20) NOT NULL,
        title varchar(50) NOT NULL,
        content text NOT NULL,
        created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        KEY idx_emotions_author_created (author_id, created_at),
        CONSTRAINT fk_emotions_author FOREIGN KEY (author_id) REFERENCES users (userId) ON DELETE RESTRICT
      ) ENGINE=InnoDB
    `,
    );

    await this.createTable(
      queryRunner,
      'emotion_recipients',
      `
      CREATE TABLE emotion_recipients (
        id int unsigned NOT NULL AUTO_INCREMENT,
        emotion_id int unsigned NOT NULL,
        recipient_id varchar(64) NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'pending',
        note text NULL,
        delivered_at datetime NULL,
        created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        UNIQUE KEY uq_emotion_recipients_emotion_user (emotion_id, recipient_id),
        KEY idx_emotion_recipients_user_created (recipient_id, created_at),
        CONSTRAINT fk_emotion_recipients_emotion FOREIGN KEY (emotion_id) REFERENCES emotions (id) ON DELETE CASCADE,
        CONSTRAINT fk_emotion_recipients_user FOREIGN KEY (recipient_id) REFERENCES users (userId) ON DELETE RESTRICT
      ) ENGINE=InnoDB
    `,
    );

    await this.createTable(
      queryRunner,
      'emotion_comments',
      `
      CREATE TABLE emotion_comments (
        id int unsigned NOT NULL AUTO_INCREMENT,
        author_id varchar(64) NOT NULL,
        content text NOT NULL,
        emotion_id int unsigned NOT NULL,
        created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        KEY idx_emotion_comments_emotion_created (emotion_id, created_at),
        CONSTRAINT fk_emotion_comments_author FOREIGN KEY (author_id) REFERENCES users (userId) ON DELETE RESTRICT,
        CONSTRAINT fk_emotion_comments_emotion FOREIGN KEY (emotion_id) REFERENCES emotions (id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `,
    );

    await this.createTable(
      queryRunner,
      'emotion_reactions',
      `
      CREATE TABLE emotion_reactions (
        id int unsigned NOT NULL AUTO_INCREMENT,
        emotion_id int unsigned NOT NULL,
        user_id varchar(64) NOT NULL,
        reaction_type varchar(32) NOT NULL,
        created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        UNIQUE KEY uq_emotion_reactions_emotion_user (emotion_id, user_id),
        CONSTRAINT fk_emotion_reactions_emotion FOREIGN KEY (emotion_id) REFERENCES emotions (id) ON DELETE CASCADE,
        CONSTRAINT fk_emotion_reactions_user FOREIGN KEY (user_id) REFERENCES users (userId) ON DELETE RESTRICT
      ) ENGINE=InnoDB
    `,
    );

    await this.createTable(
      queryRunner,
      'conversations',
      `
      CREATE TABLE conversations (
        id int unsigned NOT NULL AUTO_INCREMENT,
        emotion_id int unsigned NOT NULL,
        emotion_author_id varchar(64) NOT NULL,
        comment_author_id varchar(64) NOT NULL,
        last_message_at datetime NULL,
        closed_at datetime NULL,
        created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        UNIQUE KEY uq_conversations_emotion_participants (emotion_id, emotion_author_id, comment_author_id),
        KEY idx_conversations_comment_author_updated (comment_author_id, updated_at),
        CONSTRAINT fk_conversations_emotion FOREIGN KEY (emotion_id) REFERENCES emotions (id) ON DELETE CASCADE,
        CONSTRAINT fk_conversations_emotion_author FOREIGN KEY (emotion_author_id) REFERENCES users (userId) ON DELETE RESTRICT,
        CONSTRAINT fk_conversations_comment_author FOREIGN KEY (comment_author_id) REFERENCES users (userId) ON DELETE RESTRICT
      ) ENGINE=InnoDB
    `,
    );

    await this.createTable(
      queryRunner,
      'conversation_messages',
      `
      CREATE TABLE conversation_messages (
        id int unsigned NOT NULL AUTO_INCREMENT,
        conversation_id int unsigned NOT NULL,
        sender_id varchar(64) NOT NULL,
        content text NOT NULL,
        created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        KEY idx_conversation_messages_conversation_created (conversation_id, created_at),
        CONSTRAINT fk_conversation_messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
        CONSTRAINT fk_conversation_messages_sender FOREIGN KEY (sender_id) REFERENCES users (userId) ON DELETE RESTRICT
      ) ENGINE=InnoDB
    `,
    );

    await this.createTable(
      queryRunner,
      'user_blocks',
      `
      CREATE TABLE user_blocks (
        id int unsigned NOT NULL AUTO_INCREMENT,
        blocker_id varchar(64) NOT NULL,
        blocked_user_id varchar(64) NOT NULL,
        created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        UNIQUE KEY uq_user_blocks_pair (blocker_id, blocked_user_id),
        KEY idx_user_blocks_blocked (blocked_user_id),
        CONSTRAINT chk_user_blocks_not_self CHECK (blocker_id <> blocked_user_id),
        CONSTRAINT fk_user_blocks_blocker FOREIGN KEY (blocker_id) REFERENCES users (userId) ON DELETE CASCADE,
        CONSTRAINT fk_user_blocks_blocked FOREIGN KEY (blocked_user_id) REFERENCES users (userId) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `,
    );

    await this.createTable(
      queryRunner,
      'reports',
      `
      CREATE TABLE reports (
        id int unsigned NOT NULL AUTO_INCREMENT,
        reporter_id varchar(64) NOT NULL,
        reported_user_id varchar(64) NULL,
        target_type varchar(32) NOT NULL,
        target_id varchar(64) NOT NULL,
        reason varchar(64) NOT NULL,
        description text NULL,
        status varchar(16) NOT NULL DEFAULT 'pending',
        created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        KEY idx_reports_status_created (status, created_at),
        KEY idx_reports_target (target_type, target_id),
        CONSTRAINT fk_reports_reporter FOREIGN KEY (reporter_id) REFERENCES users (userId) ON DELETE RESTRICT,
        CONSTRAINT fk_reports_reported_user FOREIGN KEY (reported_user_id) REFERENCES users (userId) ON DELETE SET NULL
      ) ENGINE=InnoDB
    `,
    );

    await this.createTable(
      queryRunner,
      'subscriptions',
      `
      CREATE TABLE subscriptions (
        id int unsigned NOT NULL AUTO_INCREMENT,
        user_id varchar(64) NOT NULL,
        plan_code varchar(32) NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'pending',
        provider varchar(32) NULL,
        provider_subscription_id varchar(128) NULL,
        current_period_start datetime NULL,
        current_period_end datetime NULL,
        canceled_at datetime NULL,
        created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        UNIQUE KEY uq_subscriptions_user (user_id),
        UNIQUE KEY uq_subscriptions_provider_id (provider_subscription_id),
        CONSTRAINT fk_subscriptions_user FOREIGN KEY (user_id) REFERENCES users (userId) ON DELETE RESTRICT
      ) ENGINE=InnoDB
    `,
    );

    await this.createTable(
      queryRunner,
      'emotion_send_logs',
      `
      CREATE TABLE emotion_send_logs (
        id int unsigned NOT NULL AUTO_INCREMENT,
        emotion_recipient_id int unsigned NOT NULL,
        dedupe_key varchar(128) NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'queued',
        attempt_count int unsigned NOT NULL DEFAULT 0,
        error_message varchar(1000) NULL,
        sent_at datetime NULL,
        created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        UNIQUE KEY uq_emotion_send_logs_recipient (emotion_recipient_id),
        UNIQUE KEY uq_emotion_send_logs_dedupe_key (dedupe_key),
        KEY idx_emotion_send_logs_status_created (status, created_at),
        CONSTRAINT fk_emotion_send_logs_recipient FOREIGN KEY (emotion_recipient_id) REFERENCES emotion_recipients (id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `,
    );

    if (
      (await queryRunner.hasTable('boards')) &&
      (await queryRunner.hasTable('posts'))
    ) {
      await queryRunner.query(`
        INSERT INTO posts (id, author_id, title, content, created_at, updated_at)
        SELECT id, author, title, content, createdAt, updatedAt FROM boards
      `);
    }

    if (await queryRunner.hasTable('emotion_histories')) {
      await queryRunner.query(`
        INSERT INTO emotions (id, author_id, anonymous_name, title, content, created_at, updated_at)
        SELECT id, senderId, anonymousName, title, content, createdAt, updatedAt FROM emotion_histories
      `);
      await queryRunner.query(`
        INSERT INTO emotion_recipients
          (emotion_id, recipient_id, status, note, delivered_at, created_at, updated_at)
        SELECT id, receiverId, 'sent', note, createdAt, createdAt, updatedAt FROM emotion_histories
      `);
      await queryRunner.query(`
        INSERT INTO emotion_send_logs
          (emotion_recipient_id, dedupe_key, status, attempt_count, sent_at, created_at, updated_at)
        SELECT r.id, CONCAT('legacy:', r.emotion_id, ':', r.recipient_id), 'sent', 1,
          r.delivered_at, r.created_at, r.updated_at
        FROM emotion_recipients r
      `);
    }

    if (await queryRunner.hasTable('legacy_emotions')) {
      await queryRunner.query(`INSERT INTO emotions
        (author_id, anonymous_name, title, content, created_at, updated_at)
        SELECT userId, anonymousName, title, content, createdAt, createdAt FROM legacy_emotions`);
    }

    if (await queryRunner.hasTable('emotion_history_comments')) {
      await queryRunner.query(`
        INSERT INTO emotion_comments (id, author_id, content, emotion_id, created_at, updated_at)
        SELECT id, authorId, content, historyId, createdAt, updatedAt FROM emotion_history_comments
      `);
    }
  }

  private async preserveLegacyEmotions(
    queryRunner: QueryRunner,
  ): Promise<void> {
    const table = await queryRunner.getTable('emotions');
    if (!table || table.columns.some((column) => column.name === 'author_id'))
      return;
    if (
      !['userId', 'anonymousName', 'title', 'content', 'createdAt'].every(
        (name) => table.columns.some((column) => column.name === name),
      )
    )
      throw new Error(
        'Unsupported existing emotions schema. Inspect it before migrating.',
      );
    if (await queryRunner.hasTable('legacy_emotions'))
      throw new Error(
        'legacy_emotions already exists. Inspect both tables before migrating.',
      );
    const [missing] = await queryRunner.query(
      `SELECT COUNT(*) AS count FROM emotions e LEFT JOIN users u ON u.userId = e.userId WHERE u.userId IS NULL`,
    );
    if (Number(missing.count))
      throw new Error(
        'Legacy emotions contain authors missing from users. Resolve these references before migrating.',
      );
    // The old signed PK/camelCase fields cannot satisfy the new foreign keys.
    // Keep the source intact and let createTable build the compatible new model.
    await queryRunner.renameTable('emotions', 'legacy_emotions');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const tables = [
      'emotion_send_logs',
      'conversation_messages',
      'conversations',
      'emotion_reactions',
      'emotion_comments',
      'emotion_recipients',
      'emotions',
      'posts',
      'user_blocks',
      'reports',
      'subscriptions',
    ];
    for (const table of tables) {
      if (await queryRunner.hasTable(table)) await queryRunner.dropTable(table);
    }

    if (
      (await queryRunner.hasTable('emotion_history_comments')) &&
      !(await queryRunner.hasTable('emotion_comments'))
    ) {
      await queryRunner.renameTable(
        'emotion_history_comments',
        'emotion_comments',
      );
    }
    // The added users.updated_at column is retained to avoid discarding later data.
  }

  private async createTable(
    queryRunner: QueryRunner,
    tableName: string,
    sql: string,
  ): Promise<void> {
    if (!(await queryRunner.hasTable(tableName))) await queryRunner.query(sql);
  }

  private async validateLegacyReferences(
    queryRunner: QueryRunner,
  ): Promise<void> {
    const checks = [
      {
        table: 'boards',
        sql: `SELECT COUNT(*) AS count FROM boards b
          LEFT JOIN users u ON u.userId = b.author WHERE u.userId IS NULL`,
        message: 'Legacy boards contain authors missing from users.',
      },
      {
        table: 'emotion_histories',
        sql: `SELECT COUNT(*) AS count FROM emotion_histories h
          LEFT JOIN users s ON s.userId = h.senderId
          LEFT JOIN users r ON r.userId = h.receiverId
          WHERE s.userId IS NULL OR r.userId IS NULL`,
        message: 'Legacy emotion histories contain users missing from users.',
      },
    ];

    for (const check of checks) {
      if (!(await queryRunner.hasTable(check.table))) continue;
      const [row] = await queryRunner.query(check.sql);
      if (Number(row.count) > 0) {
        throw new Error(
          `${check.message} Resolve these rows before migrating.`,
        );
      }
    }

    const legacyCommentTable = (await queryRunner.hasTable('emotion_comments'))
      ? 'emotion_comments'
      : 'emotion_history_comments';
    if (await queryRunner.hasTable(legacyCommentTable)) {
      const [row] = await queryRunner.query(`
        SELECT COUNT(*) AS count FROM ${legacyCommentTable} c
        LEFT JOIN users u ON u.userId = c.authorId
        LEFT JOIN emotion_histories h ON h.id = c.historyId
        WHERE u.userId IS NULL OR h.id IS NULL
      `);
      if (Number(row.count) > 0) {
        throw new Error(
          'Legacy comments contain missing authors or emotion histories. Resolve these rows before migrating.',
        );
      }
    }
  }
}
