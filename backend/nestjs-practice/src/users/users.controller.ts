import { TemperatureDto } from './dto/temperature.dto.js';
import { WriteRateGuard } from '../common/write-rate.guard.js';
import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
  Patch,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { CurrentUser } from './current-user.decorator.js';
import { CheckEmailDto } from './dto/check-email.dto.js';
import { DeleteAccountDto } from './dto/delete-account.dto.js';
import { LoginUserDto } from './dto/login-user.dto.js';
import { RegisterUserDto } from './dto/register-user.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';
import { AuthRateLimitGuard } from './auth-rate-limit.guard.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { UsersService } from './users.service.js';

const REFRESH_COOKIE = 'refresh_token';
const REFRESH_COOKIE_PATH = '/api/users';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('temperature')
  @UseGuards(JwtAuthGuard)
  temperature(@CurrentUser() user: { userId: string }) {
    return this.usersService.getTemperature(user.userId);
  }

  @Patch('temperature')
  @UseGuards(JwtAuthGuard, WriteRateGuard)
  updateTemperature(
    @CurrentUser() user: { userId: string },
    @Body() dto: TemperatureDto,
  ) {
    return this.usersService.updateTemperature(user.userId, dto.value);
  }

  @Post('register')
  @UseGuards(AuthRateLimitGuard)
  register(@Body() dto: RegisterUserDto) {
    return this.usersService.register(dto);
  }

  @Get('email-availability')
  @UseGuards(AuthRateLimitGuard)
  checkEmail(@Query() dto: CheckEmailDto) {
    return this.usersService.isEmailAvailable(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  async login(
    @Body() dto: LoginUserDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.usersService.login(dto);
    this.setRefreshCookie(
      response,
      result.refreshToken,
      this.usersService.refreshTokenExpiresIn,
    );
    const { refreshToken: _refreshToken, ...publicResult } = result;
    return publicResult;
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const fetchSite = request.headers['sec-fetch-site'];
    if (fetchSite && fetchSite !== 'same-origin') {
      throw new ForbiddenException('허용되지 않은 요청 출처입니다.');
    }
    const token = readCookie(request.headers.cookie, REFRESH_COOKIE);
    if (!token) {
      throw new UnauthorizedException('Refresh Token이 필요합니다.');
    }

    try {
      const result = await this.usersService.refresh(token);
      this.setRefreshCookie(
        response,
        result.refreshToken,
        this.usersService.refreshTokenExpiresIn,
      );
      const { refreshToken: _refreshToken, ...publicResult } = result;
      return publicResult;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        response.clearCookie(REFRESH_COOKIE, this.refreshCookieOptions());
      }
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, WriteRateGuard)
  async logout(
    @CurrentUser() user: { userId: string },
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.usersService.logout(user.userId);
    response.clearCookie(REFRESH_COOKIE, this.refreshCookieOptions());
    return { message: '로그아웃되었습니다.' };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard, WriteRateGuard)
  me(@CurrentUser() user: { userId: string }) {
    return this.usersService.findById(user.userId);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard, WriteRateGuard)
  updateMe(
    @CurrentUser() user: { userId: string },
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(user.userId, dto);
  }

  @Get('settings')
  @UseGuards(JwtAuthGuard, WriteRateGuard)
  getSettings(@CurrentUser() user: { userId: string }) {
    return this.usersService.getSettings(user.userId);
  }

  @Get(':userId/public-profile')
  @UseGuards(AuthRateLimitGuard)
  getPublicProfile(@Param('userId') userId: string) {
    return this.usersService.getPublicProfile(userId);
  }

  @Patch('settings')
  @UseGuards(JwtAuthGuard, WriteRateGuard)
  updateSettings(
    @CurrentUser() user: { userId: string },
    @Body() dto: UpdateSettingsDto,
  ) {
    return this.usersService.updateSettings(user.userId, dto);
  }

  @Delete('me')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, WriteRateGuard)
  async deleteMe(
    @CurrentUser() user: { userId: string },
    @Body() dto: DeleteAccountDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.usersService.deleteAccount(user.userId, dto);
    response.clearCookie(REFRESH_COOKIE, this.refreshCookieOptions());
    return { message: '회원 탈퇴가 완료되었습니다.' };
  }

  private setRefreshCookie(
    response: Response,
    token: string,
    expiresInSeconds: number,
  ): void {
    response.cookie(REFRESH_COOKIE, token, {
      ...this.refreshCookieOptions(),
      maxAge: expiresInSeconds * 1000,
    });
  }

  private refreshCookieOptions() {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict' as const,
      path: REFRESH_COOKIE_PATH,
    };
  }
}

function readCookie(
  cookieHeader: string | undefined,
  cookieName: string,
): string | undefined {
  for (const segment of cookieHeader?.split(';') ?? []) {
    const separator = segment.indexOf('=');
    if (separator < 0 || segment.slice(0, separator).trim() !== cookieName) {
      continue;
    }
    try {
      return decodeURIComponent(segment.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}
