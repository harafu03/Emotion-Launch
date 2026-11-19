import {
  ConflictException,
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { IsNull, Repository } from 'typeorm';

import { CheckEmailDto } from './dto/check-email.dto.js';
import { DeleteAccountDto } from './dto/delete-account.dto.js';
import { LoginUserDto } from './dto/login-user.dto.js';
import { RegisterUserDto } from './dto/register-user.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';
import { User } from './entities/user.entity.js';
import { JwtTokenService } from './jwt-token.service.js';

export type PublicUser = Pick<
  User,
  'userId' | 'email' | 'phoneNumber' | 'createdAt' | 'updatedAt'
>;

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: PublicUser & Pick<User, 'role'>;
}

export interface UserSettings {
  nickname: string | null;
  profile_image_url: string | null;
  sender_public: boolean;
  receive_enabled: boolean;
  receive_level: 'low' | 'normal' | 'high';
  notifications_enabled: boolean;
  notify_emotion_received: boolean;
  notify_comments: boolean;
  notify_conversations: boolean;
  account_public: boolean;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly jwtTokenService: JwtTokenService,
  ) {}

  get refreshTokenExpiresIn(): number {
    return this.jwtTokenService.refreshExpiresIn;
  }

  async register(dto: RegisterUserDto): Promise<PublicUser> {
    const email = normalizeEmail(dto.email);
    const existing = await this.userRepository.findOne({
      where: [
        { userId: dto.userId },
        { email },
        { phoneNumber: normalizePhone(dto.phone_number) },
      ],
    });
    if (existing) {
      throw new ConflictException(
        '아이디, 이메일 또는 전화번호가 이미 사용 중입니다.',
      );
    }

    const user = this.userRepository.create({
      userId: dto.userId,
      email,
      phoneNumber: normalizePhone(dto.phone_number),
      passwordHash: await hashPassword(dto.password),
      authVersion: 0,
      refreshTokenHash: null,
      refreshTokenExpiresAt: null,
      deletedAt: null,
    });

    try {
      return toPublicUser(await this.userRepository.save(user));
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        throw new ConflictException(
          '아이디, 이메일 또는 전화번호가 이미 사용 중입니다.',
        );
      }
      throw error;
    }
  }

  async isEmailAvailable(
    dto: CheckEmailDto,
  ): Promise<{ email: string; available: boolean }> {
    const email = normalizeEmail(dto.email);
    const existing = await this.userRepository.findOne({ where: { email } });
    return { email, available: !existing };
  }

  async login(dto: LoginUserDto): Promise<AuthResult> {
    if ((dto.identifier === undefined) === (dto.email === undefined))
      throw new BadRequestException(
        '아이디 또는 이메일 중 하나의 로그인 정보를 입력해 주세요.',
      );
    const identifier = (dto.identifier ?? dto.email!).trim();
    const byEmail = identifier.includes('@');
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect([
        'user.passwordHash',
        'user.deletedAt',
        'user.suspendedAt',
        'user.role',
      ])
      .where(
        byEmail ? 'user.email = :identifier' : 'user.userId = :identifier',
        { identifier: byEmail ? normalizeEmail(identifier) : identifier },
      )
      .getOne();

    if (
      !user ||
      user.deletedAt ||
      !(await verifyPassword(dto.password, user.passwordHash))
    ) {
      throw new UnauthorizedException(
        '아이디, 이메일 또는 비밀번호가 올바르지 않습니다.',
      );
    }

    if (user.suspendedAt)
      throw new UnauthorizedException('신고 처리로 비활성화된 계정입니다.');

    return this.issueSession(user);
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    const claims = this.jwtTokenService.verifyRefresh(refreshToken);
    const user = await this.loadUserForSession(claims.userId);
    if (
      !user ||
      user.deletedAt ||
      user.suspendedAt ||
      user.authVersion !== claims.authVersion
    ) {
      throw new UnauthorizedException(
        'Refresh Token이 유효하지 않습니다. 다시 로그인해 주세요.',
      );
    }

    const suppliedHash = hashRefreshToken(refreshToken);
    if (
      !user.refreshTokenHash ||
      !safeStringEqual(user.refreshTokenHash, suppliedHash) ||
      !user.refreshTokenExpiresAt ||
      user.refreshTokenExpiresAt.getTime() <= Date.now()
    ) {
      await this.revokeSessions(user.userId);
      throw new UnauthorizedException(
        'Refresh Token 재사용이 감지되었습니다. 다시 로그인해 주세요.',
      );
    }

    const next = this.createTokens(user);
    const update = await this.userRepository.update(
      {
        userId: user.userId,
        authVersion: claims.authVersion,
        refreshTokenHash: suppliedHash,
        deletedAt: IsNull(),
        suspendedAt: IsNull(),
      },
      {
        refreshTokenHash: hashRefreshToken(next.refreshToken),
        refreshTokenExpiresAt: next.refreshTokenExpiresAt,
      },
    );

    if (update.affected !== 1) {
      await this.revokeSessions(user.userId);
      throw new UnauthorizedException(
        'Refresh Token 재사용이 감지되었습니다. 다시 로그인해 주세요.',
      );
    }

    return {
      accessToken: next.accessToken,
      refreshToken: next.refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.jwtTokenService.expiresIn,
      user: { ...toPublicUser(user), role: user.role },
    };
  }

  async logout(userId: string): Promise<void> {
    await this.revokeSessions(userId);
  }

  async findById(userId: string): Promise<PublicUser> {
    const user = await this.loadUserForSession(userId);
    if (!user || user.deletedAt) {
      throw new UnauthorizedException('사용자를 찾을 수 없습니다.');
    }
    return toPublicUser(user);
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<PublicUser> {
    if (dto.email === undefined && dto.phone_number === undefined) {
      throw new BadRequestException(
        '변경할 이메일 또는 전화번호를 입력해 주세요.',
      );
    }
    const user = await this.loadUserForSession(userId);
    if (!user || user.deletedAt) {
      throw new UnauthorizedException('사용자를 찾을 수 없습니다.');
    }

    const changes: Partial<User> = {};
    if (dto.email !== undefined) {
      const email = normalizeEmail(dto.email);
      const duplicate = await this.userRepository.findOne({ where: { email } });
      if (duplicate && duplicate.userId !== userId) {
        throw new ConflictException('이미 사용 중인 이메일입니다.');
      }
      changes.email = email;
    }
    if (dto.phone_number !== undefined) {
      const phoneNumber = normalizePhone(dto.phone_number);
      const duplicate = await this.userRepository.findOne({
        where: { phoneNumber },
      });
      if (duplicate && duplicate.userId !== userId) {
        throw new ConflictException('이미 사용 중인 전화번호입니다.');
      }
      changes.phoneNumber = phoneNumber;
    }

    try {
      const result = await this.userRepository.update(
        { userId, deletedAt: IsNull() },
        changes,
      );
      if (result.affected !== 1) {
        throw new UnauthorizedException('사용자를 찾을 수 없습니다.');
      }
      return this.findById(userId);
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        throw new ConflictException(
          '이미 사용 중인 이메일 또는 전화번호입니다.',
        );
      }
      throw error;
    }
  }

  async getTemperature(userId: string) {
    const user = await this.loadUserForSession(userId);
    if (!user || user.deletedAt) throw new UnauthorizedException();
    return { value: user.emotionTemperature ?? null };
  }

  async updateTemperature(userId: string, value: number) {
    const result = await this.userRepository.update(
      { userId, deletedAt: IsNull() },
      { emotionTemperature: value },
    );
    if (result.affected !== 1) throw new UnauthorizedException();
    return this.getTemperature(userId);
  }

  async getSettings(userId: string): Promise<UserSettings> {
    const user = await this.loadUserForSession(userId);
    if (!user || user.deletedAt) {
      throw new UnauthorizedException('사용자를 찾을 수 없습니다.');
    }
    return toUserSettings(user);
  }

  async updateSettings(
    userId: string,
    dto: UpdateSettingsDto,
  ): Promise<UserSettings> {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('변경할 설정을 하나 이상 입력해 주세요.');
    }
    const user = await this.loadUserForSession(userId);
    if (!user || user.deletedAt) {
      throw new UnauthorizedException('사용자를 찾을 수 없습니다.');
    }

    const changes: Partial<User> = {};
    if (dto.nickname !== undefined) {
      changes.nickname = dto.nickname === null ? null : dto.nickname.trim();
    }
    if (dto.profile_image_url !== undefined) {
      changes.profileImageUrl = dto.profile_image_url;
    }
    if (dto.sender_public !== undefined)
      changes.senderPublic = dto.sender_public;
    if (dto.receive_enabled !== undefined) {
      changes.receiveEnabled = dto.receive_enabled;
    }
    if (dto.receive_level !== undefined)
      changes.receiveLevel = dto.receive_level;
    if (dto.notifications_enabled !== undefined) {
      changes.notificationsEnabled = dto.notifications_enabled;
    }
    if (dto.notify_emotion_received !== undefined) {
      changes.notifyEmotionReceived = dto.notify_emotion_received;
    }
    if (dto.notify_comments !== undefined)
      changes.notifyComments = dto.notify_comments;
    if (dto.notify_conversations !== undefined) {
      changes.notifyConversations = dto.notify_conversations;
    }
    if (dto.account_public !== undefined)
      changes.accountPublic = dto.account_public;

    const result = await this.userRepository.update(
      { userId, deletedAt: IsNull() },
      changes,
    );
    if (result.affected !== 1) {
      throw new UnauthorizedException('사용자를 찾을 수 없습니다.');
    }
    return this.getSettings(userId);
  }

  async getPublicProfile(userId: string): Promise<{
    nickname: string | null;
    profile_image_url: string | null;
  }> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .select(['user.nickname', 'user.profileImageUrl', 'user.accountPublic'])
      .addSelect('user.deletedAt')
      .where('user.userId = :userId', { userId })
      .andWhere('user.accountPublic = :accountPublic', { accountPublic: true })
      .andWhere('user.deletedAt IS NULL')
      .getOne();

    if (!user) {
      throw new NotFoundException('공개된 프로필을 찾을 수 없습니다.');
    }

    return {
      nickname: user.nickname,
      profile_image_url: user.profileImageUrl,
    };
  }

  async deleteAccount(userId: string, dto: DeleteAccountDto): Promise<void> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .addSelect('user.deletedAt')
      .where('user.userId = :userId', { userId })
      .getOne();

    if (
      !user ||
      user.deletedAt ||
      !(await verifyPassword(dto.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('비밀번호가 올바르지 않습니다.');
    }

    const tombstone = randomBytes(16).toString('hex');
    const result = await this.userRepository.update(
      { userId, authVersion: user.authVersion, deletedAt: IsNull() },
      {
        email: `deleted-${tombstone}@invalid.invalid`,
        phoneNumber: `d${randomBytes(9).toString('hex')}`,
        passwordHash: `deleted$${randomBytes(64).toString('hex')}`,
        nickname: null,
        profileImageUrl: null,
        emotionTemperature: null,
        accountPublic: false,
        receiveEnabled: false,
        refreshTokenHash: null,
        refreshTokenExpiresAt: null,
        deletedAt: new Date(),
        authVersion: () => '`auth_version` + 1',
      },
    );
    if (result.affected !== 1) {
      throw new UnauthorizedException(
        '인증 정보가 변경되었습니다. 다시 로그인해 주세요.',
      );
    }
  }

  private async loadUserForSession(userId: string): Promise<User | null> {
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.deletedAt')
      .addSelect(['user.role', 'user.suspendedAt'])
      .addSelect('user.refreshTokenHash')
      .addSelect('user.refreshTokenExpiresAt')
      .where('user.userId = :userId', { userId })
      .getOne();
  }

  private createTokens(user: User): {
    accessToken: string;
    refreshToken: string;
    refreshTokenExpiresAt: Date;
  } {
    const refresh = this.jwtTokenService.signRefresh(
      user.userId,
      user.authVersion,
    );
    return {
      accessToken: this.jwtTokenService.sign(user.userId, user.authVersion),
      refreshToken: refresh.token,
      refreshTokenExpiresAt: refresh.expiresAt,
    };
  }

  private async issueSession(user: User): Promise<AuthResult> {
    const tokens = this.createTokens(user);
    const result = await this.userRepository.update(
      {
        userId: user.userId,
        authVersion: user.authVersion,
        deletedAt: IsNull(),
        suspendedAt: IsNull(),
      },
      {
        refreshTokenHash: hashRefreshToken(tokens.refreshToken),
        refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
      },
    );
    if (result.affected !== 1) {
      throw new UnauthorizedException(
        '인증 정보가 변경되었습니다. 다시 로그인해 주세요.',
      );
    }
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.jwtTokenService.expiresIn,
      user: { ...toPublicUser(user), role: user.role },
    };
  }

  private async revokeSessions(userId: string): Promise<void> {
    await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({
        refreshTokenHash: null,
        refreshTokenExpiresAt: null,
        authVersion: () => '`auth_version` + 1',
      })
      .where('userId = :userId', { userId })
      .execute();
  }
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = await deriveKey(password, salt);
  return `scrypt$${salt}$${derivedKey.toString('hex')}`;
}

async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const [algorithm, salt, hash] = storedHash.split('$');
  if (
    algorithm !== 'scrypt' ||
    !salt ||
    !hash ||
    !/^[\da-f]{128}$/i.test(hash)
  ) {
    return false;
  }
  const expected = Buffer.from(hash, 'hex');
  const actual = await deriveKey(password, salt);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function deriveKey(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function safeStringEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left, 'hex');
  const rightBuffer = Buffer.from(right, 'hex');
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizePhone(phone: string): string {
  return phone.trim();
}

function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'driverError' in error &&
    typeof error.driverError === 'object' &&
    error.driverError !== null &&
    'code' in error.driverError &&
    error.driverError.code === 'ER_DUP_ENTRY'
  );
}

function toPublicUser(user: User): PublicUser {
  return {
    userId: user.userId,
    email: user.email,
    phoneNumber: user.phoneNumber,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function toUserSettings(user: User): UserSettings {
  return {
    nickname: user.nickname,
    profile_image_url: user.profileImageUrl,
    sender_public: user.senderPublic,
    receive_enabled: user.receiveEnabled,
    receive_level: user.receiveLevel,
    notifications_enabled: user.notificationsEnabled,
    notify_emotion_received: user.notifyEmotionReceived,
    notify_comments: user.notifyComments,
    notify_conversations: user.notifyConversations,
    account_public: user.accountPublic,
  };
}
