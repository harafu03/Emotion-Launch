import { randomBytes } from 'node:crypto';
import { DataSource } from 'typeorm';
import migrationSource from '../src/database/migration-data-source.js';

it('migrates legacy signed/camelCase emotions while preserving users, histories and source rows', async () => {
  if (
    process.env.NODE_ENV !== 'test' ||
    process.env.DB_PORT === '3306' ||
    !/^harafu_test_[a-f0-9]+$/.test(process.env.DB_DATABASE ?? '')
  )
    throw new Error('Legacy migration fixtures require isolated test MySQL.');
  const options = migrationSource.options;
  if (options.type !== 'mysql')
    throw new Error('MySQL migration options required.');
  const master = new DataSource(options);
  const database = `harafu_test_${randomBytes(8).toString('hex')}`;
  let db: DataSource | undefined;
  await master.initialize();
  try {
    await master.query(
      `CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
    db = new DataSource({
      ...options,
      database,
    });
    await db.initialize();
    await db.query(
      `CREATE TABLE users (userId varchar(64) PRIMARY KEY, email varchar(255) NOT NULL UNIQUE, phone_number varchar(20) NOT NULL UNIQUE, password_hash varchar(180) NOT NULL, createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)) ENGINE=InnoDB`,
    );
    await db.query(
      `INSERT INTO users (userId,email,phone_number,password_hash) VALUES ('old_sender','old_sender@example.com','01000000001','original-hash-sender'),('old_receiver','old_receiver@example.com','01000000002','original-hash-receiver')`,
    );
    await db.query(
      `CREATE TABLE emotions (id int AUTO_INCREMENT PRIMARY KEY, anonymousName varchar(20) NOT NULL, title varchar(50) NOT NULL, content text NOT NULL, userId varchar(64) NOT NULL, createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)) ENGINE=InnoDB`,
    );
    await db.query(
      `INSERT INTO emotions (id,anonymousName,title,content,userId) VALUES (7,'원래 이름','이전 작성 감정','보존할 원문','old_sender')`,
    );
    await db.query(
      `CREATE TABLE emotion_histories (id int AUTO_INCREMENT PRIMARY KEY, senderId varchar(64) NOT NULL, receiverId varchar(64) NOT NULL, anonymousName varchar(20) NOT NULL, title varchar(50) NOT NULL, content text NOT NULL, note text NULL, createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)) ENGINE=InnoDB`,
    );
    await db.query(
      `INSERT INTO emotion_histories (id,senderId,receiverId,anonymousName,title,content,note) VALUES (1,'old_sender','old_receiver','원래 이름','이전 수신 감정','기존 감정 내용','비공개 메모')`,
    );
    await db.query(
      `CREATE TABLE emotion_comments (id int AUTO_INCREMENT PRIMARY KEY, authorId varchar(64) NOT NULL, content text NOT NULL, historyId int NOT NULL, createdAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), updatedAt datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)) ENGINE=InnoDB`,
    );
    await db.query(
      `INSERT INTO emotion_comments (id,authorId,content,historyId) VALUES (2,'old_receiver','기존 댓글',1)`,
    );
    expect(await db.runMigrations()).toHaveLength(6);
    expect(await db.query('SELECT id,content FROM legacy_emotions')).toEqual([
      { id: 7, content: '보존할 원문' },
    ]);
    const [count] = await db.query('SELECT COUNT(*) AS count FROM emotions');
    expect(Number(count.count)).toBe(2);
    expect(
      await db.query('SELECT content,note FROM emotion_histories WHERE id=1'),
    ).toEqual([{ content: '기존 감정 내용', note: '비공개 메모' }]);
    expect(
      await db.query('SELECT content FROM emotion_history_comments WHERE id=2'),
    ).toEqual([{ content: '기존 댓글' }]);
    expect(
      await db.query(
        'SELECT emotion_id,content FROM emotion_comments WHERE id=2',
      ),
    ).toEqual([{ emotion_id: 1, content: '기존 댓글' }]);
    expect(
      await db.query(
        "SELECT password_hash,suspended_at FROM users WHERE userId='old_sender'",
      ),
    ).toEqual([{ password_hash: 'original-hash-sender', suspended_at: null }]);
    expect(await db.runMigrations()).toEqual([]);
  } finally {
    if (db?.isInitialized) await db.destroy();
    await master.destroy();
    // The owning isolated MySQL lifecycle removes this synthetic database at exit.
  }
}, 30000);
