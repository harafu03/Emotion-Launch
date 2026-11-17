import {
  ConversationActionDto,
  ConversationMessageDto,
} from './dto/conversation.dto.js';
import { HttpException } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Server, Socket } from 'socket.io';
import { IsInt, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { PresenceService } from '../presence/presence.service.js';
import { EmotionFireService } from './emotion-fire.service.js';
import { FireEmotionDto } from './dto/fire-emotion.dto.js';
import { ConversationsService } from './conversations.service.js';
class RequestEventDto {
  @IsInt() @Min(1) emotionId: number;
  @IsInt() @Min(1) commentId: number;
}
class ConversationEventDto {
  @IsInt() @Min(1) conversationId: number;
}
class MessageEventDto extends ConversationEventDto {
  @Type(() => ConversationMessageDto)
  @ValidateNested()
  message: ConversationMessageDto;
}
class ActionEventDto extends ConversationEventDto {
  @Type(() => ConversationActionDto)
  @ValidateNested()
  response: ConversationActionDto;
}
@WebSocketGateway({
  pingInterval: 25000,
  pingTimeout: 20000,
  maxHttpBufferSize: 64000,
})
export class EmotionsGateway
  implements OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit
{
  private readonly rate = new Map<string, { count: number; until: number }>();
  constructor(
    private readonly presence: PresenceService,
    private readonly fire: EmotionFireService,
    private readonly conversations: ConversationsService,
  ) {}
  afterInit(server: Server) {
    server.use((socket, next) => {
      void this.presence.verifyHandshake(socket).then(
        () => next(),
        () => next(new Error('인증이 필요합니다.')),
      );
    });
  }
  async handleConnection(client: Socket) {
    await this.presence.connect(client);
  }
  async handleDisconnect(client: Socket) {
    await this.presence.disconnect(client);
  }
  private async execute(
    client: Socket,
    work: (userId: string) => Promise<unknown>,
  ) {
    try {
      const userId = await this.presence.authorize(client);
      const now = Date.now();
      for (const [key, value] of this.rate)
        if (value.until <= now) this.rate.delete(key);
      const previous = this.rate.get(userId);
      const window =
        previous && previous.until > now
          ? previous
          : { count: 0, until: now + 60000 };
      this.rate.set(userId, window);
      if (++window.count > 120)
        return { ok: false, status: 429, message: '요청이 너무 많습니다.' };
      return { ok: true, data: await work(userId) };
    } catch (error) {
      const detail =
        error instanceof HttpException ? error.getResponse() : null;
      return {
        ok: false,
        ...(detail && typeof detail === 'object' && 'nextAvailableAt' in detail
          ? { nextAvailableAt: detail.nextAvailableAt }
          : {}),
        status: error instanceof HttpException ? error.getStatus() : 500,
        message:
          error instanceof HttpException
            ? error.message
            : '요청을 처리하지 못했습니다.',
      };
    }
  }
  private async dto<T extends object>(
    cls: new () => T,
    value: unknown,
  ): Promise<T> {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new HttpException('잘못된 입력입니다.', 400);
    const dto = plainToInstance(cls, value);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length) throw new HttpException('잘못된 입력입니다.', 400);
    return dto;
  }
  @SubscribeMessage('heartbeat') heartbeat(@ConnectedSocket() client: Socket) {
    return this.execute(client, async () => {
      await this.presence.authorize(client, true);
      return { online: true, serverTime: new Date() };
    });
  }
  @SubscribeMessage('getOnlineCount') count(@ConnectedSocket() client: Socket) {
    return this.execute(client, async () => ({
      count: await this.presence.publishCount(),
    }));
  }
  @SubscribeMessage('fireEmotion') handleFireEmotion(
    @MessageBody() data: unknown,
    @ConnectedSocket() client: Socket,
  ) {
    return this.execute(client, async (userId) => {
      const result = await this.fire.fire(
        userId,
        await this.dto(FireEmotionDto, data),
      );
      client.emit('emotionSent', result);
      return result;
    });
  }
  @SubscribeMessage('conversationRequest') request(
    @MessageBody() data: unknown,
    @ConnectedSocket() client: Socket,
  ) {
    return this.execute(client, async (userId) => {
      const dto = await this.dto(RequestEventDto, data);
      return this.conversations.request(dto.emotionId, userId, dto.commentId);
    });
  }
  @SubscribeMessage('conversationMessage') send(
    @MessageBody() data: unknown,
    @ConnectedSocket() client: Socket,
  ) {
    return this.execute(client, async (userId) => {
      const dto = await this.dto(MessageEventDto, data);
      if (!dto.message) throw new HttpException('message가 필요합니다.', 400);
      return this.conversations.send(dto.conversationId, userId, dto.message);
    });
  }
  @SubscribeMessage('conversationRespond') respond(
    @MessageBody() data: unknown,
    @ConnectedSocket() client: Socket,
  ) {
    return this.execute(client, async (userId) => {
      const dto = await this.dto(ActionEventDto, data);
      if (!dto.response) throw new HttpException('response가 필요합니다.', 400);
      return this.conversations.action(
        dto.conversationId,
        userId,
        dto.response.action,
      );
    });
  }
  @SubscribeMessage('conversationRead') read(
    @MessageBody() data: unknown,
    @ConnectedSocket() client: Socket,
  ) {
    return this.execute(client, async (userId) => {
      const dto = await this.dto(ConversationEventDto, data);
      return this.conversations.read(dto.conversationId, userId);
    });
  }
}
