import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateSettingsDto } from './update-settings.dto.js';

describe('UpdateSettingsDto', () => {
  it('accepts all supported settings and trims the nickname', async () => {
    const dto = plainToInstance(UpdateSettingsDto, {
      nickname: ' 바람 ',
      profile_image_url: 'https://example.com/avatar.jpg',
      sender_public: false,
      receive_enabled: false,
      receive_level: 'low',
      notifications_enabled: false,
      notify_emotion_received: true,
      notify_comments: false,
      notify_conversations: true,
      account_public: false,
    });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.nickname).toBe('바람');
  });

  it('allows removing optional profile fields', async () => {
    expect(
      await validate(
        plainToInstance(UpdateSettingsDto, {
          nickname: null,
          profile_image_url: null,
        }),
      ),
    ).toHaveLength(0);
  });

  it.each([
    'sender_public',
    'receive_enabled',
    'notifications_enabled',
    'notify_emotion_received',
    'notify_comments',
    'notify_conversations',
    'account_public',
  ])('rejects null and non-boolean values for %s', async (field) => {
    for (const value of [null, 'false', 0]) {
      expect(
        (await validate(plainToInstance(UpdateSettingsDto, { [field]: value })))
          .length,
      ).toBeGreaterThan(0);
    }
  });

  it.each(['low', 'normal', 'high'])(
    'accepts receive level %s',
    async (receive_level) => {
      expect(
        await validate(plainToInstance(UpdateSettingsDto, { receive_level })),
      ).toHaveLength(0);
    },
  );

  it.each([null, 'unlimited', 5])(
    'rejects invalid receive level %j',
    async (receive_level) => {
      expect(
        (await validate(plainToInstance(UpdateSettingsDto, { receive_level })))
          .length,
      ).toBeGreaterThan(0);
    },
  );

  it.each([
    { nickname: '   ' },
    { nickname: 'a'.repeat(65) },
    { profile_image_url: 'http://example.com/avatar.jpg' },
    { profile_image_url: 'invalid' },
  ])('rejects invalid profile fields %j', async (fields) => {
    expect(
      (await validate(plainToInstance(UpdateSettingsDto, fields))).length,
    ).toBeGreaterThan(0);
  });
});
