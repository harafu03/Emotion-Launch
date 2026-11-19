import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { Socket } from 'socket.io';
import { JwtTokenService } from '../users/jwt-token.service.js';
import { User } from '../users/entities/user.entity.js';
import { PresenceStore } from './presence.store.js';

@Injectable()
export class PresenceService implements OnModuleInit, OnModuleDestroy {
  readonly heartbeatIntervalMs = 20000;
  readonly timeoutMs = 60000;
  private readonly sockets = new Map<string, Socket>();
  private timer?: ReturnType<typeof setInterval>;
  private sweeping = false;
  constructor(
    private readonly store: PresenceStore,
    private readonly tokens: JwtTokenService,
    @InjectDataSource() private readonly db: DataSource,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      void this.sweep().catch(() => undefined);
    }, 10000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    clearInterval(this.timer);
    for (const socket of this.sockets.values()) socket.disconnect(true);
    for (const record of await this.store.list())
      await this.store.remove(record.socketId);
    this.sockets.clear();
  }
  async verifyHandshake(socket: Socket): Promise<string> {
    const token: unknown = socket.handshake.auth?.token;
    if (typeof token !== 'string') throw new UnauthorizedException();
    const claims = this.tokens.verify(token);
    const user = await this.db
      .getRepository(User)
      .createQueryBuilder('u')
      .addSelect(['u.deletedAt', 'u.suspendedAt'])
      .where('u.userId = :id', { id: claims.userId })
      .getOne();
    if (
      !user ||
      user.deletedAt ||
      user.suspendedAt ||
      claims.authVersion !== user.authVersion
    )
      throw new UnauthorizedException();
    return user.userId;
  }
  async connect(socket: Socket) {
    try {
      const userId = await this.verifyHandshake(socket);
      if (!socket.connected) return;
      this.sockets.set(socket.id, socket);
      await this.store.set({
        socketId: socket.id,
        userId,
        lastSeenAt: Date.now(),
      });
      if (!socket.connected) {
        await this.disconnect(socket);
        return;
      }
      socket.emit('presenceState', {
        online: true,
        heartbeatIntervalMs: this.heartbeatIntervalMs,
        timeoutMs: this.timeoutMs,
      });
      await this.publishCount();
    } catch {
      socket.disconnect(true);
    }
  }
  async disconnect(socket: Socket) {
    this.sockets.delete(socket.id);
    await this.store.remove(socket.id);
    await this.publishCount();
  }
  async authorize(socket: Socket, heartbeat = false): Promise<string> {
    const record = await this.store.get(socket.id);
    try {
      if (
        !record ||
        !socket.connected ||
        record.lastSeenAt + this.timeoutMs <= Date.now()
      )
        throw new UnauthorizedException();
      const userId = await this.verifyHandshake(socket);
      if (userId !== record.userId) throw new UnauthorizedException();
      if (heartbeat)
        await this.store.set({ ...record, lastSeenAt: Date.now() });
      return userId;
    } catch {
      await this.disconnect(socket);
      socket.disconnect(true);
      throw new UnauthorizedException('실시간 인증이 만료되었습니다.');
    }
  }
  async sweep() {
    if (this.sweeping) return;
    this.sweeping = true;
    try {
      for (const record of await this.store.list()) {
        const socket = this.sockets.get(record.socketId);
        if (!socket) {
          await this.store.remove(record.socketId);
          continue;
        }
        try {
          await this.authorize(socket);
        } catch {
          /* removed */
        }
      }
    } finally {
      this.sweeping = false;
    }
  }
  async onlineUserIds(): Promise<string[]> {
    return [
      ...new Set(
        (await this.store.list())
          .filter(
            (r) =>
              r.lastSeenAt + this.timeoutMs > Date.now() &&
              this.sockets.get(r.socketId)?.connected,
          )
          .map((r) => r.userId),
      ),
    ];
  }
  async isOnline(userId: string) {
    return (await this.onlineUserIds()).includes(userId);
  }
  async emitToUser(
    userId: string,
    event: string,
    payload: unknown,
    lockedAuthVersion?: number,
  ): Promise<boolean> {
    let delivered = false;
    for (const record of await this.store.list()) {
      if (record.userId !== userId) continue;
      const socket = this.sockets.get(record.socketId);
      if (!socket) continue;
      try {
        if (lockedAuthVersion === undefined) {
          await this.authorize(socket);
        } else {
          // Caller already validated and locked the user in a DB transaction.
          // Avoid a second pool connection while that transaction holds row locks.
          const token: unknown = socket.handshake.auth?.token;
          if (
            record.lastSeenAt + this.timeoutMs <= Date.now() ||
            typeof token !== 'string'
          )
            continue;
          const claims = this.tokens.verify(token);
          if (
            claims.userId !== userId ||
            claims.authVersion !== lockedAuthVersion
          )
            continue;
        }
        if (!socket.connected) continue;
        socket.emit(event, payload);
        delivered = true;
      } catch {
        /* other devices can still be online */
      }
    }
    return delivered;
  }
  async publishCount() {
    const count = (await this.onlineUserIds()).length;
    for (const socket of this.sockets.values())
      socket.emit('onlineCount', { count });
    return count;
  }
}
