import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { Repository } from 'typeorm';

import { LoginUserDto } from './dto/login-user.dto.js';
import { RegisterUserDto } from './dto/register-user.dto.js';
import { User } from './entities/user.entity.js';
import { JwtTokenService } from './jwt-token.service.js';

export type PublicUser = Pick<
  User,
  'userId' | 'email' | 'phoneNumber' | 'createdAt'
>;

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: PublicUser;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly jwtTokenService: JwtTokenService,
  ) {}

  async register(dto: RegisterUserDto): Promise<PublicUser> {
    const existing = await this.userRepository.findOne({
      where: [
        { userId: dto.userId },
        { email: dto.email },
        { phoneNumber: dto.phone_number },
      ],
    });

    if (existing) {
      throw new ConflictException('이미 사용 중인 ID, 이메일 또는 전화번호입니다.');
    }

    const user = this.userRepository.create({
      userId: dto.userId,
      email: dto.email,
      phoneNumber: dto.phone_number,
      passwordHash: await hashPassword(dto.password),
    });
    const saved = await this.userRepository.save(user);

    return toPublicUser(saved);
  }

  async login(dto: LoginUserDto): Promise<LoginResult> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.userId = :userId', { userId: dto.userId })
      .getOne();

    if (!user || !(await verifyPassword(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('ID 또는 비밀번호가 올바르지 않습니다.');
    }

    return {
      accessToken: this.jwtTokenService.sign(user.userId),
      tokenType: 'Bearer',
      expiresIn: this.jwtTokenService.expiresIn,
      user: toPublicUser(user),
    };
  }

  async findById(userId: string): Promise<PublicUser> {
    const user = await this.userRepository.findOne({ where: { userId } });
    if (!user) {
      throw new UnauthorizedException('사용자를 찾을 수 없습니다.');
    }

    return toPublicUser(user);
  }
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = await deriveKey(password, salt);

  return `scrypt$${salt}$${derivedKey.toString('hex')}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [algorithm, salt, hash] = storedHash.split('$');
  if (algorithm !== 'scrypt' || !salt || !hash) {
    return false;
  }

  const expected = Buffer.from(hash, 'hex');
  const actual = await deriveKey(password, salt);

  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function deriveKey(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (error, key) => {
      if (error) {
        reject(error);
      } else {
        resolve(key);
      }
    });
  });
}

function toPublicUser(user: User): PublicUser {
  return {
    userId: user.userId,
    email: user.email,
    phoneNumber: user.phoneNumber,
    createdAt: user.createdAt,
  };
}
