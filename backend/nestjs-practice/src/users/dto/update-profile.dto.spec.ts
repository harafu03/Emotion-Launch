import { validate } from 'class-validator';
import { UpdateProfileDto } from './update-profile.dto.js';

describe('UpdateProfileDto', () => {
  it('allows omitted fields and rejects null or malformed values', async () => {
    expect(await validate(new UpdateProfileDto())).toHaveLength(0);
    for (const fields of [
      { email: null },
      { phone_number: null },
      { email: 'invalid' },
      { phone_number: 'invalid' },
    ]) {
      expect(
        (await validate(Object.assign(new UpdateProfileDto(), fields))).length,
      ).toBeGreaterThan(0);
    }
  });
});
